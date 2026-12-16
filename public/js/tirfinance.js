import {
  CATEGORIES,
  getCategoryById,
  suggestCategory,
  getIncomeCategories,
  getExpenseCategories,
} from "./categories.js";
import { request, exportFile } from "./platform.js";
const $ = (id) => document.getElementById(id);
const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});
const rp = (value) => currency.format(value || 0);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const periodName = (value) =>
  new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value + "-01T12:00:00Z"));
const shortMonth = (value) =>
  new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "UTC" }).format(
    new Date(value + "-01T12:00:00Z"),
  );
const dateName = (value) =>
  new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value.slice(0, 10) + "T12:00:00Z"));
let user = null,
  register = false,
  transactions = [],
  report = null,
  dashboard = null,
  chart = null,
  loadId = 0,
  toastTimer,
  lastCurrent = today().slice(0, 7);
let currentView = "dashboard",
  loaded = false;
const routes = {
  dashboard: ["Dashboard", "Lihat ke mana uangmu bergerak bulan ini."],
  transactions: ["Transaksi", "Semua catatan, lebih mudah ditelusuri."],
  reports: ["Rekap bulanan", "Tinjau perjalanan keuanganmu, bulan demi bulan."],
  settings: ["Pengaturan", "Atur anggaran dan lihat informasi akunmu."],
};
if(document.getElementById("view-cards"))routes.cards=["Kartu & dompet","Saldo dan riwayat setiap sumber dana."];
function setTheme(dark) {
  document.documentElement.dataset.bsTheme = dark ? "dark" : "light";
  try {
    localStorage.setItem("tirfinance-theme", dark ? "dark" : "light");
  } catch {}
  if (dashboard) renderChart();
}
try {
  setTheme(localStorage.getItem("tirfinance-theme") === "dark");
} catch {}
async function api(path, options = {}) {
  const response = await request("/api" + path, {
    credentials: "same-origin",
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const data = await response
    .json()
    .catch(() => ({ error: "Respons server tidak dapat dibaca. Coba lagi." }));
  if (!response.ok) {
    if (response.status === 401 && user) showAuth();
    throw new Error(data.error || "Permintaan gagal. Coba lagi.");
  }
  return data;
}
const send = (path, data, method = "POST") =>
  api(path, { method, body: JSON.stringify(data) });
function notify(message, error = false) {
  clearTimeout(toastTimer);
  $("notification").textContent = message;
  $("notification").classList.toggle("error", error);
  $("notification").hidden = false;
  toastTimer = setTimeout(() => ($("notification").hidden = true), 5000);
}
function showAuth() {
  loadId++;
  user = null;
  transactions = [];
  dashboard = null;
  report = null;
  loaded = false;
  chart?.destroy();
  chart = null;
  $("application").hidden = true;
  $("auth-screen").hidden = false;
  $("boot").hidden = true;
  $("auth-password").value = "";
  $("auth-error").textContent = "";
  if ($("transaction-dialog").open) $("transaction-dialog").close();
}
function showApplication(data) {
  user = data;
  transactions = [];
  dashboard = null;
  report = null;
  $("account-name").textContent = data.name;
  $("avatar").textContent = data.name.charAt(0).toUpperCase();
  $("settings-name").textContent = data.name;
  $("settings-email").textContent = data.email;
  $("auth-screen").hidden = true;
  $("application").hidden = false;
  $("boot").hidden = true;
  $("period").value = window.TirFinanceNative?.initialPeriod || today().slice(0, 7);
  $("report-year").value = today().slice(0, 4);
  $("auth-password").value = "";
  route();
}
function switchAuth() {
  register = !register;
  $("auth-title").textContent = register
    ? "Buat akun TirFinance"
    : "Masuk ke TirFinance";
  $("auth-description").textContent = register
    ? "Mulai catatan keuanganmu sendiri."
    : "Lanjutkan catatan keuanganmu.";
  $("name-field").hidden = !register;
  $("auth-name").required = register;
  $("password-hint").hidden = !register;
  $("auth-password").autocomplete = register
    ? "new-password"
    : "current-password";
  $("auth-submit").textContent = register ? "Buat akun" : "Masuk";
  $("auth-switch-label").textContent = register
    ? "Sudah punya akun?"
    : "Belum punya akun?";
  $("auth-switch").textContent = register ? "Masuk" : "Buat akun";
  $("auth-error").textContent = "";
}
$("auth-switch").addEventListener("click", switchAuth);
$("auth-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("auth-submit");
  button.disabled = true;
  button.textContent = "Memproses…";
  $("auth-error").textContent = "";
  try {
    const result = await send(register ? "/auth/register" : "/auth/login", {
      name: $("auth-name").value,
      email: $("auth-email").value,
      password: $("auth-password").value,
    });
    showApplication(result);
  } catch (error) {
    $("auth-error").textContent = error.message;
  } finally {
    button.disabled = false;
    button.textContent = register ? "Buat akun" : "Masuk";
  }
});
$("logout").addEventListener("click", async () => {
  try {
    await send("/auth/logout", {});
    showAuth();
    notify("Kamu sudah keluar.");
  } catch (error) {
    notify(error.message, true);
  }
});
$("theme-toggle").addEventListener("click", () =>
  setTheme(document.documentElement.dataset.bsTheme !== "dark"),
);
function menu(open) {
  $("sidebar").classList.toggle("open", open);
  $("menu-backdrop").hidden = !open;
  $("open-menu").setAttribute("aria-expanded", String(open));
}
$("open-menu").addEventListener("click", () => menu(true));
$("close-menu").addEventListener("click", () => menu(false));
$("menu-backdrop").addEventListener("click", () => menu(false));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") menu(false);
});
function route() {
  if (!user) return;
  const key = location.hash.slice(1);
  currentView = routes[key] ? key : "dashboard";
  for (const [id, titles] of Object.entries(routes)) {
    $("view-" + id).hidden = id !== currentView;
    const nav = document.querySelector(`[data-nav="${id}"]`);
    if (id === currentView) nav.setAttribute("aria-current", "page");
    else nav.removeAttribute("aria-current");
  }
  const [title, description] = routes[currentView];
  $("page-title").textContent = title;
  $("route-label").textContent = title;
  $("page-description").textContent = description;
  document.title = title + " · TirFinance";
  $("period-control").hidden = currentView === "reports";
  $("add-transaction").hidden = currentView === "settings";
  menu(false);
  refresh();
}
window.addEventListener("hashchange", route);
if (window.TirFinanceNative?.local)
  routes.settings[1] = "Atur anggaran dan simpan cadangan catatanmu.";
