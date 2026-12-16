package id.tirfinance.app;

import android.nfc.NfcAdapter;
import android.nfc.Tag;
import android.nfc.tech.IsoDep;
import android.nfc.tech.NfcF;
import android.os.Handler;
import android.os.Looper;
import android.content.Intent;
import android.provider.Settings;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@CapacitorPlugin(name="TirFinanceNfc")
public class TirFinanceNfcPlugin extends Plugin {
    private final Handler handler=new Handler(Looper.getMainLooper());
    private PluginCall pending;
    private volatile long generation=0;
    private NfcAdapter adapter(){return NfcAdapter.getDefaultAdapter(getContext());}
    @PluginMethod public void status(PluginCall call){
        NfcAdapter a=adapter();JSObject o=new JSObject();o.put("available",a!=null);o.put("enabled",a!=null&&a.isEnabled());call.resolve(o);
    }
    @PluginMethod public void settings(PluginCall call){getActivity().startActivity(new Intent(Settings.ACTION_NFC_SETTINGS));call.resolve();}
    @PluginMethod public void scan(PluginCall call){handler.post(()->{
        if(pending!=null){call.reject("Pemindaian masih berlangsung.");return;}
        NfcAdapter a=adapter();if(a==null){call.reject("HP ini tidak memiliki NFC.");return;}if(!a.isEnabled()){call.reject("Nyalakan NFC di Setelan HP terlebih dahulu.");return;}
        pending=call;long token=++generation;
        try{a.enableReaderMode(getActivity(),tag->read(tag,token),NfcAdapter.FLAG_READER_NFC_A|NfcAdapter.FLAG_READER_NFC_B|NfcAdapter.FLAG_READER_NFC_F|NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK,null);
            handler.postDelayed(()->{if(token==generation)finish(null,"Waktu scan habis. Tempelkan kartu lalu coba lagi.");},30000);
        }catch(Exception e){finish(null,"Pembaca NFC belum bisa diaktifkan.");}
    });}
    private void read(Tag tag,long token){
        JSObject result=null;String error=null;
        try {
            CardProtocols.Reading reading;
            NfcF f=NfcF.get(tag);
            if(f!=null){try{f.connect();f.setTimeout(2500);reading=CardProtocols.kmt(f::transceive);}finally{f.close();}}
            else{IsoDep d=IsoDep.get(tag);if(d==null)throw new Exception("Jenis kartu ini belum didukung.");try{d.connect();d.setTimeout(2500);reading=CardProtocols.iso(d::transceive);}finally{d.close();}}
            if(tag.getId()==null||tag.getId().length==0)throw new Exception("Identitas kartu tidak stabil; hasil tidak disimpan.");
            MessageDigest digest=MessageDigest.getInstance("SHA-256");digest.update(reading.issuer.getBytes(StandardCharsets.UTF_8));byte[] hash=digest.digest(tag.getId());StringBuilder key=new StringBuilder();for(byte b:hash)key.append(String.format("%02x",b&255));
            result=new JSObject();result.put("issuer",reading.issuer);result.put("key",key.toString());result.put("balance",reading.balance);
        }catch(android.nfc.TagLostException e){error="Kartu terlepas. Tahan di belakang HP sampai selesai.";}
        catch(Exception e){error=e.getMessage()==null?"Kartu belum bisa dibaca. Coba tempelkan ulang.":e.getMessage();}
        final JSObject value=result;final String message=error;handler.post(()->{if(token==generation)finish(value,message);});
    }
    private void finish(JSObject result,String error){
        PluginCall call=pending;pending=null;++generation;
        try{if(adapter()!=null)adapter().disableReaderMode(getActivity());}catch(Exception ignored){}
        if(call!=null){if(error!=null)call.reject(error);else call.resolve(result);}
    }
    @PluginMethod public void cancel(PluginCall call){handler.post(()->{finish(null,"Pemindaian dibatalkan.");call.resolve();});}
    @Override protected void handleOnPause(){handler.post(()->finish(null,"Pemindaian berhenti karena aplikasi ditutup."));}
    @Override protected void handleOnDestroy(){handler.removeCallbacksAndMessages(null);finish(null,"Pemindaian dihentikan.");}
}
