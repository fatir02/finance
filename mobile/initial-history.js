import {backup,importBackup} from './local-store.js';
import {run} from './db.js';

// Only private builds receive this payload. Public builds define it as null.
export async function restoreInitialHistory(payload){
 if(!payload)return null;
 const key='initial-history:'+payload.migrationId;
 const existing=await run(['settings'],'readonly',(tx,set)=>{const r=tx.objectStore('settings').get(key);r.onsuccess=()=>set(r.result?.value);});
 if(existing?.completed)return null;
 // Preserve the entire pre-import ledger before making any changes. A failed
 // import remains retryable; repeated IDs are never overwritten.
 if(!existing){const before=await backup();await run(['settings'],'readwrite',(tx,set)=>{tx.objectStore('settings').put({key,value:{before,completed:false}});set(true);});}
 const result=await importBackup({transactions:payload.transactions});
 await run(['settings'],'readwrite',(tx,set)=>{const store=tx.objectStore('settings'),r=store.get(key);r.onsuccess=()=>{store.put({key,value:{...r.result.value,completed:true,result}});set(true);};});
 return result;
}
