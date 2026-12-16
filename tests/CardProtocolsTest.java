package id.tirfinance.app;
import java.io.IOException;
import java.util.*;
public class CardProtocolsTest {
 static class Script implements CardProtocols.Channel {
  String[] commands,responses;int i;
  Script(String[] c,String[] r){commands=c;responses=r;}
  public byte[] exchange(byte[] b){if(i>=commands.length||!Arrays.equals(b,CardProtocols.hex(commands[i])))throw new AssertionError("Unexpected command "+i);return CardProtocols.hex(responses[i++]);}
 }
 static void check(boolean b){if(!b)throw new AssertionError();}
 static void rejects(CardProtocols.Channel c,boolean kmt)throws Exception{try{if(kmt)CardProtocols.kmt(c);else CardProtocols.iso(c);throw new AssertionError("Invalid reply accepted");}catch(IOException expected){}}
 public static void main(String[] args)throws Exception{
  String[] flazz={"00A404000BA0000000180F0000018001","00A40100020200","00B081008E","803200030400000000"};
  CardProtocols.Reading f=CardProtocols.iso(new Script(flazz,new String[]{"9000","9000","010203049000","000186A09000"}));check(f.issuer.equals("flazz")&&f.balance==100000);
  rejects(new Script(flazz,new String[]{"9000","9000","9000","000186A06982"}),false);
  rejects(new Script(flazz,new String[]{"9000","9000","9000","009000"}),false);
  String[] m={flazz[0],"00A4040008A000000018300001","00B500000A"};
  check(CardProtocols.iso(new Script(m,new String[]{"6A82","9000","A08601009000"})).balance==100000);
  String[] k={"060090B70100","10060102030405060708011710018000"};
  check(CardProtocols.kmt(new Script(k,new String[]{"14010102030405060708000000000000000090B7","1D070102030405060708000001A0860100000000000000000000000000"})).balance==100000);
  rejects(new Script(new String[]{k[0]},new String[]{"1401010203040506070800000000000000000003"}),true);
  rejects(new Script(k,new String[]{"14010102030405060708000000000000000090B7","1D070102030405060708010001A0860100000000000000000000000000"}),true);
  rejects(new Script(k,new String[]{"14010102030405060708000000000000000090B7","1D070102030405060709000001A0860100000000000000000000000000"}),true);
  System.out.println("PASS: NFC protocol fixtures, exact commands/status/length, unsigned endian balances, KMT system/identity/status validation. Synthetic fixtures; not physical-card certification.");
 }
}
