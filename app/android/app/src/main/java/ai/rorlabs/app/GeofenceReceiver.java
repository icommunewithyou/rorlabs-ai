package ai.rorlabs.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.google.android.gms.location.Geofence;
import com.google.android.gms.location.GeofencingEvent;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Geofence transitions: entering a flagged lodging → local notification (once per building per day, three a day);
 *  leaving the 2 km refresh fence → pick the nearest set again. */
public class GeofenceReceiver extends BroadcastReceiver {
    static final String CHANNEL = "ror-building";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        GeofencingEvent ev = GeofencingEvent.fromIntent(intent);
        if (ev == null || ev.hasError() || ev.getTriggeringGeofences() == null) return;
        int tr = ev.getGeofenceTransition();
        for (Geofence g : ev.getTriggeringGeofences()) {
            String id = g.getRequestId();
            if (GeofenceStore.REFRESH_ID.equals(id)) { if (tr == Geofence.GEOFENCE_TRANSITION_EXIT) GeofenceStore.refresh(ctx, ev.getTriggeringLocation()); continue; }
            if (tr != Geofence.GEOFENCE_TRANSITION_ENTER || !allow(ctx, id)) continue;
            JSONObject c = GeofenceStore.find(ctx, id);
            if (c != null) show(ctx, id, c.optString("title", "ROR Labs"), c.optString("body", ""));
        }
    }

    private static boolean allow(Context ctx, String id) {
        SharedPreferences p = ctx.getSharedPreferences("ror-geofence", Context.MODE_PRIVATE);
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        if (!today.equals(p.getString("day", ""))) p.edit().clear().putString("day", today).apply();
        if (p.getInt("n", 0) >= 3 || p.getBoolean("id:" + id, false)) return false;
        p.edit().putInt("n", p.getInt("n", 0) + 1).putBoolean("id:" + id, true).apply();
        return true;
    }

    private static void show(Context ctx, String id, String title, String body) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "숙박시설 안전 알림", NotificationManager.IMPORTANCE_HIGH));
        }
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        PendingIntent pi = open == null ? null : PendingIntent.getActivity(ctx, id.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_ror).setContentTitle(title).setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true);
        if (pi != null) b.setContentIntent(pi);
        try { NotificationManagerCompat.from(ctx).notify(id.hashCode(), b.build()); } catch (SecurityException e) { /* notifications not allowed */ }
    }
}