const express = require("express");
const path = require("node:path");
const mongoose = require("mongoose");
const { Transaction, Setting } = require("./models.cjs");
const { registerAuth, requireAuth } = require("./auth.cjs");
const R = require("./reports.cjs");
const { telegramWebhook } = require("./telegram.cjs");
const app = express();
app.disable("x-powered-by");
const proxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
if (Number.isInteger(proxyHops) && proxyHops > 0 && proxyHops <= 5)
  app.set("trust proxy", proxyHops);
app.use((req, res, next) => {
  res.set("X-Content-Type-Options", "nosniff");
  res.set("X-Frame-Options", "DENY");
  res.set("Referrer-Policy", "same-origin");
  if (req.path.startsWith("/api")) res.set("Cache-Control", "no-store");
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.headers.origin) {
    const expected =
      process.env.PUBLIC_APP_URL || `${req.protocol}://${req.get("host")}`;
    try {
      if (new URL(req.headers.origin).origin !== new URL(expected).origin)
        return res
          .status(403)
          .json({ error: "Permintaan dari situs lain ditolak." });
    } catch {
      return res.status(403).json({ error: "Origin tidak valid." });
    }
  }
  next();
});
app.use(express.json({ limit: "20kb" }));
app.use("/api", (req, res, next) => {
  if (
    ["POST", "PUT", "PATCH"].includes(req.method) &&
    (!req.is("application/json") || !req.body || Array.isArray(req.body))
  )
    return res
      .status(400)
      .json({ error: "Isi permintaan harus berupa objek JSON." });
  next();
});
app.use(express.static(path.join(__dirname, "../public")));
app.get("/api/health", (req, res) =>
  res.json({ service: "tirfinance", version: "3.0.0" }),
);
let connection;
async function connectToDatabase() {
  if (mongoose.connection.readyState === 1) return;
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI belum diatur.");
  if (!connection)
    connection = mongoose
      .connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 })
      .catch((error) => {
        connection = null;
        throw error;
      });
  await connection;
}
app.use("/api", async (req, res, next) => {
  try {
    await connectToDatabase();
    next();
  } catch {
    res.status(503).json({
      error: "Database belum tersedia. Coba lagi atau hubungi pengelola.",
    });
  }
});
registerAuth(app);
app.post("/api/telegram-webhook", telegramWebhook);
app.use("/api", requireAuth);
const route = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
const scope = (req) => ({ userId: req.user._id });
function periodOf(req) {
  const period = req.query.period || R.currentPeriod();
  if (!R.validPeriod(period)) {
    const error = new Error("Periode harus berupa YYYY-MM.");
    error.status = 400;
    throw error;
  }
  return period;
}
async function transactionsFor(req) {
  return Transaction.find(scope(req)).sort({ date: -1, createdAt: -1 }).lean();
}
function budgetFor(setting, period) {
  return setting?.budgets?.get(period) ?? setting?.budgetLimit ?? 0;
}
app.get(
  "/api/dashboard",
  route(async (req, res) => {
    const period = periodOf(req),
      tx = await transactionsFor(req),
      setting = await Setting.findOne(scope(req));
    res.json({
      period,
      summary: R.summarize(tx, period),
      previous: R.summarize(tx, R.shiftPeriod(period, -1)),
      trend: Array.from({ length: 6 }, (_, i) =>
        R.summarize(tx, R.shiftPeriod(period, i - 5)),
      ),
      budget: budgetFor(setting, period),
      monthlyInsight: R.compareExpenses(
        tx,
        period < R.currentPeriod()
          ? period
          : R.shiftPeriod(R.currentPeriod(), -1),
      ),
    });
  }),
);
app.get(
  "/api/reports/monthly",
  route(async (req, res) => {
    const year = Number(req.query.year || R.currentPeriod().slice(0, 4));
    if (!Number.isInteger(year) || year < 1900 || year > 2200)
      return res.status(400).json({ error: "Tahun tidak valid." });
    const tx = await transactionsFor(req),
      setting = await Setting.findOne(scope(req));
    res.json({
      year,
      timezone: "Asia/Jakarta",
      months: R.monthlyReport(tx, year).map((m) => ({
        ...m,
        budget: budgetFor(setting, m.period),
      })),
    });
  }),
);
app.get(
  "/api/transactions",
  route(async (req, res) => {
    const period = periodOf(req),
      { type, category, search = "" } = req.query;
    const tx = (await transactionsFor(req)).filter(
      (t) =>
        R.dateKey(t.date).startsWith(period) &&
        (!type || t.type === type) &&
        (!category || t.category === category) &&
        t.description.toLowerCase().includes(String(search).toLowerCase()),
    );
    res.json(
      tx.map((t) => ({
        id: String(t._id),
        date: R.dateKey(t.date),
        type: t.type,
        category: t.category,
        amount: t.amount,
        description: t.description,
        paymentMethod: t.paymentMethod,
      })),
    );
  }),
);
app.post(
  "/api/transactions",
  route(async (req, res) => {
    const data = R.validateTransaction(req.body),
      tx = await Transaction.create({ ...data, ...scope(req) });
    res.status(201).json(tx.toJSON());
  }),
);
app.put(
  "/api/transactions/:id",
  route(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ error: "ID transaksi tidak valid." });
    const data = R.validateTransaction(req.body);
    const tx = await Transaction.findOneAndUpdate(
      { _id: req.params.id, ...scope(req) },
      { $set: data },
      { returnDocument: "after", runValidators: true },
    );
    if (!tx)
      return res.status(404).json({ error: "Transaksi tidak ditemukan." });
    res.json(tx.toJSON());
  }),
);
app.delete(
  "/api/transactions/:id",
  route(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ error: "ID transaksi tidak valid." });
    const result = await Transaction.deleteOne({
      _id: req.params.id,
      ...scope(req),
    });
    if (!result.deletedCount)
      return res.status(404).json({ error: "Transaksi tidak ditemukan." });
    res.json({ success: true });
  }),
);
app.get(
  "/api/settings",
  route(async (req, res) => {
    const period = periodOf(req),
      setting = await Setting.findOne(scope(req));
    res.json({
      budgetLimit: budgetFor(setting, period),
      period,
      telegramConfigured:
        !!process.env.TELEGRAM_BOT_TOKEN &&
        process.env.TELEGRAM_OWNER_EMAIL === req.user.email,
    });
  }),
);
app.post(
  "/api/settings/budget",
  route(async (req, res) => {
    const { period, limit } = req.body;
    if (
      !R.validPeriod(period) ||
      !Number.isSafeInteger(limit) ||
      limit < 0 ||
      limit > 1e12
    )
      return res
        .status(400)
        .json({ error: "Periode atau nominal anggaran tidak valid." });
    await Setting.findOneAndUpdate(
      scope(req),
      { $set: { [`budgets.${period}`]: limit } },
      { upsert: true, returnDocument: "after", runValidators: true },
    );
    res.json({ period, budgetLimit: limit });
  }),
);
app.get(
  "/api/summary",
  route(async (req, res) => {
    const period =
      req.query.month && req.query.year
        ? `${req.query.year}-${String(req.query.month).padStart(2, "0")}`
        : periodOf(req);
    if (!R.validPeriod(period))
      return res.status(400).json({ error: "Periode tidak valid." });
    const s = R.summarize(await transactionsFor(req), period);
    res.json({
      totalIncome: s.income,
      totalExpense: s.expense,
      balance: s.closingBalance,
      countIncome: s.countIncome,
      countExpense: s.countExpense,
    });
  }),
);
app.use("/api", (req, res) =>
  res.status(404).json({ error: "Endpoint tidak ditemukan." }),
);
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const invalid =
    error.status === 400 ||
    error.type === "entity.parse.failed" ||
    error.name === "ValidationError" ||
    /^Jenis |^Nominal |^Tanggal |^Isi keterangan|^Kategori |^Metode /.test(
      error.message,
    );
  res.status(invalid ? 400 : error.status || 500).json({
    error: invalid
      ? error.message
      : "Permintaan gagal diproses. Silakan coba lagi.",
  });
});
module.exports = app;
