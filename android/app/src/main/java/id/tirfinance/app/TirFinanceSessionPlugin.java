package id.tirfinance.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Sesi terenkripsi dengan kunci non-exportable Android Keystore. */
@CapacitorPlugin(name = "TirFinanceSession")
public class TirFinanceSessionPlugin extends Plugin {
    private static final String ALIAS = "id.tirfinance.session.v1";

    private SharedPreferences preferences() {
        return getContext().getSharedPreferences("tirfinance_connection", Context.MODE_PRIVATE);
    }

    private SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey) store.getKey(ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build());
        return generator.generateKey();
    }

    @PluginMethod
    public void load(PluginCall call) {
        SharedPreferences prefs = preferences();
        String token = "", encrypted = prefs.getString("session", "");
        try {
            if (!encrypted.isEmpty()) {
                String[] parts = encrypted.split(":", 2);
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
                token = new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8);
            }
        } catch (Exception ignored) {
            // Kunci device berubah: minta login lagi, jangan simpan token plaintext.
            prefs.edit().remove("session").apply();
        }
        JSObject result = new JSObject();
        result.put("token", token);
        result.put("server", prefs.getString("server", ""));
        call.resolve(result);
    }

    @PluginMethod
    public void save(PluginCall call) {
        String token = call.getString("token", ""), server = call.getString("server", "");
        try {
            URI uri = new URI(server);
            if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null
                || uri.getQuery() != null || uri.getFragment() != null
                || !(uri.getPath().isEmpty() || "/".equals(uri.getPath()))
                || (!token.isEmpty() && !token.matches("[a-f0-9]{64}"))) {
                call.reject("Konfigurasi sesi tidak valid.");
                return;
            }
            SharedPreferences.Editor editor = preferences().edit().putString("server", server);
            if (token.isEmpty()) editor.remove("session");
            else {
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.ENCRYPT_MODE, key());
                String encrypted = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + ":"
                    + Base64.encodeToString(cipher.doFinal(token.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
                editor.putString("session", encrypted);
            }
            if (!editor.commit()) throw new Exception("Storage unavailable");
            call.resolve();
        } catch (Exception ignored) { call.reject("Sesi tidak dapat disimpan dengan aman."); }
    }
}