window.addEventListener("tirfinance:refresh", () => {
  if (user && !$("transaction-dialog").open) refresh();
});
$("period").addEventListener("change", () => {
  if ($("period").checkValidity()) refresh();
});
$("report-year").addEventListener("change", () => {
  if ($("report-year").checkValidity()) refresh();
});
$("retry").addEventListener("click", refresh);
async function refresh() {
  if (!user) return;
  const id = ++loadId,
    view = currentView,
    period = $("period").value;
  loaded = false;
  $("loading").hidden = false;
  $("data-error").hidden = true;
  $("view-" + view).hidden = true;
  try {
    if(view==="cards"){await window.TirFinanceWallets.refresh(period);if(id!==loadId)return;} else if (view === "reports") {
      const result = await api(
        "/reports/monthly?year=" + encodeURIComponent($("report-year").value),
      );
      if (id !== loadId) return;
      report = result;
      renderReports();
    } else if (view === "settings") {
      const result = await api(
        "/settings?period=" + encodeURIComponent(period),
      );
      if (id !== loadId) return;
      $("budget-input").value = result.budgetLimit;
    } else {
      const [dash, tx] = await Promise.all([
        api("/dashboard?period=" + encodeURIComponent(period)),
        api("/transactions?period=" + encodeURIComponent(period)),
      ]);
      if (id !== loadId) return;
      dashboard = dash;
      transactions = tx;
      if (view === "dashboard") renderDashboard();
      else renderTransactions();
    }
    if (id !== loadId) return;
    loaded = true;
    $("view-" + view).hidden = false;
  } catch (error) {
    if (id !== loadId) return;
    $("data-error-text").textContent = error.message;
    $("data-error").hidden = false;
  } finally {
    if (id === loadId) $("loading").hidden = true;
  }
}
function renderDashboard() {
  renderInsight();
  const { summary: s, budget } = dashboard;
  document.querySelector(".budget-panel").dataset.state = !budget
    ? "unset"
    : s.expense > budget
      ? "over"
      : s.expense / budget >= 0.8
        ? "warning"
        : "safe";
  $("closing-balance").textContent = rp(s.closingBalance);
  $("opening-balance").textContent = "Saldo awal " + rp(s.openingBalance)+(s.balanceAdjustments?" · Penyesuaian saldo "+rp(s.balanceAdjustments):"");
  $("income").textContent = rp(s.income);
  $("expense").textContent = rp(s.expense);
  $("net").textContent = rp(s.net);
  $("income-count").textContent = s.countIncome + " transaksi bulan ini";
  $("expense-count").textContent = s.countExpense + " transaksi bulan ini";
  $("savings-rate").textContent =
    s.savingsRate === null
      ? "Belum ada pemasukan"
      : new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(
          s.savingsRate,
        ) + "% dari pemasukan";
  $("recent-caption").textContent = periodName(dashboard.period);
  $("recent-table").innerHTML = transactionTable(
    transactions.slice(0, 5),
    false,
  );
  if (budget > 0) {
    const percent = (s.expense / budget) * 100,
      remaining = budget - s.expense;
    $("budget-content").innerHTML =
      `<span class="budget-status ${remaining < 0 ? "danger" : percent >= 80 ? "warning" : ""}">${remaining < 0 ? "Melebihi anggaran" : percent >= 80 ? "Mendekati batas" : "Dalam anggaran"}</span><p class="budget-spent">${rp(s.expense)}</p><span class="budget-caption">dari ${rp(budget)}</span><div class="budget-track" role="progressbar" aria-label="Penggunaan anggaran" aria-valuenow="${Math.round(Math.min(percent, 100))}" aria-valuemin="0" aria-valuemax="100"><div class="budget-fill ${remaining < 0 ? "over-budget" : percent >= 80 ? "warning" : ""}" style="width:${Math.min(percent, 100)}%"></div></div><div class="budget-foot"><span>${remaining < 0 ? "Melebihi" : "Tersisa"} ${rp(Math.abs(remaining))}</span><strong>${Math.round(percent)}%</strong></div>`;
  } else
    $("budget-content").innerHTML =
      '<p class="budget-caption">Belum ada batas pengeluaran untuk bulan ini.</p><a href="#settings" class="text-link">Atur anggaran bulanan</a>';
  $("category-list").innerHTML = s.categories.length
    ? s.categories
        .slice(0, 3)
        .map(
          (c) =>
            `<div class="category-row" data-category="${esc(c.category)}"><div><span>${esc(getCategoryById(c.category).name)}</span><strong>${rp(c.total)}</strong></div><div class="category-track" aria-hidden="true"><div style="width:${Math.min(c.percentage, 100)}%"></div></div></div>`,
        )
        .join("")
    : '<p class="category-empty">Belum ada pengeluaran pada bulan ini.</p>';
  renderChart();
}
function renderInsight() {
  let panel = $("monthly-insight");
  if (!panel) {
    panel = document.createElement("section");
    panel.id = "monthly-insight";
    panel.className = "monthly-insight";
    panel.setAttribute("aria-label", "Perbandingan bulanan");
    document.querySelector(".dashboard-grid").before(panel);
  }
  const insight = dashboard.monthlyInsight;
  if (!insight) {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;
  const name = periodName(insight.period),
    previous = periodName(insight.previousPeriod),
    percent =
      insight.percentage === null
        ? ""
        : new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(
            insight.percentage,
          ) + "%";
  if (!insight.available) {
    panel.className = "monthly-insight";
    panel.innerHTML = `<div><h2>Rekap ${esc(name)}</h2><p>Belum cukup catatan untuk membandingkan dengan ${esc(previous)}. Catat transaksi secara rutin agar perbandingannya bermakna.</p></div><a href="#reports" class="text-link">Lihat rekap</a>`;
    return;
  }
  const label =
    insight.direction === "less"
      ? "lebih hemat"
      : insight.direction === "more"
        ? "lebih boros"
        : "sama dengan bulan sebelumnya";
  const change = insight.biggestChange;
  panel.className =
    "monthly-insight " +
    (insight.direction === "more"
      ? "spending-up"
      : insight.direction === "less"
        ? "spending-down"
        : "");
  const body =
    insight.direction === "same"
      ? `Pengeluaran tetap ${rp(insight.currentExpense)} dibanding ${previous}.`
      : `Pengeluaran ${insight.direction === "less" ? "turun" : "naik"} ${rp(Math.abs(insight.difference))}${percent ? " (" + percent + ")" : ""} dibanding ${previous}.`;
  panel.innerHTML = `<div><h2>${esc(name)}: ${label}</h2><p>${esc(body)}</p>${change ? `<small>${insight.direction === "more" ? "Kenaikan" : "Penghematan"} terbesar: ${esc(getCategoryById(change.category).name)} · ${rp(Math.abs(change.difference))}.</small>` : ""}</div><a href="#reports" class="text-link">Lihat rekap</a>`;
}
function renderChart() {
  if (!dashboard || !window.Chart) return;
  chart?.destroy();
  const dark = document.documentElement.dataset.bsTheme === "dark",
    colors = dark
      ? { text: "#a6b7af", grid: "#33483e" }
      : { text: "#64756e", grid: "#edf1ee" };
  chart = new Chart($("cashflow-chart"), {
    type: "bar",
    data: {
      labels: dashboard.trend.map((t) => shortMonth(t.period)),
      datasets: [
        {
          label: "Pemasukan",
          data: dashboard.trend.map((t) => t.income),
          backgroundColor: "#1f8a5b",
          borderRadius: 3,
          maxBarThickness: 22,
        },
        {
          label: "Pengeluaran",
          data: dashboard.trend.map((t) => t.expense),
          backgroundColor: "#d96045",
          borderRadius: 3,
          maxBarThickness: 22,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? false
        : { duration: 300 },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: { label: (ctx) => ctx.dataset.label + ": " + rp(ctx.raw) },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { color: colors.text, font: { size: 11, family: "Segoe UI" } },
        },
        y: {
          beginAtZero: true,
          border: { display: false },
          grid: { color: colors.grid },
          ticks: {
            maxTicksLimit: 5,
            color: colors.text,
            font: { size: 10, family: "Segoe UI" },
            callback: (v) =>
              v >= 1e6
                ? new Intl.NumberFormat("id-ID", {
                    maximumFractionDigits: 1,
                  }).format(v / 1e6) + " jt"
                : v >= 1000
                  ? v / 1000 + " rb"
                  : v,
          },
        },
      },
    },
  });
  const hasData = dashboard.trend.some((t) => t.count);
  $("chart-note").textContent = hasData
    ? "Nilai dalam rupiah · lihat rincian tiap bulan di Rekap bulanan."
    : "Belum ada transaksi dalam enam bulan ini. Grafik akan terisi setelah transaksi dicatat.";
}
function emptyState(filtered = false) {
  return `<div class="empty-state"><h3>${filtered ? "Tidak ada transaksi yang cocok" : "Belum ada transaksi bulan ini"}</h3><p>${filtered ? "Coba kategori, jenis, atau kata pencarian lain." : "Catat pemasukan atau pengeluaran pertamamu. Rekap akan terisi otomatis."}</p>${filtered ? '<button class="btn btn-outline-secondary" data-reset-filter>Hapus filter</button>' : '<button class="btn btn-primary" data-new-transaction>Tambah transaksi</button>'}</div>`;
}
function transactionTable(rows, actions = true) {
  if (!rows.length) return emptyState(actions && transactions.length > 0);
  return `<div class="table-responsive"><table class="table table-vcenter"><thead><tr><th>Transaksi</th><th>Kategori</th><th>Tanggal</th><th class="text-end">Nominal</th>${actions ? '<th><span class="visually-hidden">Tindakan</span></th>' : ""}</tr></thead><tbody>${rows.map((t) => `<tr data-category="${esc(t.category)}" data-type="${esc(t.type)}"><td><div class="transaction-name"><span class="tx-title">${esc(t.description)}</span><small class="tx-payment">${esc(t.walletName||t.paymentMethod)}${actions ? "" : " · " + dateName(t.date)}</small><span class="mobile-tx-category category-tag">${esc({ food: "Makanan", transport: "Transportasi", shopping: "Belanja", bills: "Tagihan", entertainment: "Hiburan", health: "Kesehatan", education: "Pendidikan", salary: "Gaji" }[t.category] || getCategoryById(t.category).name)}</span><span class="mobile-tx-payment">${esc(t.walletName||t.paymentMethod)}</span></div></td><td><span class="category-tag">${esc(getCategoryById(t.category).name)}</span></td><td class="text-nowrap">${dateName(t.date)}</td><td class="amount text-end ${t.type === "income" ? "amount-income" : "amount-expense"}">${t.type === "income" ? "+" : "−"} ${rp(t.amount)}</td>${actions ? (t.source==='nfc'?'<td><span class="text-secondary">NFC</span></td>':`<td><button class="tx-options" data-options="${esc(t.id)}" aria-haspopup="dialog" aria-label="Pilihan transaksi ${esc(t.description)}"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg></button></td>`) : ""}</tr>`).join("")}</tbody></table></div>`;
}
// Filter kategori berlaku pada tampilan, jumlah transaksi, dan ekspor sekaligus.
const filterLabel = document.createElement("label");
filterLabel.className = "category-filter-field";
filterLabel.innerHTML =
  '<span class="visually-hidden">Kategori transaksi</span><select id="category-filter" class="form-select"><option value="">Semua kategori</option>' +
  CATEGORIES.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join(
    "",
  ) +
  "</select>";
$("type-filter").closest("label").after(filterLabel);
function filteredTransactions() {
  const term = $("search").value.toLowerCase().trim(),
    type = $("type-filter").value,
    category = $("category-filter").value;
  return transactions.filter(
    (t) =>
      (!term || t.description.toLowerCase().includes(term)) &&
      (!type || t.type === type) &&
      (!category || t.category === category),
  );
}
function renderTransactions() {
  const rows = filteredTransactions();
  $("transaction-table").innerHTML = transactionTable(rows);
  const income = rows
      .filter((t) => t.type === "income" && t.source!=="nfc")
      .reduce((s, t) => s + t.amount, 0),
    expense = rows
      .filter((t) => t.type === "expense" && t.source!=="nfc")
      .reduce((s, t) => s + t.amount, 0);
  $("transaction-count").textContent =
    `${rows.length} dari ${transactions.length} transaksi · Masuk ${rp(income)} · Keluar ${rp(expense)}`;
  $("export-transactions").disabled = !rows.length;
}
for (const id of ["search", "type-filter", "category-filter"])
  $(id).addEventListener(id === "search" ? "input" : "change", () => {
    if (loaded) renderTransactions();
  });
function renderReports() {
  const totals = report.months.reduce(
    (acc, m) => ({
      income: acc.income + m.income,
      expense: acc.expense + m.expense,
    }),
    { income: 0, expense: 0 },
  );
  $("year-income").textContent = rp(totals.income);
  $("year-expense").textContent = rp(totals.expense);
  $("year-net").textContent = rp(totals.income - totals.expense);
  $("report-body").innerHTML = report.months
    .filter((m) => m.status !== "upcoming" || m.count > 0)
    .slice()
    .reverse()
    .map(
      (m) =>
        `<tr><td><strong>${esc(shortMonth(m.period))}</strong><small class="d-block text-secondary">${m.count} transaksi</small></td><td>${m.status === "ongoing" ? '<span class="status-tag">Berjalan</span>' : `<span class="status-muted">${m.status === "completed" ? "Selesai" : "Mendatang"}</span>`}</td><td class="text-end text-nowrap">${rp(m.openingBalance)}</td><td class="text-end text-nowrap amount-income">${rp(m.income)}</td><td class="text-end text-nowrap amount-expense">${rp(m.expense)}</td><td class="text-end text-nowrap"><strong>${rp(m.closingBalance)}</strong></td><td><button class="link-button" data-period="${m.period}" aria-label="Lihat transaksi ${esc(periodName(m.period))}">Detail</button></td></tr>`,
    )
    .join("");
}
async function csv(filename, rows) {
  const cell = (value) => {
    let text = String(value ?? "");
    if (/^[\s]*[=+@\-]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  };
  try {
    await exportFile(
      filename,
      "\ufeff" + rows.map((row) => row.map(cell).join(",")).join("\r\n"),
    );
  } catch (error) {
    notify("Ekspor gagal. Coba lagi.", true);
  }
}
$("export-transactions").addEventListener("click", () => {
  if (!loaded) return;
  const rows = filteredTransactions();
  if (!rows.length) return;
  csv(`tirfinance-transaksi-${$("period").value}.csv`, [
    ["Tanggal", "Keterangan", "Jenis", "Kategori", "Nominal", "Metode"],
    ...rows.map((t) => [
      t.date,
      t.description,
      t.type === "income" ? "Pemasukan" : "Pengeluaran",
      getCategoryById(t.category).name,
      t.amount,
      t.paymentMethod,
    ]),
  ]);
});
$("export-report").addEventListener("click", () => {
  if (!loaded || !report) return;
  csv(`tirfinance-rekap-${report.year}.csv`, [
    [
      "Bulan",
      "Saldo awal",
      "Pemasukan",
      "Pengeluaran",
      "Surplus/defisit",
      "Saldo akhir",
      "Jumlah transaksi",
      "Status",
    ],
    ...report.months.map((m) => [
      m.period,
      m.openingBalance,
      m.income,
      m.expense,
      m.net,
      m.closingBalance,
      m.count,
      m.status,
    ]),
  ]);
});
function categoryOptions(selected) {
  const cats =
    $("tx-type").value === "income"
      ? getIncomeCategories()
      : getExpenseCategories();
  $("tx-category").innerHTML = cats
    .map((c) => `<option value="${c.id}">${esc(c.name)}</option>`)
    .join("");
  if (cats.some((c) => c.id === selected)) $("tx-category").value = selected;
}
$("tx-type").addEventListener("change", () => categoryOptions());
$("tx-description").addEventListener("change", () => {
  if (!$("transaction-id").value && $("tx-type").value === "expense") {
    const suggested = suggestCategory($("tx-description").value);
    if ([...$("tx-category").options].some((o) => o.value === suggested))
      $("tx-category").value = suggested;
  }
});
async function openTransaction(transaction) {
  $("transaction-form").reset();
  $("transaction-id").value = transaction?.id || "";
  $("transaction-title").textContent = transaction
    ? "Edit transaksi"
    : "Tambah transaksi";
  $("transaction-error").textContent = "";
  $("tx-type").value = transaction?.type || "expense";
  categoryOptions(transaction?.category);
  const now = today();
  $("tx-date").value =
    transaction?.date ||
    ($("period").value === now.slice(0, 7) ? now : $("period").value + "-01");
  $("tx-amount").value = transaction?.amount || "";
  $("tx-description").value = transaction?.description || "";
  $("tx-payment").value = transaction?.paymentMethod || "Cash";
  if(window.TirFinanceWallets)await window.TirFinanceWallets.fillSelect(transaction);
  $("transaction-dialog").showModal();
}
window.addEventListener("tirfinance:edit-transaction",event=>openTransaction(event.detail).catch(error=>notify(error.message,true)));
$("add-transaction").addEventListener("click", () => openTransaction());
for (const id of ["close-transaction", "cancel-transaction"])
  $(id).addEventListener("click", () => $("transaction-dialog").close());
$("transaction-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  const id = $("transaction-id").value;
  const data = {
    type: $("tx-type").value,
    date: $("tx-date").value,
    amount: Number($("tx-amount").value),
    description: $("tx-description").value,
    category: $("tx-category").value,
    paymentMethod: $("tx-payment").value,
    ...(document.getElementById("tx-wallet")?{walletId:document.getElementById("tx-wallet").value}:{}),
  };
  $("transaction-error").textContent = "";
  try {
    await send(
      "/transactions" + (id ? "/" + id : ""),
      data,
      id ? "PUT" : "POST",
    );
    $("transaction-dialog").close();
    $("period").value = data.date.slice(0, 7);
    notify(
      id
        ? "Transaksi diperbarui. Rekap ikut dihitung ulang."
        : "Transaksi tersimpan.",
    );
    await refresh();
  } catch (error) {
    $("transaction-error").textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
const actionSheet = document.createElement("dialog");
actionSheet.id = "transaction-actions";
actionSheet.className = "transaction-actions";
actionSheet.innerHTML =
  '<h2 id="action-title">Transaksi</h2><p id="action-detail"></p><button id="action-edit" class="btn btn-primary">Edit transaksi</button><button id="action-delete" class="btn btn-outline-danger">Hapus transaksi</button><button id="action-cancel" class="btn btn-outline-secondary">Batal</button>';
document.body.append(actionSheet);
document
  .getElementById("action-cancel")
  .addEventListener("click", () => actionSheet.close());
document.addEventListener("click", async (event) => {
  const options = event.target.closest("[data-options]");
  if (options) {
    const t = transactions.find((t) => t.id === options.dataset.options);
    if (t) {
      document.getElementById("action-title").textContent = t.description;
      document.getElementById("action-detail").textContent =
        getCategoryById(t.category).name +
        " · " +
        dateName(t.date) +
        " · " +
        rp(t.amount);
      document.getElementById("action-edit").dataset.edit = t.id;
      document
        .getElementById("action-edit")
        .setAttribute("aria-label", "Edit " + t.description);
      document.getElementById("action-delete").dataset.delete = t.id;
      document
        .getElementById("action-delete")
        .setAttribute("aria-label", "Hapus " + t.description);
      actionSheet.showModal();
    }
    return;
  }
  if (event.target.closest("[data-edit],[data-delete]") && actionSheet.open)
    actionSheet.close();

  const edit = event.target.closest("[data-edit]"),
    del = event.target.closest("[data-delete]"),
    period = event.target.closest("[data-period]");
  if (event.target.closest("[data-new-transaction]")) openTransaction();
  if (event.target.closest("[data-reset-filter]")) {
    $("search").value = "";
    $("type-filter").value = "";
    $("category-filter").value = "";
    renderTransactions();
  }
  if (edit) {
    const tx = transactions.find((t) => t.id === edit.dataset.edit);
    if (tx) openTransaction(tx);
  }
  if (del) {
    const tx = transactions.find((t) => t.id === del.dataset.delete);
    if (
      !tx ||
      !confirm(
        `Hapus transaksi “${tx.description}” sebesar ${rp(tx.amount)}? Rekap akan dihitung ulang.`,
      )
    )
      return;
    del.disabled = true;
    try {
      await api("/transactions/" + tx.id, { method: "DELETE" });
      notify("Transaksi dihapus.");
      await refresh();
    } catch (error) {
      notify(error.message, true);
    } finally {
      del.disabled = false;
    }
  }
  if (period) {
    $("period").value = period.dataset.period;
    $("search").value = "";
    $("type-filter").value = "";
    $("category-filter").value = "";
    location.hash = "transactions";
  }
});
$("edit-budget").addEventListener("click", () => {
  location.hash = "settings";
});
$("budget-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    await send("/settings/budget", {
      period: $("period").value,
      limit: Number($("budget-input").value),
    });
    notify("Anggaran " + periodName($("period").value) + " tersimpan.");
  } catch (error) {
    notify(error.message, true);
  } finally {
    button.disabled = false;
  }
});
// Ikuti pergantian bulan hanya jika pengguna sedang melihat bulan berjalan.
function rollover() {
  const now = today().slice(0, 7);
  if (now === lastCurrent) return;
  const follow = $("period").value === lastCurrent;
  if ($("report-year").value === lastCurrent.slice(0, 4))
    $("report-year").value = now.slice(0, 4);
  lastCurrent = now;
  if (follow) $("period").value = now;
  if (user) refresh();
}
setInterval(rollover, 60000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") rollover();
});
api("/auth/me")
  .then(showApplication)
  .catch((error) => {
    if (window.TirFinanceNative?.local) {
      $("auth-screen").hidden = true;
      $("boot").hidden = false;
      $("boot").textContent = error.message;
      return;
    }
    showAuth();
    if (!/Silakan masuk|Sesi berakhir/.test(error.message))
      $("auth-error").textContent = error.message;
  });
