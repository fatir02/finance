package id.tirfinance.app;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TirFinanceSessionPlugin.class);
        registerPlugin(TirFinanceNfcPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
