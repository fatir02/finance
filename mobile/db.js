let opened;
export function database(){
 if(!opened)opened=new Promise((resolve,reject)=>{
  const request=indexedDB.open('tirfinance-local',3);
  request.onupgradeneeded=()=>{
   const db=request.result;
   if(!db.objectStoreNames.contains('transactions'))db.createObjectStore('transactions',{keyPath:'id'});
   if(!db.objectStoreNames.contains('settings'))db.createObjectStore('settings',{keyPath:'key'});
   if(!db.objectStoreNames.contains('wallets')){const store=db.createObjectStore('wallets',{keyPath:'id'});store.put({id:'legacy',name:'Catatan lama',kind:'other',color:'slate',openingBalance:0,openingDate:'1900-01-01',archived:false});store.put({id:'cash',name:'Tunai',kind:'cash',color:'sand',openingBalance:0,openingDate:'1900-01-01',archived:false});}
   if(!db.objectStoreNames.contains('scans'))db.createObjectStore('scans',{keyPath:'id'});
   if(!db.objectStoreNames.contains('transfers'))db.createObjectStore('transfers',{keyPath:'id'});
  };
  request.onsuccess=()=>{request.result.onversionchange=()=>{request.result.close();opened=null;};resolve(request.result);};
  request.onerror=()=>{opened=null;reject(new Error('Penyimpanan HP belum bisa dibuka. Tutup lalu buka kembali aplikasi.'));};
  request.onblocked=()=>{opened=null;reject(new Error('Tutup jendela TirFinance lain lalu buka kembali.'));};
 });
 return opened;
}
export async function run(stores,mode,action){const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction(stores,mode);let result,failure;tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(failure||new Error('Catatan belum tersimpan. Periksa ruang penyimpanan HP lalu coba lagi.'));tx.onabort=()=>reject(failure||new Error('Perubahan dibatalkan. Catatan sebelumnya tetap tersimpan.'));const fail=error=>{failure=error;tx.abort();};try{action(tx,value=>{result=value;},fail);}catch(error){fail(error);}});}
export function collect(tx,names,callback,fail){const data={};let remaining=names.length;for(const name of names){const req=tx.objectStore(name).getAll();req.onsuccess=()=>{data[name]=req.result;if(--remaining===0){try{callback(data);}catch(error){fail(error);}}};}}
