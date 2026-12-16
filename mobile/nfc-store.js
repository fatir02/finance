import {run,collect} from './db.js';
import {walletBalance} from './wallet-ledger.js';
import reports from '../lib/reports.cjs';
const {dateKey}=reports;
export const ISSUERS={flazz:'BCA Flazz',mandiri:'Mandiri e-money',kmt:'KMT Commuter'};
export function validateScan(s){
 if(!s||!ISSUERS[s.issuer]||typeof s.key!=='string'||!/^([a-f0-9]{64})$/.test(s.key)||!Number.isSafeInteger(s.balance)||s.balance<0||s.balance>1e7)throw new Error('Hasil NFC tidak valid. Tidak ada data yang disimpan.');
 return {issuer:s.issuer,key:s.key,balance:s.balance};
}
export function scanRows(scans){return scans.filter(s=>s.adjustment!==0).map(s=>({id:'nfc_'+s.id,walletId:s.walletId,date:s.date,createdAt:s.createdAt,type:s.adjustment>=0?'income':'expense',amount:Math.abs(s.adjustment),category:'other',paymentMethod:'E-Wallet',description:'Selisih saldo NFC',source:'nfc',scanBalance:s.balance}));}
export async function recordScan(input){
 const s=validateScan(input),now=new Date().toISOString(),date=dateKey(now);
 return run(['wallets','transactions','transfers','scans'],'readwrite',(tx,set,fail)=>collect(tx,['wallets','transactions','transfers','scans'],data=>{
  let wallet=data.wallets.find(w=>w.nfcKey===s.key);
  if(wallet&&wallet.nfcIssuer!==s.issuer)throw new Error('Identitas kartu tidak cocok.');
  const first=!wallet;
  if(first){wallet={id:crypto.randomUUID(),name:ISSUERS[s.issuer]+' · '+s.key.slice(-4).toUpperCase(),kind:'ewallet',color:s.issuer==='flazz'?'blue':s.issuer==='kmt'?'green':'orange',openingBalance:s.balance,openingDate:date,archived:false,createdAt:now,nfcKey:s.key,nfcIssuer:s.issuer};}
  const activity=[...data.transactions,...scanRows(data.scans)];
  if(activity.some(t=>t.walletId===wallet.id&&t.date>date)||data.transfers.some(t=>(t.fromWalletId===wallet.id||t.toWalletId===wallet.id)&&t.date>date))throw new Error('Ada catatan kartu bertanggal mendatang. Koreksi tanggalnya sebelum menyamakan saldo NFC.');
  const before=walletBalance(wallet,activity,data.transfers,date),adjustment=first?0:s.balance-before;
  const last=data.scans.filter(v=>v.walletId===wallet.id).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];
  const unchanged=!!last&&last.balance===s.balance&&adjustment===0;
  if(!unchanged)tx.objectStore('scans').add({...s,id:crypto.randomUUID(),walletId:wallet.id,adjustment,date,createdAt:now});
  tx.objectStore('wallets').put({...wallet,nfcLastBalance:s.balance,nfcLastScanAt:now});
  set({walletId:wallet.id,name:wallet.name,balance:s.balance,adjustment,first,unchanged});
 },fail));
}
