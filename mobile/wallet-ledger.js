import reports from '../lib/reports.cjs';
const {dateKey,validPeriod}=reports;
export const WALLET_COLORS=['blue','cyan','sand','navy','orange','rose','green','violet','slate'];
export const walletId=t=>t.walletId||'legacy';
export function validateWallet(input){
 const {name,kind,color,openingDate}=input,openingBalance=Number(input.openingBalance);
 if(typeof name!=='string'||!name.trim()||name.trim().length>40)throw new Error('Nama kartu wajib diisi, maksimal 40 karakter.');
 if(!['bank','ewallet','cash','other'].includes(kind))throw new Error('Jenis kartu tidak valid.');
 if(!WALLET_COLORS.includes(color))throw new Error('Warna kartu tidak valid.');
 if(!Number.isSafeInteger(openingBalance)||Math.abs(openingBalance)>1e12)throw new Error('Saldo awal harus berupa rupiah bulat, maksimal 1 triliun.');
 if(typeof openingDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(openingDate)||!Number.isFinite(Date.parse(openingDate))||new Date(openingDate).toISOString().slice(0,10)!==openingDate||!validPeriod(openingDate.slice(0,7)))throw new Error('Tanggal saldo awal tidak valid.');
 return {name:name.trim(),kind,color,openingBalance,openingDate};
}
export function walletBalance(wallet,transactions,transfers,through='9999-12-31'){
 let balance=wallet.openingDate<=through?wallet.openingBalance:0;
 for(const t of transactions)if(walletId(t)===wallet.id&&dateKey(t.date)<=through)balance+=t.type==='income'?t.amount:-t.amount;
 for(const t of transfers)if(t.date<=through){if(t.fromWalletId===wallet.id)balance-=t.amount;if(t.toWalletId===wallet.id)balance+=t.amount;}
 return balance;
}
export function walletHistory(wallet,transactions,transfers,wallets){
 const rows=transactions.filter(t=>walletId(t)===wallet.id).map(t=>({...t,date:dateKey(t.date),entryType:t.source==='nfc'?'nfc':'transaction',signedAmount:t.type==='income'?t.amount:-t.amount}));
 for(const t of transfers){const incoming=t.toWalletId===wallet.id;if(!incoming&&t.fromWalletId!==wallet.id)continue;const other=wallets.find(w=>w.id===(incoming?t.fromWalletId:t.toWalletId));rows.push({...t,entryType:'transfer',type:incoming?'income':'expense',signedAmount:incoming?t.amount:-t.amount,description:t.description||`Pindah saldo ${incoming?'dari':'ke'} ${other?.name||'kartu lain'}`,category:'transfer',paymentMethod:'Pindah saldo'});}
 if(wallet.openingBalance||wallet.nfcKey)rows.push({id:'opening_'+wallet.id,date:wallet.openingDate,type:wallet.openingBalance>=0?'income':'expense',amount:Math.abs(wallet.openingBalance),signedAmount:wallet.openingBalance,description:wallet.nfcKey?'Saldo scan pertama':'Saldo awal',category:'opening',paymentMethod:'Saldo awal',entryType:'opening',createdAt:''});
 rows.sort((a,b)=>a.date.localeCompare(b.date)||(a.entryType==='opening'?-1:b.entryType==='opening'?1:String(a.createdAt||'').localeCompare(String(b.createdAt||''))));
 let running=0;for(const row of rows){running+=row.signedAmount;row.balanceAfter=running;}
 return rows.reverse();
}
export function walletSummary(wallet,transactions,transfers,period){
 const end=new Date(Date.UTC(+period.slice(0,4),+period.slice(5,7),0)).toISOString().slice(0,10);
 const history=walletHistory(wallet,transactions,transfers,[]);
 return {...wallet,balance:walletBalance(wallet,transactions,transfers,end),count:history.filter(t=>t.entryType!=='opening').length,income:history.filter(t=>t.entryType==='transaction'&&t.type==='income'&&t.date.startsWith(period)).reduce((s,t)=>s+t.amount,0),expense:history.filter(t=>t.entryType==='transaction'&&t.type==='expense'&&t.date.startsWith(period)).reduce((s,t)=>s+t.amount,0)};
}
export function openingEntries(wallets){return wallets.map(w=>({date:w.openingDate,amount:w.openingBalance}));}
