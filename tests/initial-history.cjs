const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict'),express=require('express'),{chromium}=require('@playwright/test');
async function run(){
 const dir=path.resolve('work/migration-test');fs.mkdirSync(dir,{recursive:true});
 const sample={id:'old-1',date:'2026-10-01',type:'income',amount:100,description:'Contoh migrasi',category:'salary',paymentMethod:'Cash'};
 const file=path.join(dir,'fixture.json');fs.writeFileSync(file,JSON.stringify([sample,{...sample,id:'old-2',date:'2026-10-02',amount:200}]));
 cp.execFileSync(process.execPath,['scripts/build-mobile.cjs','--history',file,'--outdir',path.join(dir,'dist')],{stdio:'pipe'});
 const helper=await require('esbuild').build({stdin:{contents:"import {backup} from './mobile/local-store.js';window.migrationTest={backup};",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
 const app=express();app.get('/helper.js',(_,res)=>res.type('js').send(helper.outputFiles[0].text));app.get('/blank',(_,res)=>res.send('<!doctype html><title>Test</title>'));app.use(express.static(path.join(dir,'dist')));const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),base='http://127.0.0.1:'+server.address().port,errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/blank');await page.evaluate(async record=>new Promise((resolve,reject)=>{const req=indexedDB.open('tirfinance-local',1);req.onupgradeneeded=()=>{req.result.createObjectStore('transactions',{keyPath:'id'});req.result.createObjectStore('settings',{keyPath:'key'});};req.onsuccess=()=>{const db=req.result,t=db.transaction('transactions','readwrite');t.objectStore('transactions').put({...record,amount:999});t.objectStore('transactions').put({...record,id:'phone-only',amount:77});t.oncomplete=()=>{db.close();resolve();};};req.onerror=()=>reject(req.error);}),sample);
 await page.goto(base);await page.locator('#view-transactions').waitFor({state:'visible'});await page.locator('#loading').waitFor({state:'hidden'});assert.equal(await page.locator('#period').inputValue(),'2026-10');
 await page.addScriptTag({url:base+'/helper.js',type:'module'});await page.waitForFunction(()=>!!window.migrationTest);let data=await page.evaluate(()=>window.migrationTest.backup());assert.equal(data.transactions.length,3);assert.equal(data.transactions.find(r=>r.id==='old-1').amount,999);assert.equal(data.transactions.find(r=>r.id==='phone-only').amount,77);
 await page.evaluate(()=>window.TirFinanceNative.request('/api/transactions/old-2',{method:'DELETE'}));await page.reload();await page.locator('#loading').waitFor({state:'hidden'});await page.addScriptTag({url:base+'/helper.js',type:'module'});await page.waitForFunction(()=>!!window.migrationTest);data=await page.evaluate(()=>window.migrationTest.backup());assert.equal(data.transactions.length,2);assert.ok(!data.transactions.some(r=>r.id==='old-2'));
 const before=await page.evaluate(()=>new Promise(resolve=>{const req=indexedDB.open('tirfinance-local');req.onsuccess=()=>{const db=req.result,t=db.transaction('settings'),r=t.objectStore('settings').getAll();r.onsuccess=()=>{resolve(r.result.find(s=>s.key.startsWith('initial-history:')).value);db.close();};};}));assert.equal(before.completed,true);assert.equal(before.before.transactions.length,2);assert.deepEqual(errors,[]);
 const publicBundle=fs.readFileSync('mobile-dist/js/native-app.js','utf8');assert.ok(!publicBundle.includes('Contoh migrasi'));
 console.log('PASS: private-build auto migration opens history month, preserves edited/local IDs, no duplication, pre-import snapshot, completion marker prevents deleted records reappearing; public bundle excludes private fixture.');
 }finally{await browser.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
