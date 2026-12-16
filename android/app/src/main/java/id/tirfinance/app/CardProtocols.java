package id.tirfinance.app;

import java.io.IOException;
import java.util.Arrays;

/** Read-only adapters. Flazz/Mandiri protocol adaptation from OSP KUE
 * Reader, Copyright 2026 Akmal and contributors, Apache-2.0 (third-party/nfc).
 * No authentication keys, card writing, top-up or dynamic code loading. */
public final class CardProtocols {
    public interface Channel { byte[] exchange(byte[] command) throws IOException; }
    public static final class Reading {
        public final String issuer;
        public final long balance;
        Reading(String issuer, long balance) throws IOException {
            if (balance < 0 || balance > 10000000) throw new IOException("Saldo di luar rentang yang didukung.");
            this.issuer = issuer; this.balance = balance;
        }
    }
    public static byte[] hex(String text) {
        byte[] result = new byte[text.length()/2];
        for (int i=0;i<result.length;i++) result[i]=(byte)Integer.parseInt(text.substring(i*2,i*2+2),16);
        return result;
    }
    static boolean status(byte[] r, int a, int b) {
        return r!=null && r.length>=2 && (r[r.length-2]&255)==a && (r[r.length-1]&255)==b;
    }
    static long little(byte[] r, int start) {
        long n=0;for(int i=0;i<4;i++)n|=(r[start+i]&255L)<<(8*i);return n;
    }
    static byte[] apdu(Channel c,String command) throws IOException { return c.exchange(hex(command)); }
    static boolean selected(Channel c,String command) throws IOException { return status(apdu(c,command),0x90,0); }

    public static Reading iso(Channel c) throws IOException {
        if (selected(c,"00A404000BA0000000180F0000018001")) {
            if (!selected(c,"00A40100020200")) throw new IOException("Varian Flazz ini belum didukung.");
            byte[] info=apdu(c,"00B081008E");
            if (!status(info,0x90,0)) throw new IOException("Data Flazz belum terbaca.");
            byte[] r=apdu(c,"803200030400000000");
            if (!status(r,0x90,0)||r.length<6) throw new IOException("Saldo Flazz terlindungi atau format belum didukung.");
            return new Reading("flazz",((r[1]&255L)<<16)|((r[2]&255L)<<8)|(r[3]&255L));
        }
        if (selected(c,"00A4040008A000000018300001") || selected(c,"00A40400080000000000000001")) {
            byte[] r=apdu(c,"00B500000A");
            if(!status(r,0x90,0)||r.length<6)throw new IOException("Saldo e-money belum bisa dibaca.");
            return new Reading("mandiri",little(r,0));
        }
        throw new IOException("Kartu belum didukung. Ini bukan pembaca saldo rekening debit/ATM.");
    }

    /** KMT FeliCa: system 90B7, balance service 1017, block0, little endian.
     * Public format references documented in docs/NFC.md. Never treat Suica as KMT. */
    public static Reading kmt(Channel c) throws IOException {
        byte[] poll=c.exchange(hex("060090B70100"));
        if(poll==null||poll.length!=20||(poll[0]&255)!=20||poll[1]!=1||poll[18]!=(byte)0x90||poll[19]!=(byte)0xB7)
            throw new IOException("Kartu ini bukan KMT FeliCa yang didukung.");
        byte[] id=Arrays.copyOfRange(poll,2,10);
        byte[] cmd=new byte[16];cmd[0]=16;cmd[1]=6;System.arraycopy(id,0,cmd,2,8);
        cmd[10]=1;cmd[11]=0x17;cmd[12]=0x10;cmd[13]=1;cmd[14]=(byte)0x80;cmd[15]=0;
        byte[] r=c.exchange(cmd);
        if(r==null||r.length!=29||(r[0]&255)!=29||r[1]!=7||!Arrays.equals(id,Arrays.copyOfRange(r,2,10))||r[10]!=0||r[11]!=0||r[12]!=1)
            throw new IOException("Saldo KMT tidak terbaca. Tahan kartu lebih dekat lalu ulangi.");
        return new Reading("kmt",little(r,13));
    }
}
