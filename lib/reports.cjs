const ZONE = "Asia/Jakarta";
function dateKey(value) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value))
    return value;
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}
function currentPeriod(now = new Date()) {
  return dateKey(now).slice(0, 7);
}
function validPeriod(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(value) &&
    +value.slice(0, 4) >= 1900 &&
    +value.slice(0, 4) <= 2200
  );
}
function shiftPeriod(period, offset) {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + offset, 1)).toISOString().slice(0, 7);
}
function summarize(transactions, period, balances = []) {
  let income = 0,
    expense = 0,
    openingBalance = 0,
    countIncome = 0,
    countExpense = 0;
  const categories = {};
  let nfcAdjustments=0;
  for (const t of transactions) {
    const key = dateKey(t.date).slice(0, 7),
      amount = Number(t.amount);
    if (
      !key ||
      !Number.isFinite(amount) ||
      amount < 0 ||
      !["income", "expense"].includes(t.type)
    )
      continue;
    if (key < period) openingBalance += t.type === "income" ? amount : -amount;
    if (key !== period) continue;
    if(t.source==="nfc"){nfcAdjustments+=t.type==="income"?amount:-amount;continue;}
    if (t.type === "income") {
      income += amount;
      countIncome++;
    } else {
      expense += amount;
      countExpense++;
      categories[t.category || "other"] =
        (categories[t.category || "other"] || 0) + amount;
    }
  }
  let balanceAdjustments=nfcAdjustments;
  for(const entry of balances){const key=dateKey(entry.date).slice(0,7);if(!key||!Number.isSafeInteger(entry.amount))continue;if(key<period)openingBalance+=entry.amount;else if(key===period)balanceAdjustments+=entry.amount;}
  const net = income - expense;
  return {
    period,
    income,
    expense,
    net,
    openingBalance,
    balanceAdjustments,
    closingBalance: openingBalance + net + balanceAdjustments,
    countIncome,
    countExpense,
    count: countIncome + countExpense,
    savingsRate: income > 0 ? (net / income) * 100 : null,
    categories: Object.entries(categories)
      .map(([category, total]) => ({
        category,
        total,
        percentage: expense ? (total / expense) * 100 : 0,
      }))
      .sort((a, b) => b.total - a.total),
  };
}
function compareExpenses(transactions, period) {
  const previousPeriod = shiftPeriod(period, -1),
    current = summarize(transactions, period),
    previous = summarize(transactions, previousPeriod);
  const difference = current.expense - previous.expense;
  const categoryKeys = new Set(
    [...current.categories, ...previous.categories].map((c) => c.category),
  );
  const changes = [...categoryKeys].map((category) => ({
    category,
    difference:
      (current.categories.find((c) => c.category === category)?.total || 0) -
      (previous.categories.find((c) => c.category === category)?.total || 0),
  }));
  const biggestChange =
    changes
      .filter((c) => (difference > 0 ? c.difference > 0 : c.difference < 0))
      .sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference))[0] ||
    null;
  return {
    period,
    previousPeriod,
    available: current.count > 0 && previous.count > 0,
    currentExpense: current.expense,
    previousExpense: previous.expense,
    difference,
    percentage:
      previous.expense > 0
        ? (Math.abs(difference) / previous.expense) * 100
        : null,
    direction: difference > 0 ? "more" : difference < 0 ? "less" : "same",
    biggestChange,
  };
}
function monthlyReport(transactions, year, now = new Date(), balances = []) {
  const current = currentPeriod(now);
  return Array.from({ length: 12 }, (_, i) => {
    const period = `${year}-${String(i + 1).padStart(2, "0")}`;
    return {
      ...summarize(transactions, period, balances),
      status:
        period < current
          ? "completed"
          : period === current
            ? "ongoing"
            : "upcoming",
    };
  });
}
function validateTransaction(input) {
  const { date, type, category, description, paymentMethod = "Cash" } = input;
  const amount = Number(input.amount);
  if (!["income", "expense"].includes(type))
    throw new Error("Jenis transaksi tidak valid.");
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1e12)
    throw new Error(
      "Nominal harus bilangan rupiah positif, maksimal 1 triliun.",
    );
  if (
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date ||
    +date.slice(0, 4) < 1900 ||
    +date.slice(0, 4) > 2200
  )
    throw new Error("Tanggal transaksi tidak valid.");
  if (
    typeof description !== "string" ||
    !description.trim() ||
    description.trim().length > 200
  )
    throw new Error("Isi keterangan maksimal 200 karakter.");
  if (
    ![
      "food",
      "transport",
      "shopping",
      "bills",
      "entertainment",
      "health",
      "education",
      "salary",
      "freelance",
      "investment",
      "gift",
      "other",
    ].includes(category)
  )
    throw new Error("Kategori tidak valid.");
  if (
    !["Cash", "Transfer Bank", "E-Wallet", "Kartu Kredit"].includes(
      paymentMethod,
    )
  )
    throw new Error("Metode pembayaran tidak valid.");
  return {
    date,
    type,
    category,
    amount,
    description: description.trim(),
    paymentMethod,
  };
}
module.exports = {
  dateKey,
  currentPeriod,
  validPeriod,
  shiftPeriod,
  summarize,
  monthlyReport,
  validateTransaction,
  compareExpenses,
};
