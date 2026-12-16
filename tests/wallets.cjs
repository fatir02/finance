const fs=require('node:fs'),assert=require('node:assert/strict'),express=require('express');
const {chromium}=require('@playwright/test');
const {currentPeriod}=require('../lib/reports.cjs');
async function run(){
 const helper=await require('esbuild').build({stdin:{contents:"import {backup,importBackup} from './mobile/local-store.js';window.walletTest={backup,importBackup};",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
 const app=express();app.get('/test-store.js',(_,res)=>res.type('js').send(helper.outputFiles[0].text));app.get('/blank',(_,res)=>res.send('<!doctype html><title>Migration test</title>'));app.use(express.static('mobile-dist'));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try{
 const ctx=await browser.newContext({viewport:{width:390,height:844}}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const base='http://127.0.0.1:'+server.address().port,period=currentPeriod(),date=period+'-01';
 await page.goto(base+'/blank');
 await page.evaluate(async date=>{await new Promise((resolve,reject)=>{const req=indexedDB.open('tirfinance-local',1);req.onupgradeneeded=()=>{req.result.createObjectStore('transactions',{keyPath:'id'});req.result.createObjectStore('settings',{keyPath:'key'});};req.onsuccess=()=>{const db=req.result,tx=db.transaction('transactions','readwrite');tx.objectStore('transactions').put({id:'old',date,type:'income',amount:50000,category:'salary',description:'Catatan sebelum update',paymentMethod:'Cash'});tx.oncomplete=()=>{db.close();resolve();};};req.onerror=()=>reject(req.error);});},date);
 await page.goto(base);await page.locator('#loading').waitFor({state:'hidden'});await page.addScriptTag({url:base+'/test-store.js',type:'module'});await page.waitForFunction(()=>!!window.walletTest);
 const call=(path,body,method)=>page.evaluate(async({path,body,method})=>{const r=await window.TirFinanceNative.request('/api'+path,{method:method||(body?'POST':'GET'),...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};},{path,body,method});
 const route=async()=>{await page.locator('[data-mobile-nav=cards]').click();await page.locator('#loading').waitFor({state:'hidden'});await page.locator('#view-cards').waitFor({state:'visible'});};
 await route();assert.equal(await page.locator('.mobile-bottom-nav a').count(),5);
 let list=(await call('/wallets?period='+period)).data.wallets;assert.ok(list.some(w=>w.id==='legacy'&&w.balance===50000));
 await page.locator('[data-new-wallet]').click();await page.locator('#wallet-name').fill('BCA');await page.locator('#wallet-opening').fill('1000000');await page.locator('#wallet-date').fill(date);await page.locator('#wallet-form button[type=submit]').click();await page.locator('#wallet-dialog').waitFor({state:'hidden'});
 list=(await call('/wallets?period='+period)).data.wallets;const bank=list.find(w=>w.name==='BCA');assert.equal(bank.balance,1000000);
 const go=(await call('/wallets',{name:'GoPay',kind:'ewallet',color:'cyan',openingBalance:100000,openingDate:date})).data;
 const expense=(await call('/transactions',{date,type:'expense',amount:25000,category:'food',description:'Makan siang',paymentMethod:'Transfer Bank',walletId:bank.id})).data;
 assert.equal((await call('/wallets/'+bank.id+'/history?period='+period)).data.wallet.balance,975000);
 assert.equal((await call('/transfers',{date,amount:200000,fromWalletId:bank.id,toWalletId:bank.id})).status,400);
 assert.equal((await call('/transfers',{date,amount:2000000,fromWalletId:bank.id,toWalletId:go.id})).status,400);
 const transfer=(await call('/transfers',{date,amount:200000,fromWalletId:bank.id,toWalletId:go.id,description:'Isi saldo GoPay'})).data;
 list=(await call('/wallets?period='+period)).data.wallets;assert.equal(list.find(w=>w.id===bank.id).balance,775000);assert.equal(list.find(w=>w.id===go.id).balance,300000);
 let summary=(await call('/dashboard?period='+period)).data.summary;assert.equal(summary.expense,25000);assert.equal(summary.income,50000);assert.equal(summary.closingBalance,1125000);
 await call('/transactions/'+expense.id,{...expense,amount:30000},'PUT');assert.equal((await call('/wallets/'+bank.id+'/history?period='+period)).data.wallet.balance,770000);
 await call('/transactions/'+expense.id,null,'DELETE');assert.equal((await call('/wallets/'+bank.id+'/history?period='+period)).data.wallet.balance,800000);
 await call('/transfers/'+transfer.id,null,'DELETE');assert.equal((await call('/wallets/'+bank.id+'/history?period='+period)).data.wallet.balance,1000000);
 await call('/transactions',{date,type:'expense',amount:25000,category:'food',description:'Makan siang',paymentMethod:'Transfer Bank',walletId:bank.id});
 await call('/transfers',{date,amount:200000,fromWalletId:bank.id,toWalletId:go.id,description:'Isi saldo GoPay'});
 await call('/wallets/cash',{name:'Tunai',kind:'cash',color:'sand',openingBalance:75000,openingDate:date},'PUT');
 const backup=await page.evaluate(()=>window.walletTest.backup());assert.equal(backup.version,3);assert.equal(backup.transfers.length,1);
 const snapshot=JSON.stringify(backup);
 const invalid=await page.evaluate(async data=>{try{await window.walletTest.importBackup({...data,transactions:[...data.transactions,{id:'broken',date:data.wallets[0].openingDate,type:'income',amount:1,description:'Invalid reference',category:'other',paymentMethod:'Cash',walletId:'missing'}]});return false;}catch{return true;}},backup);assert.equal(invalid,true);
 assert.equal(JSON.stringify(await page.evaluate(()=>window.walletTest.backup())).replace(/"createdAt":"[^"]+"/,''),snapshot.replace(/"createdAt":"[^"]+"/,''));
 await route();await page.locator('[data-toggle-balances]').click();await page.reload();await route();assert.equal(await page.locator('[data-toggle-balances]').getAttribute('aria-pressed'),'true');await page.locator('[data-toggle-balances]').click();
 await page.screenshot({path:'work/offline-ui/cards.png',fullPage:true});
 await page.locator(`[data-open-wallet="${bank.id}"]`).click();assert.ok((await page.locator('.wallet-history').innerText()).includes('Isi saldo GoPay'));
 await page.screenshot({path:'work/offline-ui/card-history.png',fullPage:true});
 for(const width of [320,360,390,430]){
  await page.setViewportSize({width,height:844});
  const check=async()=>assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('main,.view,dialog[open],.wallet-visual,.wallet-history-row')].filter(e=>e.getClientRects().length&&e.scrollWidth>e.clientWidth+1).map(e=>e.id||e.className)),[],`horizontal overflow ${width}`);
  await check();await page.locator('[data-edit-wallet]').click();await check();await page.locator('[data-close-wallet]').first().click();await page.locator('[data-new-transfer]').click();await check();await page.locator('[data-close-transfer]').first().click();
 }
 await page.setViewportSize({width:390,height:844});await page.locator('[data-all-wallets]').click();
 await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>document.documentElement.setAttribute('data-bs-theme','dark'));await page.screenshot({path:'work/offline-ui/cards-dark.png',fullPage:true});
 const ctx2=await browser.newContext(),p2=await ctx2.newPage();await p2.goto(base);await p2.locator('#loading').waitFor({state:'hidden'});await p2.addScriptTag({url:base+'/test-store.js',type:'module'});await p2.waitForFunction(()=>!!window.walletTest);
 await p2.evaluate(data=>window.walletTest.importBackup(data),backup);let restored=await p2.evaluate(()=>window.walletTest.backup());assert.equal(restored.wallets.find(w=>w.id==='cash').openingBalance,75000);assert.equal(restored.transactions.length,backup.transactions.length);assert.equal(restored.transfers.length,1);
 await p2.evaluate(data=>window.walletTest.importBackup(data),backup);restored=await p2.evaluate(()=>window.walletTest.backup());assert.equal(restored.transactions.length,backup.transactions.length);assert.equal(restored.transfers.length,1);
 assert.deepEqual(errors,[]);await ctx2.close();await ctx.close();console.log('PASS: migrasi IndexedDB v1, kartu/saldo awal, CRUD saldo, transfer konservatif, laporan tanpa hitung ganda, backup v2/restore/deduplikasi/rollback, sembunyikan saldo persisten, kartu dan dialog 320–430px.');
 }finally{await browser.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
