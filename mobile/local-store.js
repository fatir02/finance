import reports from "../lib/reports.cjs";
const {
  dateKey,
  currentPeriod,
  validPeriod,
  shiftPeriod,
  summarize,
  monthlyReport,
  compareExpenses,
  validateTransaction,
} = reports;
import {validateScan} from './nfc-store.js';
import {run,collect} from './db.js';
import {walletRequest,ledger} from './wallet-store.js';
import {openingEntries,walletId,validateWallet} from './wallet-ledger.js';
const all = () =>
  run(["transactions"], "readonly", (tx, set) => {
    const req = tx.objectStore("transactions").getAll();
    req.onsuccess = () => set(req.result);
  });
async function settings() {
  return run(["settings"], "readonly", (tx, set) => {
    const req = tx.objectStore("settings").get("finance");
    req.onsuccess = () =>
      set(req.result?.value || { budgets: {}, budgetLimit: 0 });
  });
}
function budgetFor(setting, period) {
  return setting.budgets?.[period] ?? setting.budgetLimit ?? 0;
}
function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
export async function localRequest(raw, options = {}) {
  try {
    const url = new URL(raw, "https://localhost"),
      path = url.pathname,
      method = options.method || "GET",
      body = options.body ? JSON.parse(options.body) : {};
    if(path.startsWith("/api/wallets")||path.startsWith("/api/transfers"))return await walletRequest(path,method,body,url.searchParams.get("period")||currentPeriod());
    if (path === "/api/auth/me")
      return json({
        id: "local-device",
        name: "Catatan pribadi",
        email: "HP ini",
      });
    const period = url.searchParams.get("period") || currentPeriod();
    if (!validPeriod(period)) throw new Error("Bulan tidak valid.");
    if (path === "/api/settings" && method === "GET")
      return json({ period, budgetLimit: budgetFor(await settings(), period) });
    if (path === "/api/settings/budget" && method === "POST") {
      if (
        !validPeriod(body.period) ||
        !Number.isSafeInteger(body.limit) ||
        body.limit < 0 ||
        body.limit > 1e12
      )
        throw new Error("Anggaran tidak valid.");
      await run(["settings"], "readwrite", (tx, set) => {
        const store = tx.objectStore("settings"),
          req = store.get("finance");
        req.onsuccess = () => {
          const value = req.result?.value || { budgets: {}, budgetLimit: 0 };
          value.budgets = { ...value.budgets, [body.period]: body.limit };
          store.put({ key: "finance", value });
          set({ success: true });
        };
      });
      return json({ success: true });
    }
    if (path === "/api/transactions" && method === "POST") {
      const data = {
        ...validateTransaction(body),
        walletId:body.walletId||"cash",
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      await run(['transactions','wallets'],'readwrite',(tx,set,fail)=>{const req=tx.objectStore('wallets').get(data.walletId);req.onsuccess=()=>{if(!req.result||req.result.archived){fail(new Error('Pilih kartu yang tersedia.'));return;}if(data.date<req.result.openingDate){fail(new Error('Tanggal transaksi lebih awal dari saldo awal kartu.'));return;}tx.objectStore('transactions').add(data);set(data);};});
      return json(data, 201);
    }
    if (
      path.startsWith("/api/transactions/") &&
      ["PUT", "DELETE"].includes(method)
    ) {
      const id = decodeURIComponent(path.slice("/api/transactions/".length));
      let found = false;
      const valid = method === "PUT" ? validateTransaction(body) : null;
      await run(["transactions","wallets"], "readwrite", (tx, set,fail) => {
        const store = tx.objectStore("transactions"),
          req = store.get(id);
        req.onsuccess = () => {
          if (!req.result) {
            set(null);
            return;
          }
          found = true;
          if (method === "DELETE") {
            store.delete(id);
            set({ success: true });
          } else {
            const data = {
              ...req.result,
              ...valid,
              walletId:body.walletId||req.result.walletId||"legacy",
              updatedAt: new Date().toISOString(),
            };
            const check=tx.objectStore('wallets').get(data.walletId);check.onsuccess=()=>{if(!check.result||check.result.archived){fail(new Error('Kartu tidak ditemukan.'));return;}if(data.date<check.result.openingDate){fail(new Error('Tanggal transaksi lebih awal dari saldo awal kartu.'));return;}store.put(data);set(data);};
          }
        };
      });
      return found
        ? json({ success: true })
        : json({ error: "Transaksi tidak ditemukan." }, 404);
    }
    const rows = (await ledger()).transactions;
    if (path === "/api/transactions"){
      const walletMap=new Map((await ledger()).wallets.map(w=>[w.id,w.name]));
      return json(
        rows.map(t=>({...t,walletId:walletId(t),walletName:walletMap.get(walletId(t))||"Catatan lama"}))
          .filter((t) => dateKey(t.date).startsWith(period))
          .sort(
            (a, b) =>
              b.date.localeCompare(a.date) ||
              String(b.createdAt || "").localeCompare(
                String(a.createdAt || ""),
              ),
          ),
      );
    }
    if (path === "/api/dashboard") {
      const setting = await settings();
      const balances=openingEntries((await ledger()).wallets);
      return json({
        period,
        summary: summarize(rows, period,balances),
        previous: summarize(rows, shiftPeriod(period, -1),balances),
        trend: Array.from({ length: 6 }, (_, i) =>
          summarize(rows, shiftPeriod(period, i - 5),balances),
        ),
        budget: budgetFor(setting, period),
        monthlyInsight: compareExpenses(
          rows,
          period < currentPeriod() ? period : shiftPeriod(currentPeriod(), -1),
        ),
      });
    }
    if (path === "/api/reports/monthly") {
      const year = Number(
        url.searchParams.get("year") || currentPeriod().slice(0, 4),
      );
      if (!Number.isInteger(year) || year < 1900 || year > 2200)
        throw new Error("Tahun tidak valid.");
      const setting = await settings();
      return json({
        year,
        months: monthlyReport(rows, year,new Date(),openingEntries((await ledger()).wallets)).map((m) => ({
          ...m,
          budget: budgetFor(setting, m.period),
        })),
      });
    }
    return json({ error: "Fitur tidak tersedia." }, 404);
  } catch (error) {
    return json({ error: error.message || "Data belum dapat diproses." }, 400);
  }
}
export async function backup() {
  return run(["transactions", "settings","wallets","transfers","scans"], "readonly", (tx, set) => {
    const result = {
      format: "tirfinance-backup",
      version: 3,
      createdAt: new Date().toISOString(),
      transactions: [],
      wallets:[],transfers:[],scans:[],
      settings: { budgets: {}, budgetLimit: 0 },
    };
    const scanRequest=tx.objectStore('scans').getAll();scanRequest.onsuccess=()=>{result.scans=scanRequest.result;set(result);};
    const walletRequest=tx.objectStore('wallets').getAll(),transfersRequest=tx.objectStore('transfers').getAll();walletRequest.onsuccess=()=>{result.wallets=walletRequest.result;set(result);};transfersRequest.onsuccess=()=>{result.transfers=transfersRequest.result;set(result);};
    const rows = tx.objectStore("transactions").getAll(),
      config = tx.objectStore("settings").get("finance");
    rows.onsuccess = () => {
      result.transactions = rows.result;
      set(result);
    };
    config.onsuccess = () => {
      result.settings = config.result?.value || result.settings;
      set(result);
    };
  });
}
export async function importBackup(payload) {
  if(payload?.format==='tirfinance-backup'&&![1,2,3].includes(payload.version))throw new Error('Versi cadangan belum didukung.');
  const input = Array.isArray(payload) ? payload : payload?.transactions;
  if (!Array.isArray(input) || input.length > 100000)
    throw new Error("File bukan cadangan transaksi yang didukung.");
  const parsed = input.map((item, index) => {
    try {
        if(!item||typeof item!=='object'||Array.isArray(item)||typeof item.date!=='string'||!item.date)throw new Error('Tanggal atau isi transaksi tidak valid.');
      const id = String(item.id || item._id || "");
      if (!id || id.length > 120)
        throw new Error("ID transaksi tidak tersedia.");
      const value = validateTransaction({ ...item, date: dateKey(item.date) });
      return {
        ...value,
        walletId:item.walletId||"legacy",
        id,
        createdAt:
          typeof item.createdAt === "string"
            ? item.createdAt
            : new Date().toISOString(),
      };
    } catch (error) {
      throw new Error(
        `Transaksi ke-${index + 1}: ${error.message} Tidak ada catatan yang diimpor.`,
      );
    }
  });
  const records = [
    ...new Map(parsed.map((record) => [record.id, record])).values(),
  ];
  const latestPeriod = records
    .map((r) => r.date.slice(0, 7))
    .sort()
    .at(-1);
  const incoming = payload?.settings || { budgets: {}, budgetLimit: 0 };
  const budgets = {};
  for (const [period, value] of Object.entries(incoming.budgets || {})) {
    if (
      !validPeriod(period) ||
      !Number.isSafeInteger(value) ||
      value < 0 ||
      value > 1e12
    )
      throw new Error("Anggaran dalam cadangan tidak valid.");
    budgets[period] = value;
  }
  const limit = Number(incoming.budgetLimit || 0);
  if (!Number.isSafeInteger(limit) || limit < 0 || limit > 1e12)
    throw new Error("Anggaran dalam cadangan tidak valid.");
  const importedWallets=payload?.wallets||[];const importedTransfers=payload?.transfers||[];
  if(!Array.isArray(importedWallets)||importedWallets.length>500||!Array.isArray(importedTransfers)||importedTransfers.length>100000)throw new Error('Daftar kartu atau transfer tidak valid.');
  const validatedWallets=importedWallets.map(w=>{if(typeof w.id!=='string'||!w.id||w.id.length>120)throw new Error('ID kartu tidak valid.');let nfc={};if(w.nfcKey){validateScan({key:w.nfcKey,issuer:w.nfcIssuer,balance:w.nfcLastBalance});if(typeof w.nfcLastScanAt!=='string'||!Number.isFinite(Date.parse(w.nfcLastScanAt)))throw new Error('Waktu scan kartu tidak valid.');nfc={nfcKey:w.nfcKey,nfcIssuer:w.nfcIssuer,nfcLastBalance:w.nfcLastBalance,nfcLastScanAt:w.nfcLastScanAt};}return {...validateWallet(w),...nfc,id:w.id,archived:!!w.archived};});
  const validatedTransfers=importedTransfers.map(t=>{const valid=validateTransaction({date:t.date,type:'expense',category:'other',amount:t.amount,description:t.description||'Pindah saldo',paymentMethod:'Transfer Bank'});if(typeof t.id!=='string'||!t.id||t.id.length>120||typeof t.fromWalletId!=='string'||typeof t.toWalletId!=='string'||t.fromWalletId===t.toWalletId)throw new Error('Transfer dalam cadangan tidak valid.');return {id:t.id,fromWalletId:t.fromWalletId,toWalletId:t.toWalletId,amount:valid.amount,date:valid.date,description:valid.description,createdAt:typeof t.createdAt==='string'?t.createdAt:''};});
  const incomingScans=payload?.scans||[];if(!Array.isArray(incomingScans)||incomingScans.length>100000)throw new Error('Daftar scan tidak valid.');
  const validatedScans=incomingScans.map(s=>{const valid=validateScan(s);validateTransaction({date:s.date,type:'income',category:'other',amount:1,description:'Validasi tanggal scan',paymentMethod:'E-Wallet'});if(typeof s.id!=='string'||!s.id||s.id.length>120||typeof s.walletId!=='string'||typeof s.date!=='string'||dateKey(s.date)!==s.date||!validPeriod(s.date.slice(0,7))||!Number.isSafeInteger(s.adjustment)||Math.abs(s.adjustment)>1e12||typeof s.createdAt!=='string'||!Number.isFinite(Date.parse(s.createdAt)))throw new Error('Riwayat scan tidak valid.');return {...valid,id:s.id,walletId:s.walletId,date:s.date,adjustment:s.adjustment,createdAt:s.createdAt};});
  return run(['transactions','settings','wallets','transfers','scans'],'readwrite',(tx,set,fail)=>collect(tx,['transactions','wallets','transfers','scans'],old=>{
    const walletMap=new Map(old.wallets.map(w=>[w.id,w]));
    for(const w of validatedWallets){const existing=walletMap.get(w.id);if(!existing||(!existing.updatedAt&&!existing.createdAt&&!existing.openingBalance&&!old.transactions.some(t=>walletId(t)===w.id)&&!old.transfers.some(t=>t.fromWalletId===w.id||t.toWalletId===w.id))){walletMap.set(w.id,w);tx.objectStore('wallets').put(w);}}
    for(const record of records){const wallet=walletMap.get(record.walletId);if(!wallet||record.date<wallet.openingDate)throw new Error('Kartu atau tanggal transaksi dalam cadangan tidak cocok. Tidak ada data yang diimpor.');}
    for(const record of validatedTransfers){const from=walletMap.get(record.fromWalletId),to=walletMap.get(record.toWalletId);if(!from||!to||record.date<from.openingDate||record.date<to.openingDate)throw new Error('Kartu transfer dalam cadangan tidak cocok.');}
    const keys=new Set();for(const w of walletMap.values())if(w.nfcKey){if(keys.has(w.nfcKey))throw new Error('Identitas kartu NFC duplikat.');keys.add(w.nfcKey);}
    let addedScans=0;const scanIds=new Set(old.scans.map(s=>s.id));for(const s of validatedScans){const w=walletMap.get(s.walletId);if(!w||w.nfcKey!==s.key||w.nfcIssuer!==s.issuer||s.date<w.openingDate)throw new Error('Referensi riwayat NFC tidak cocok.');if(!scanIds.has(s.id)){tx.objectStore('scans').add(s);scanIds.add(s.id);addedScans++;}}
    const ids=new Set(old.transactions.map(t=>t.id));let added=0,skipped=parsed.length-records.length;
    for(const record of records){if(ids.has(record.id))skipped++;else{tx.objectStore('transactions').add(record);ids.add(record.id);added++;}}
    const transferIds=new Set(old.transfers.map(t=>t.id));for(const record of validatedTransfers)if(!transferIds.has(record.id)){tx.objectStore('transfers').add(record);transferIds.add(record.id);}
    const config=tx.objectStore('settings'),req=config.get('finance');req.onsuccess=()=>{const value=req.result?.value;config.put({key:'finance',value:{budgetLimit:value?.budgetLimit??limit,budgets:{...budgets,...value?.budgets}}});};set({added,skipped,latestPeriod,addedScans});
  },fail));
}
