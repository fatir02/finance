const { test } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { User, Session, Transaction, Setting } = require("../lib/models.cjs");
const { migrateLegacy } = require("../scripts/migrate-legacy.cjs");
const app = require("../server.js");
test("akun, pemisahan data, rekap, migrasi history, dan sesi", async (t) => {
  const mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  t.after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all([User.init(), Session.init(), Setting.init()]);
  const a = request.agent(app),
    b = request.agent(app);
  await request(app).get("/api/dashboard").expect(401);
  await request(app).get("/api/health").expect(200);
  await request(app)
    .post("/api/auth/register")
    .set("Origin", "https://evil.invalid")
    .send({})
    .expect(403);
  await a
    .post("/api/auth/register")
    .send({
      name: "Pemilik",
      email: "owner@example.test",
      password: "testing-password-123",
    })
    .expect(201);
  await b
    .post("/api/auth/register")
    .send({
      name: "Pengguna lain",
      email: "other@example.test",
      password: "testing-password-456",
    })
    .expect(201);
  await request(app)
    .post("/api/auth/login")
    .send({ email: "owner@example.test", password: "wrong-pass" })
    .expect(401);
  const base = {
    date: "2026-12-01",
    type: "income",
    category: "salary",
    amount: 5000000,
    description: "Gaji",
    paymentMethod: "Transfer Bank",
  };
  const created = await a
    .post("/api/transactions")
    .send({
      ...base,
      userId: (await User.findOne({ email: "other@example.test" }))._id,
    })
    .expect(201);
  const id = created.body.id;
  assert.equal(created.body.userId, undefined);
  await a
    .post("/api/transactions")
    .send({
      ...base,
      date: "2026-12-14",
      type: "expense",
      category: "food",
      description: "Makan",
      amount: 25000,
    })
    .expect(201);
  await a
    .post("/api/transactions")
    .send({
      ...base,
      date: "2026-12-15",
      type: "expense",
      category: "transport",
      description: "Bensin",
      amount: 50000,
    })
    .expect(201);
  assert.equal(
    (await b.get("/api/transactions?period=2026-12").expect(200)).body.length,
    0,
  );
  await b
    .put("/api/transactions/" + id)
    .send({ ...base, amount: 1 })
    .expect(404);
  await b.delete("/api/transactions/" + id).expect(404);
  assert.equal(
    (await b.get("/api/dashboard?period=2026-12")).body.summary.income,
    0,
  );
  assert.equal(
    (await a.get("/api/transactions?period=2026-12&category=food")).body.length,
    1,
  );
  assert.equal(
    (
      await a.get(
        "/api/transactions?period=2026-12&type=expense&category=transport&search=bensin",
      )
    ).body.length,
    1,
  );
  await a
    .post("/api/settings/budget")
    .send({ period: "2026-12", limit: 2000000 })
    .expect(200);
  assert.equal(
    (await a.get("/api/settings?period=2026-12")).body.budgetLimit,
    2000000,
  );
  assert.equal(
    (await a.get("/api/settings?period=2027-01")).body.budgetLimit,
    0,
  );
  assert.equal(
    (await b.get("/api/settings?period=2026-12")).body.budgetLimit,
    0,
  );
  await a
    .post("/api/transactions")
    .send({ ...base, amount: -5 })
    .expect(400);
  await a.get("/api/dashboard?period=2026-99").expect(400);
  await a.get("/api/reports/monthly?year=not-a-year").expect(400);
  await a.get("/api/reset-data").expect(404);
  const legacy = await Transaction.create({
    ...base,
    date: "2026-11-30T17:15:00Z",
    description: "History asli",
    amount: 100000,
  });
  assert.equal(
    (await a.get("/api/transactions?period=2026-12")).body.length,
    3,
  );
  await Setting.create({ budgetLimit: 1000000 });
  const dry = await migrateLegacy("owner@example.test");
  assert.equal(dry.transactionsFound, 1);
  assert.equal(dry.transactionsAssigned, 0);
  assert.equal((await Transaction.findById(legacy._id)).userId, undefined);
  const migration = await migrateLegacy("owner@example.test", true);
  assert.equal(migration.transactionsAssigned, 1);
  const after = await Transaction.findById(legacy._id);
  assert.equal(after.date, legacy.date);
  assert.equal(after.amount, legacy.amount);
  assert.equal(after.description, "History asli");
  assert.equal(after.category, "salary");
  assert.equal(
    (await migrateLegacy("owner@example.test", true)).transactionsAssigned,
    0,
  );
  assert.equal(
    (await b.get("/api/transactions?period=2026-12")).body.length,
    0,
  );
  let report = (await a.get("/api/reports/monthly?year=2026").expect(200)).body;
  assert.equal(report.months[11].income, 5100000);
  assert.equal(report.months[11].expense, 75000);
  assert.equal(report.months[11].closingBalance, 5025000);
  await a
    .put("/api/transactions/" + id)
    .send({ ...base, amount: 6000000 })
    .expect(200);
  assert.equal(
    (await a.get("/api/dashboard?period=2027-01")).body.summary.openingBalance,
    6025000,
  );
  await a.delete("/api/transactions/" + id).expect(200);
  assert.equal(
    (await a.get("/api/dashboard?period=2027-01")).body.summary.openingBalance,
    25000,
  );
  await a.post("/api/auth/logout").send({}).expect(200);
  await a.get("/api/dashboard").expect(401);
  const nativeLogin = await request(app)
    .post("/api/auth/login")
    .set("X-TirFinance-Client", "android")
    .send({ email: "owner@example.test", password: "testing-password-123" })
    .expect(200);
  assert.match(nativeLogin.body.sessionToken, /^[a-f0-9]{64}$/);
  assert.equal(nativeLogin.headers["set-cookie"], undefined);
  await request(app)
    .get("/api/dashboard?period=2026-12")
    .set("Authorization", "Bearer " + nativeLogin.body.sessionToken)
    .expect(200);
  await request(app)
    .post("/api/auth/logout")
    .set("Authorization", "Bearer " + nativeLogin.body.sessionToken)
    .send({})
    .expect(200);
  await request(app)
    .get("/api/dashboard")
    .set("Authorization", "Bearer " + nativeLogin.body.sessionToken)
    .expect(401);
  const owner = await User.findOne({ email: "owner@example.test" });
  assert.ok(!owner.passwordHash.includes("testing-password"));
  const login = await a
    .post("/api/auth/login")
    .send({ email: owner.email, password: "testing-password-123" })
    .expect(200);
  assert.match(login.headers["set-cookie"][0], /HttpOnly/);
  assert.match(login.headers["set-cookie"][0], /SameSite=Strict/);
  await Session.updateMany(
    { userId: owner._id },
    { $set: { expiresAt: new Date(0) } },
  );
  await a.get("/api/dashboard").expect(401);
  await request(app).post("/api/auth/login").send("not-json").expect(400);
  await request(app).post("/api/telegram-webhook").send({}).expect(503);
  Object.assign(process.env, {
    TELEGRAM_WEBHOOK_SECRET: "test-webhook-secret-12345678901234",
    TELEGRAM_BOT_TOKEN: "test-only-token",
    TELEGRAM_CHAT_ID: "12345",
    TELEGRAM_OWNER_EMAIL: "owner@example.test",
  });
  await request(app).post("/api/telegram-webhook").send({}).expect(403);
  const nativeFetch = global.fetch;
  global.fetch = async () => ({ ok: true });
  try {
    const payload = {
      update_id: 42,
      message: { chat: { id: 12345 }, text: "keluar Makan bot 10000" },
    };
    for (let i = 0; i < 2; i++)
      await request(app)
        .post("/api/telegram-webhook")
        .set(
          "X-Telegram-Bot-Api-Secret-Token",
          process.env.TELEGRAM_WEBHOOK_SECRET,
        )
        .send(payload)
        .expect(200);
    assert.equal(
      await Transaction.countDocuments({
        description: "Makan bot",
        userId: owner._id,
      }),
      1,
    );
    await request(app)
      .post("/api/telegram-webhook")
      .set(
        "X-Telegram-Bot-Api-Secret-Token",
        process.env.TELEGRAM_WEBHOOK_SECRET,
      )
      .send({
        ...payload,
        update_id: 43,
        message: { chat: { id: 99999 }, text: "keluar Makan asing 10000" },
      })
      .expect(200);
    assert.equal(
      await Transaction.countDocuments({ description: "Makan asing" }),
      0,
    );
  } finally {
    global.fetch = nativeFetch;
  }
  let throttled;
  for (let i = 0; i < 22; i++)
    throttled = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@example.test", password: "invalid-password" });
  assert.equal(throttled.status, 429);
});
