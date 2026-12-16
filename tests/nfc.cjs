const assert=require('node:assert/strict'),express=require('express'),{chromium}=require('@playwright/test');
async function run(){
 const helper=await require('esbuild').build({stdin:{contents:"import {recordScan} from './mobile/nfc-store.js';import {backup,importBackup} from './mobile/local-store.js';window.nfcTest={recordScan,backup,importBackup};",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
 const app=express();app.get('/test-nfc.js',(_,res)=>res.type('js').send(helper.outputFiles[0].text));app.use(express.static('mobile-dist'));const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port;
  const setup=async p=>{await p.goto(base);await p.locator('#loading').waitFor({state:'hidden'});await p.addScriptTag({url:base+'/test-nfc.js',type:'module'});await p.waitForFunction(()=>!!window.nfcTest);};await setup(page);
  const scan=(balance,key='a'.repeat(64),issuer='flazz')=>page.evaluate(s=>window.nfcTest.recordScan(s),{balance,key,issuer});
  const call=(path,body)=>page.evaluate(async({path,body})=>{const r=await window.TirFinanceNative.request('/api'+path,body?{method:'POST',body:JSON.stringify(body)}:{});return {status:r.status,data:await r.json()};},{path,body});
  const first=await scan(100000);assert.equal(first.first,true);assert.equal(first.adjustment,0);
  assert.equal((await scan(100000)).unchanged,true);assert.equal((await scan(75000)).adjustment,-25000);assert.equal((await scan(125000)).adjustment,50000);
  let b=await page.evaluate(()=>window.nfcTest.backup());assert.equal(b.scans.length,3);assert.equal(b.transactions.length,0);
  const summary=(await call('/dashboard')).data.summary;assert.equal(summary.income,0);assert.equal(summary.expense,0);assert.equal(summary.closingBalance,125000);
  const period=b.scans[0].date.slice(0,7);
  const history=(await call('/wallets/'+first.walletId+'/history?period='+period)).data.history;assert.equal(history[0].balanceAfter,125000);assert.equal(history.filter(t=>t.entryType==='nfc').length,2);
  const invalid=await page.evaluate(async()=>{try{await window.nfcTest.recordScan({issuer:'flazz',key:'a'.repeat(64),balance:-1});return false;}catch{return true;}});assert.equal(invalid,true);
  await call('/transactions',{date:b.scans[0].date,type:'expense',category:'food',amount:10000,paymentMethod:'E-Wallet',description:'Sudah dicatat',walletId:first.walletId});assert.equal((await scan(115000)).adjustment,0);assert.equal((await call('/dashboard')).data.summary.expense,10000);
  await scan(20000,'b'.repeat(64),'kmt');assert.equal((await call('/wallets')).data.wallets.filter(w=>w.nfcKey).length,2);
  b=await page.evaluate(()=>window.nfcTest.backup());
  await page.locator('[data-mobile-nav=cards]').click();await page.locator('#loading').waitFor({state:'hidden'});await page.locator('[data-scan-nfc]').click();await page.getByText('Scan hanya tersedia di APK Android',{exact:false}).waitFor();
  for(const width of [320,360,390,430]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('#nfc-dialog').scrollWidth<=document.querySelector('#nfc-dialog').clientWidth+1),true);}
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>getComputedStyle(document.getElementById('nfc-dialog')).opacity==='1');await page.screenshot({path:'work/offline-ui/nfc-dialog.png'});await page.locator('#nfc-close').click();
  await page.locator(`[data-open-wallet="${first.walletId}"]`).click();await page.screenshot({path:'work/offline-ui/nfc-history.png',fullPage:true});await page.locator('[data-toggle-balances]').click();await page.waitForFunction(()=>document.querySelector('[data-toggle-balances]').getAttribute('aria-pressed')==='true');assert.ok(!(await page.locator('#wallet-content .quiet-note').innerText()).includes('115.000'));await page.locator('[data-toggle-balances]').click();
  const ctx2=await browser.newContext(),p2=await ctx2.newPage();await setup(p2);await p2.evaluate(data=>window.nfcTest.importBackup(data),b);await p2.evaluate(data=>window.nfcTest.importBackup(data),b);
  const restored=await p2.evaluate(()=>window.nfcTest.backup());assert.equal(restored.scans.length,b.scans.length);assert.equal(restored.wallets.filter(w=>w.nfcKey).length,2);assert.equal(restored.transactions.length,b.transactions.length);
  const repeat=await p2.evaluate(()=>window.nfcTest.recordScan({issuer:'flazz',key:'a'.repeat(64),balance:115000}));assert.equal(repeat.unchanged,true);
  const before=(await p2.evaluate(()=>window.nfcTest.backup())).scans.length;const rejected=await p2.evaluate(async data=>{try{await window.nfcTest.importBackup({...data,scans:[{...data.scans[0],id:'bad',walletId:'missing'}]});return false;}catch{return true;}},b);assert.equal(rejected,true);assert.equal((await p2.evaluate(()=>window.nfcTest.backup())).scans.length,before);
  assert.deepEqual(errors,[]);await ctx2.close();await ctx.close();console.log('PASS: simulated NFC first/changed/unchanged balances, manual-record reconciliation, no invented spending/income, separate cards, backup v3 restore/deduplication/rollback, browser unsupported message, NFC dialog 320–430px. Hardware not simulated or certified.');
 }finally{await browser.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
