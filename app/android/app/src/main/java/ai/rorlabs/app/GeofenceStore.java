package ai.rorlabs.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.os.Build;

import androidx.core.content.ContextCompat;

import com.google.android.gms.location.Geofence;
import com.google.android.gms.location.GeofencingClient;
import com.google.android.gms.location.GeofencingRequest;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Candidate storage and geofence registration. Android allows 100 geofences per app; we use the nearest 90 plus one
 *  2 km "refresh" fence around the current position whose exit re-picks the nearest set. */
final class GeofenceStore {
    static final String REFRESH_ID = "ror-refresh";
    private static final String FILE = "ror-geofence.json";
    private static final int MAX = 90;
    private static final float REFRESH_RADIUS = 2000f;

    private GeofenceStore() {}

    static void save(Context ctx, JSONArray list, double radius) throws Exception {
        JSONObject o = new JSONObject();
        o.put("radius", radius);
        o.put("list", list);
        try (FileOutputStream f = new FileOutputStream(new File(ctx.getFilesDir(), FILE))) { f.write(o.toString().getBytes(StandardCharsets.UTF_8)); }
    }

    static JSONObject load(Context ctx) {
        File file = new File(ctx.getFilesDir(), FILE);
        if (!file.exists()) return null;
        try (FileInputStream f = new FileInputStream(file)) {
            byte[] b = new byte[(int) file.length()];
            int n = 0; while (n < b.length) { int r = f.read(b, n, b.length - n); if (r < 0) break; n += r; }
            return new JSONObject(new String(b, 0, n, StandardCharsets.UTF_8));
        } catch (Exception e) { return null; }
    }

    static boolean isEnabled(Context ctx) { return new File(ctx.getFilesDir(), FILE).exists(); }

    static int count(Context ctx) { JSONObject o = load(ctx); return o == null ? 0 : o.optJSONArray("list") == null ? 0 : o.optJSONArray("list").length(); }

    static JSONObject find(Context ctx, String id) {
        JSONObject o = load(ctx); if (o == null) return null;
        JSONArray l = o.optJSONArray("list"); if (l == null) return null;
        for (int i = 0; i < l.length(); i++) { JSONObject c = l.optJSONObject(i); if (c != null && id.equals(c.optString("id"))) return c; }
        return null;
    }

    static PendingIntent intent(Context ctx) {
        Intent i = new Intent(ctx, GeofenceReceiver.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
        return PendingIntent.getBroadcast(ctx, 7041, i, flags);
    }

    static void clear(Context ctx) {
        LocationServices.getGeofencingClient(ctx).removeGeofences(intent(ctx));
        new File(ctx.getFilesDir(), FILE).delete();
    }

    static boolean hasLocation(Context ctx) {
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    /** Register the nearest candidates around `at` (or the last known position). */
    @SuppressLint("MissingPermission")
    static void refresh(Context ctx, Location at) {
        final Context app = ctx.getApplicationContext();
        if (!isEnabled(app) || !hasLocation(app)) return;
        if (at != null) { register(app, at); return; }
        LocationServices.getFusedLocationProviderClient(app).getLastLocation().addOnSuccessListener(loc -> {
            if (loc != null) register(app, loc);
            else LocationServices.getFusedLocationProviderClient(app).getCurrentLocation(Priority.PRIORITY_BALANCED_POWER_ACCURACY, null)
                .addOnSuccessListener(cur -> { if (cur != null) register(app, cur); });
        });
    }

    @SuppressLint("MissingPermission")
    private static void register(Context ctx, Location at) {
        JSONObject o = load(ctx); if (o == null) return;
        JSONArray l = o.optJSONArray("list"); if (l == null) return;
        float radius = (float) o.optDouble("radius", 60);
        List<Object[]> near = new ArrayList<>();
        float[] d = new float[1];
        for (int i = 0; i < l.length(); i++) {
            JSONObject c = l.optJSONObject(i); if (c == null) continue;
            Location.distanceBetween(at.getLatitude(), at.getLongitude(), c.optDouble("lat"), c.optDouble("lon"), d);
            near.add(new Object[] { d[0], c });
        }
        Collections.sort(near, (a, b) -> Float.compare((Float) a[0], (Float) b[0]));
        List<Geofence> fences = new ArrayList<>();
        for (int i = 0; i < Math.min(MAX, near.size()); i++) {
            JSONObject c = (JSONObject) near.get(i)[1];
            fences.add(new Geofence.Builder().setRequestId(c.optString("id"))
                .setCircularRegion(c.optDouble("lat"), c.optDouble("lon"), radius)
                .setExpirationDuration(Geofence.NEVER_EXPIRE)
                .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_ENTER).build());
        }
        fences.add(new Geofence.Builder().setRequestId(REFRESH_ID)
            .setCircularRegion(at.getLatitude(), at.getLongitude(), REFRESH_RADIUS)
            .setExpirationDuration(Geofence.NEVER_EXPIRE)
            .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_EXIT).build());
        GeofencingClient client = LocationServices.getGeofencingClient(ctx);
        GeofencingRequest req = new GeofencingRequest.Builder().setInitialTrigger(0).addGeofences(fences).build();
        client.removeGeofences(intent(ctx)).addOnCompleteListener(t -> {
            try { client.addGeofences(req, intent(ctx)); } catch (SecurityException e) { /* permission revoked */ }
        });
    }
}