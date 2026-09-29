package ai.rorlabs.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RorGeofencePlugin.class);   // 숙박시설 안전 알림 (native geofences)
        super.onCreate(savedInstanceState);
    }
}