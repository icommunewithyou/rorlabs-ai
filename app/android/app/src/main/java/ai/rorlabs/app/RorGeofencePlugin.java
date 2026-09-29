package ai.rorlabs.app;

import android.Manifest;
import android.os.Build;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 숙박시설 안전 알림 — native geofences so the alert works with the app closed.
 * JS: RorGeofence.enable({candidates:[{id,lat,lon,title,body}], radius}) · disable() · status()
 * The candidate list (flagged lodgings, built from public fire-safety data) is stored on the device only; the user's
 * position never leaves the phone. GeofenceStore picks the nearest ones Android allows and re-picks when the user moves.
 */
@CapacitorPlugin(
    name = "RorGeofence",
    permissions = {
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
        @Permission(alias = "background", strings = { Manifest.permission.ACCESS_BACKGROUND_LOCATION }),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class RorGeofencePlugin extends Plugin {

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", true);
        r.put("permission", permissionName());
        r.put("enabled", GeofenceStore.isEnabled(getContext()));
        r.put("count", GeofenceStore.count(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void enable(PluginCall call) {
        JSArray list = call.getArray("candidates", new JSArray());
        double radius = call.getDouble("radius", 60.0);
        try {
            JSONArray out = new JSONArray();
            for (int i = 0; i < list.length(); i++) {
                JSONObject o = list.getJSONObject(i);
                JSONObject c = new JSONObject();
                c.put("id", o.getString("id"));
                c.put("lat", o.getDouble("lat"));
                c.put("lon", o.getDouble("lon"));
                c.put("title", o.optString("title", "ROR Labs"));
                c.put("body", o.optString("body", ""));
                out.put(c);
            }
            GeofenceStore.save(getContext(), out, radius);
        } catch (Exception e) {
            call.reject("bad candidates", e);
            return;
        }
        if (getPermissionState("location") != PermissionState.GRANTED) requestPermissionForAlias("location", call, "afterLocation");
        else afterLocation(call);
    }

    @PermissionCallback
    private void afterLocation(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) { finish(call); return; }
        if (Build.VERSION.SDK_INT >= 29 && getPermissionState("background") != PermissionState.GRANTED) requestPermissionForAlias("background", call, "afterBackground");
        else afterBackground(call);
    }

    @PermissionCallback
    private void afterBackground(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) requestPermissionForAlias("notifications", call, "afterNotifications");
        else finish(call);
    }

    @PermissionCallback
    private void afterNotifications(PluginCall call) { finish(call); }

    private void finish(PluginCall call) {
        GeofenceStore.refresh(getContext(), null);
        JSObject r = new JSObject();
        r.put("permission", permissionName());
        r.put("count", GeofenceStore.count(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void disable(PluginCall call) {
        GeofenceStore.clear(getContext());
        call.resolve();
    }

    private String permissionName() {
        if (getPermissionState("location") != PermissionState.GRANTED) return getPermissionState("location") == PermissionState.DENIED ? "denied" : "prompt";
        if (Build.VERSION.SDK_INT >= 29 && getPermissionState("background") != PermissionState.GRANTED) return "whenInUse";
        return "always";
    }
}