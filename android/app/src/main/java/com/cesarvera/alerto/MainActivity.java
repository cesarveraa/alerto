package com.cesarvera.alerto;

import android.content.res.Configuration;
import android.os.Bundle;
import android.view.View;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    public void onResume() {
        super.onResume();
        pintarBarras();
    }

    @Override
    public void onConfigurationChanged(Configuration nueva) {
        super.onConfigurationChanged(nueva);
        pintarBarras();
    }

    /** Arriba sigue el mapa claro y abajo el panel oscuro. Va después de Capacitor, que pone un solo color para las dos barras. */
    private void pintarBarras() {
        View ventana = getWindow().getDecorView();
        ventana.post(() -> {
            ventana.setBackgroundResource(R.drawable.fondo);
            WindowCompat.getInsetsController(getWindow(), ventana).setAppearanceLightNavigationBars(false);
        });
    }
}
