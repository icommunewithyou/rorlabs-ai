package ai.rorlabs.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RorGeofencePlugin.class);   // 숙박시설 안전 알림 (native geofences)
        registerPlugin(RorFolderPlugin.class);     // 마음·관계 SNS: the rorlabs/sns folder (Storage Access Framework)
        super.onCreate(savedInstanceState);
    }
}