import {scanRows} from './nfc-store.js';
import {run,collect} from './db.js';
import {validateWallet,walletBalance,walletHistory,walletSummary,walletId} from './wallet-ledger.js';
import reports from '../lib/reports.cjs';
const {dateKey,validateTransaction,validPeriod}=reports;
const response=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
export const ledger=()=>run(['wallets','transactions','transfers','scans'],'readonly',(tx,set,fail)=>collect(tx,['wallets','transactions','transfers','scans'],data=>set({...data,transactions:[...data.transactions,...scanRows(data.scans)]}),fail));
export async function walletRequest(path,method,body,period){
 if(!validPeriod(period))throw new Error('Bulan tidak valid.');
 if(path==='/api/wallets'&&method==='GET'){const data=await ledger();return response({wallets:data.wallets.filter(w=>w.id!=='legacy'||w.openingBalance!==0||data.transactions.some(t=>walletId(t)==='legacy')).map(w=>walletSummary(w,data.transactions,data.transfers,period)),period});}
 if(path==='/api/wallets'&&method==='POST'){const valid=validateWallet(body),wallet={...valid,id:crypto.randomUUID(),archived:false,createdAt:new Date().toISOString()};await run(['wallets'],'readwrite',(tx,set)=>{tx.objectStore('wallets').add(wallet);set(wallet);});return response(wallet,201);}
 if(path.startsWith('/api/wallets/')){
  const parts=path.split('/'),id=decodeURIComponent(parts[3]);
  if(parts[4]==='history'&&method==='GET'){const data=await ledger(),wallet=data.wallets.find(w=>w.id===id);if(!wallet)return response({error:'Kartu tidak ditemukan.'},404);return response({wallet:walletSummary(wallet,data.transactions,data.transfers,period),history:walletHistory(wallet,data.transactions,data.transfers,data.wallets)});}
  if(method==='PUT'){
   const valid=validateWallet(body);
   await run(['wallets','transactions','transfers','scans'],'readwrite',(tx,set,fail)=>collect(tx,['wallets','transactions','transfers','scans'],data=>{data.transactions.push(...scanRows(data.scans));const old=data.wallets.find(w=>w.id===id);if(!old)throw new Error('Kartu tidak ditemukan.');if(data.transactions.some(t=>walletId(t)===id&&dateKey(t.date)<valid.openingDate)||data.transfers.some(t=>(t.fromWalletId===id||t.toWalletId===id)&&t.date<valid.openingDate))throw new Error('Tanggal saldo awal harus sebelum atau sama dengan transaksi pertama kartu.');if(old.nfcKey&&(valid.openingBalance!==old.openingBalance||valid.openingDate!==old.openingDate))throw new Error('Saldo awal kartu NFC berasal dari scan pertama dan tidak dapat diubah.');const result={...old,...valid,updatedAt:new Date().toISOString()};tx.objectStore('wallets').put(result);set(result);},fail));return response({success:true});
  }
 }
 if(path==='/api/transfers'&&method==='POST'){
  const amount=Number(body.amount),date=body.date;
  validateTransaction({date,type:'expense',category:'other',amount,description:body.description||'Pindah saldo',paymentMethod:'Transfer Bank'});
  const record={id:crypto.randomUUID(),fromWalletId:body.fromWalletId,toWalletId:body.toWalletId,amount,date,description:String(body.description||'').trim(),createdAt:new Date().toISOString()};
  await run(['wallets','transactions','transfers','scans'],'readwrite',(tx,set,fail)=>collect(tx,['wallets','transactions','transfers','scans'],data=>{data.transactions.push(...scanRows(data.scans));const from=data.wallets.find(w=>w.id===record.fromWalletId&&!w.archived),to=data.wallets.find(w=>w.id===record.toWalletId&&!w.archived);if(!from||!to||from.id===to.id)throw new Error('Pilih dua kartu yang berbeda.');if(date<from.openingDate||date<to.openingDate)throw new Error('Tanggal transfer lebih awal dari saldo awal kartu.');if(walletBalance(from,data.transactions,data.transfers,date)<amount)throw new Error('Saldo kartu asal pada tanggal itu tidak cukup.');tx.objectStore('transfers').add(record);set(record);},fail));return response(record,201);
 }
 if(path.startsWith('/api/transfers/')&&method==='DELETE'){const id=decodeURIComponent(path.split('/')[3]);await run(['transfers'],'readwrite',(tx,set)=>{tx.objectStore('transfers').delete(id);set(true);});return response({success:true});}
 return response({error:'Kartu tidak ditemukan.'},404);
}
