import {registerPlugin,Capacitor} from '@capacitor/core';
import {recordScan} from './nfc-store.js';
const Nfc=registerPlugin('TirFinanceNfc');
const money=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);
export function installNfcUI(){
 const dialog=document.createElement('dialog');dialog.id='nfc-dialog';dialog.className='wallet-dialog';dialog.setAttribute('aria-labelledby','nfc-title');
 dialog.innerHTML='<div class="dialog-heading"><h2 id="nfc-title">Scan kartu NFC</h2><button type="button" class="icon-button" id="nfc-close" aria-label="Tutup scan NFC">×</button></div><div class="nfc-target" aria-hidden="true">◉</div><p id="nfc-status" role="status" aria-live="polite"></p><p class="wallet-form-help">Flazz, Mandiri e-money, dan KMT FeliCa: dukungan awal, perlu diuji pada kartumu. BRIZZI, KMT lama, dan kartu ATM/debit belum didukung.</p><p class="wallet-form-help">Buka aplikasi lalu tap kartu setiap selesai digunakan. Scan pertama membuat saldo awal; scan berikutnya menyimpan selisih sejak pencatatan terakhir. Ini bukan rincian belanja atau perjalanan dari chip. Penyesuaian NFC tidak dihitung sebagai belanja/pemasukan agar isi ulang dan transfer tidak terhitung ganda.</p><div class="dialog-actions"><button id="nfc-settings" class="btn btn-outline-secondary" hidden>Nyalakan NFC</button><button id="nfc-start" class="btn btn-primary">Mulai scan</button></div>';
 document.body.append(dialog);let scanning=false,generation=0;
 const status=document.getElementById('nfc-status'),start=document.getElementById('nfc-start'),settings=document.getElementById('nfc-settings');
 const stop=()=>{++generation;if(scanning)Nfc.cancel().catch(()=>{});scanning=false;start.disabled=false;};
 dialog.addEventListener('close',stop);dialog.addEventListener('cancel',stop);document.getElementById('nfc-close').onclick=()=>dialog.close();
 settings.onclick=async()=>{try{await Nfc.settings();}catch{status.textContent='Buka Setelan HP lalu nyalakan NFC.';}};
 async function scan(){const token=++generation;start.disabled=true;settings.hidden=true;
  try{
   if(!Capacitor.isNativePlatform()){status.textContent='Scan hanya tersedia di APK Android pada HP dengan NFC. Pratinjau browser tidak membaca kartu.';return;}
   const state=await Nfc.status();if(token!==generation||!dialog.open)return;if(!state.available){status.textContent='HP ini tidak memiliki pembaca NFC.';return;}if(!state.enabled){status.textContent='NFC belum aktif. Nyalakan di Setelan HP lalu mulai scan lagi.';settings.hidden=false;return;}
   scanning=true;status.textContent='Tempelkan satu kartu di belakang HP. Tahan sampai hasilnya muncul…';
   const reading=await Nfc.scan();if(token!==generation||!dialog.open)return;
   const result=await recordScan(reading);if(token!==generation)return;
   status.textContent=result.first?`Kartu ditambahkan. Saldo scan pertama ${money(result.balance)}. Pemakaian berikutnya tercatat saat kamu scan ulang.`:result.unchanged?`Saldo tetap ${money(result.balance)}. Tidak ada catatan ganda.`:`Saldo ${money(result.balance)}. Selisih ${result.adjustment>=0?'+':'−'}${money(Math.abs(result.adjustment))} dicatat otomatis.`;
   const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());document.getElementById('period').value=parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value;
   window.dispatchEvent(new Event('tirfinance:refresh'));
  }catch(error){if(token===generation)status.textContent=error.message||'Kartu belum bisa dibaca. Coba lagi.';}finally{if(token===generation){scanning=false;start.disabled=false;}}
 }
 start.onclick=scan;
 document.addEventListener('click',event=>{if(event.target.closest('[data-scan-nfc]')){status.textContent='Siapkan kartu uang elektronikmu. Tidak perlu memasukkan nomor kartu atau saldo.';dialog.showModal();scan();}});
}
