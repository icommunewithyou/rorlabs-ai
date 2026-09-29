package ai.rorlabs.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Geofences are cleared on reboot and app update; register them again. */
public class GeofenceBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        String a = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) GeofenceStore.refresh(ctx, null);
    }
}