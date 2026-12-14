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
let opened;
function database() {
  if (!opened)
    opened = new Promise((resolve, reject) => {
      const request = indexedDB.open("tirfinance-local", 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        db.createObjectStore("transactions", { keyPath: "id" });
        db.createObjectStore("settings", { keyPath: "key" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        opened = null;
        reject(
          new Error(
            "Penyimpanan HP belum bisa dibuka. Tutup lalu buka kembali aplikasi.",
          ),
        );
      };
      request.onblocked = () =>
        reject(new Error("Tutup jendela TirFinance lain lalu buka kembali."));
    });
  return opened;
}
async function run(stores, mode, action) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () =>
      reject(
        new Error(
          "Catatan belum tersimpan. Periksa ruang penyimpanan HP lalu coba lagi.",
        ),
      );
    tx.onabort = () =>
      reject(
        new Error("Perubahan dibatalkan. Catatan sebelumnya tetap tersimpan."),
      );
    action(tx, (value) => {
      result = value;
    });
  });
}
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
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      await run(["transactions"], "readwrite", (tx, set) => {
        tx.objectStore("transactions").add(data);
        set(data);
      });
      return json(data, 201);
    }
    if (
      path.startsWith("/api/transactions/") &&
      ["PUT", "DELETE"].includes(method)
    ) {
      const id = decodeURIComponent(path.slice("/api/transactions/".length));
      let found = false;
      const valid = method === "PUT" ? validateTransaction(body) : null;
      await run(["transactions"], "readwrite", (tx, set) => {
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
              updatedAt: new Date().toISOString(),
            };
            store.put(data);
            set(data);
          }
        };
      });
      return found
        ? json({ success: true })
        : json({ error: "Transaksi tidak ditemukan." }, 404);
    }
    const rows = await all();
    if (path === "/api/transactions")
      return json(
        rows
          .filter((t) => dateKey(t.date).startsWith(period))
          .sort(
            (a, b) =>
              b.date.localeCompare(a.date) ||
              String(b.createdAt || "").localeCompare(
                String(a.createdAt || ""),
              ),
          ),
      );
    if (path === "/api/dashboard") {
      const setting = await settings();
      return json({
        period,
        summary: summarize(rows, period),
        previous: summarize(rows, shiftPeriod(period, -1)),
        trend: Array.from({ length: 6 }, (_, i) =>
          summarize(rows, shiftPeriod(period, i - 5)),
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
        months: monthlyReport(rows, year).map((m) => ({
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
  return run(["transactions", "settings"], "readonly", (tx, set) => {
    const result = {
      format: "tirfinance-backup",
      version: 1,
      createdAt: new Date().toISOString(),
      transactions: [],
      settings: { budgets: {}, budgetLimit: 0 },
    };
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
  return run(["transactions", "settings"], "readwrite", (tx, set) => {
    const store = tx.objectStore("transactions");
    let added = 0,
      skipped = parsed.length - records.length;
    for (const record of records) {
      const req = store.get(record.id);
      req.onsuccess = () => {
        if (req.result) skipped++;
        else {
          store.add(record);
          added++;
        }
        set({ added, skipped, latestPeriod });
      };
    }
    const config = tx.objectStore("settings"),
      req = config.get("finance");
    req.onsuccess = () => {
      const old = req.result?.value;
      config.put({
        key: "finance",
        value: {
          budgetLimit: old?.budgetLimit ?? limit,
          budgets: { ...budgets, ...old?.budgets },
        },
      });
    };
    set({ added, skipped, latestPeriod });
  });
}
