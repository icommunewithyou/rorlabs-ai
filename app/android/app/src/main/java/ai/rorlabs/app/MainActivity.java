package ai.rorlabs.app;

import android.content.Intent;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /**
     * True only while an activity brought back after the process was killed replays its old launch intent: a share
     * already handled must not be saved twice. (Rotation and theme changes keep the activity: see configChanges.)
     */
    private boolean restoring;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RorGeofencePlugin.class);   // 숙박시설 안전 알림 (native geofences)
        registerPlugin(RorFolderPlugin.class);     // 마음·관계 SNS: the rorlabs/sns folder (Storage Access Framework)
        registerPlugin(RorUsagePlugin.class);      // 마음·관계 SNS: daily SNS screen time and the blog feed (UsageWorker)
        restoring = savedInstanceState != null;
        super.onCreate(savedInstanceState);        // BridgeActivity.load() passes the launch intent to onNewIntent
        restoring = false;
    }

    /** A cold start (from load()) and a share while running (singleTask) both come here. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (!restoring) ShareReceiver.handle(getBridge(), intent);   // 공유 받기: an SNS export into rorlabs/sns
    }
}
