const crypto = require("node:crypto");
const { promisify } = require("node:util");
const { User, Session, Attempt } = require("./models.cjs");
const scrypt = promisify(crypto.scrypt);
const COOKIE = "tirfinance_session";
const digest = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");
async function hashPassword(
  password,
  salt = crypto.randomBytes(16).toString("hex"),
) {
  const key = await scrypt(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
  return `${salt}:${key.toString("hex")}`;
}
async function verifyPassword(password, stored) {
  const computed = await hashPassword(password, stored.split(":")[0]);
  const a = Buffer.from(computed),
    b = Buffer.from(stored);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function sessionToken(req) {
  const bearer = (req.get("Authorization") || "").match(
    /^Bearer ([a-f0-9]{64})$/,
  );
  if (bearer) return bearer[1];
  return (
    (req.headers.cookie || "")
      .split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith(COOKIE + "="))
      ?.slice(COOKIE.length + 1) || ""
  );
}
function cookieOptions() {
  return {
    httpOnly: true,
    secure: !!process.env.VERCEL || process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
  };
}
function publicUser(user) {
  return { id: String(user._id), name: user.name, email: user.email };
}
async function createSession(res, userId, native = false) {
  const token = crypto.randomBytes(32).toString("hex"),
    maxAge = 7 * 24 * 60 * 60 * 1000;
  await Session.create({
    tokenHash: digest(token),
    userId,
    expiresAt: new Date(Date.now() + maxAge),
  });
  if (!native) res.cookie(COOKIE, token, { ...cookieOptions(), maxAge });
  return token;
}
async function requireAuth(req, res, next) {
  try {
    const token = sessionToken(req);
    if (!/^[a-f0-9]{64}$/.test(token))
      return res.status(401).json({ error: "Silakan masuk ke akunmu." });
    const session = await Session.findOne({
      tokenHash: digest(token),
      expiresAt: { $gt: new Date() },
    });
    if (!session)
      return res
        .status(401)
        .json({ error: "Sesi berakhir. Silakan masuk kembali." });
    const user = await User.findById(session.userId);
    if (!user) return res.status(401).json({ error: "Akun tidak ditemukan." });
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}
async function throttle(req, res, next) {
  try {
    const ip = process.env.VERCEL
      ? (req.headers["x-forwarded-for"] || req.ip).split(",")[0]
      : req.ip;
    const window = Math.floor(Date.now() / (15 * 60 * 1000));
    const key = digest(`${ip}:${req.path}:${window}`);
    const attempt = await Attempt.findOneAndUpdate(
      { key },
      {
        $inc: { count: 1 },
        $setOnInsert: { expiresAt: new Date(Date.now() + 16 * 60 * 1000) },
      },
      { upsert: true, returnDocument: "after" },
    );
    if (attempt.count > 20)
      return res
        .status(429)
        .json({ error: "Terlalu banyak percobaan. Coba lagi dalam 15 menit." });
    next();
  } catch (error) {
    next(error);
  }
}
function registerAuth(app) {
  app.post("/api/auth/register", throttle, async (req, res, next) => {
    try {
      const email = String(req.body.email || "")
        .trim()
        .toLowerCase();
      const { name, password } = req.body;
      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.length > 254 ||
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 60 ||
        typeof password !== "string" ||
        password.length < 10 ||
        password.length > 128
      )
        return res.status(400).json({
          error: "Isi nama, email valid, dan kata sandi 10–128 karakter.",
        });
      await User.init();
      const user = await User.create({
        email,
        name: name.trim(),
        passwordHash: await hashPassword(password),
      });
      const native = req.get("X-TirFinance-Client") === "android";
      const token = await createSession(res, user._id, native);
      res
        .status(201)
        .json({
          ...publicUser(user),
          ...(native ? { sessionToken: token } : {}),
        });
    } catch (error) {
      if (error.code === 11000)
        return res
          .status(409)
          .json({ error: "Email sudah terdaftar. Silakan masuk." });
      next(error);
    }
  });
  app.post("/api/auth/login", throttle, async (req, res, next) => {
    try {
      const { password } = req.body;
      if (typeof password !== "string" || password.length > 128)
        return res
          .status(401)
          .json({ error: "Email atau kata sandi tidak sesuai." });
      const user = await User.findOne({
        email: String(req.body.email || "")
          .trim()
          .toLowerCase(),
      });
      // Jalur hash tetap dijalankan ketika email tidak ditemukan.
      const valid = await verifyPassword(
        password,
        user?.passwordHash || "0".repeat(32) + ":" + "0".repeat(128),
      );
      if (!user || !valid)
        return res
          .status(401)
          .json({ error: "Email atau kata sandi tidak sesuai." });
      const native = req.get("X-TirFinance-Client") === "android";
      const token = await createSession(res, user._id, native);
      res.json({
        ...publicUser(user),
        ...(native ? { sessionToken: token } : {}),
      });
    } catch (error) {
      next(error);
    }
  });
  app.get("/api/auth/me", requireAuth, (req, res) =>
    res.json(publicUser(req.user)),
  );
  app.post("/api/auth/logout", async (req, res, next) => {
    try {
      await Session.deleteOne({ tokenHash: digest(sessionToken(req)) });
      res.clearCookie(COOKIE, cookieOptions());
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });
}
module.exports = { registerAuth, requireAuth, hashPassword, verifyPassword };
