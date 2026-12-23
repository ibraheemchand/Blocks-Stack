package com.blocksstack.game;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Keep the designed text size, so large system fonts cannot cut off buttons
        if (getBridge() != null) getBridge().getWebView().getSettings().setTextZoom(100);
    }
}
