const { test } = require("node:test");
const assert = require("node:assert/strict");
const R = require("../lib/reports.cjs");
test("insight hemat/boros menggunakan dua bulan selesai dan tidak membagi nol", () => {
  const txs = [
    { date: "2026-10-01", type: "expense", amount: 100000, category: "food" },
    { date: "2026-11-01", type: "expense", amount: 80000, category: "food" },
  ];
  let c = R.compareExpenses(txs, "2026-11");
  assert.equal(c.available, true);
  assert.equal(c.direction, "less");
  assert.equal(c.percentage, 20);
  assert.equal(c.difference, -20000);
  assert.equal(c.biggestChange.category, "food");
  txs[1].amount = 150000;
  c = R.compareExpenses(txs, "2026-11");
  assert.equal(c.direction, "more");
  assert.equal(c.percentage, 50);
  txs[1].amount = 100000;
  assert.equal(R.compareExpenses(txs, "2026-11").direction, "same");
  txs[0] = { date: "2026-10-01", type: "income", amount: 1000 };
  c = R.compareExpenses(txs, "2026-11");
  assert.equal(c.percentage, null);
  assert.equal(c.available, true);
  assert.equal(R.compareExpenses([], "2026-11").available, false);
});
const tx = (date, type, amount, category = "other") => ({
  date,
  type,
  amount,
  category,
  description: "Catatan",
  paymentMethod: "Cash",
});
test("batas bulan menggunakan Jakarta, termasuk timestamp lama UTC", () => {
  assert.equal(R.dateKey("2026-11-30T17:15:00Z"), "2026-12-01");
  assert.equal(R.dateKey("2026-11-30T16:59:59Z"), "2026-11-30");
  assert.equal(R.shiftPeriod("2027-01", -1), "2026-12");
  assert.equal(R.shiftPeriod("2026-12", 1), "2027-01");
});
test("saldo carry, bulan kosong, perubahan historis, dan kategori konsisten", () => {
  const data = [
    tx("2025-12-31", "income", 1000),
    tx("2026-01-02", "expense", 200, "food"),
    tx("2026-01-15", "income", 300),
    tx("2026-03-01", "expense", 100, "transport"),
  ];
  const months = R.monthlyReport(data, 2026, new Date("2026-03-15T00:00:00Z"));
  assert.equal(months.length, 12);
  assert.equal(months[0].openingBalance, 1000);
  assert.equal(months[0].closingBalance, 1100);
  assert.equal(months[1].count, 0);
  assert.equal(months[1].openingBalance, 1100);
  assert.equal(months[1].closingBalance, 1100);
  assert.equal(months[2].closingBalance, 1000);
  assert.equal(months[2].status, "ongoing");
  assert.equal(months[3].status, "upcoming");
  assert.equal(months[0].categories[0].category, "food");
  assert.equal(months[0].categories[0].percentage, 100);
  data[1].amount = 400;
  assert.equal(R.summarize(data, "2026-03").openingBalance, 900);
  assert.equal(R.summarize([], "2026-03").savingsRate, null);
});
test("pergantian tahun dan validasi menolak input rusak", () => {
  assert.equal(R.currentPeriod(new Date("2026-12-31T17:00:00Z")), "2027-01");
  assert.equal(R.validPeriod("2026-13"), false);
  assert.equal(R.validPeriod("2026-01.*"), false);
  const valid = tx("2026-02-28", "income", 100);
  assert.deepEqual(R.validateTransaction(valid), valid);
  for (const change of [
    { date: "2026-02-30" },
    { date: "garbage" },
    { amount: -1 },
    { amount: 1.5 },
    { amount: Infinity },
    { type: "fraud" },
    { category: "bad" },
    { description: " " },
    { paymentMethod: "bad" },
  ])
    assert.throws(() => R.validateTransaction({ ...valid, ...change }));
});
