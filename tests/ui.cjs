const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("@playwright/test");
const { MongoMemoryServer } = require("mongodb-memory-server");
const mongoose = require("mongoose");
const { User, Transaction } = require("../lib/models.cjs");
async function run() {
  const output = path.resolve(process.env.UI_ARTIFACT_DIR || "work/ui");
  fs.mkdirSync(output, { recursive: true });
  const mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  const app = require("../server.js"),
    server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
  const browser = await chromium.launch(
    fs.existsSync(edge)
      ? { executablePath: edge, headless: true }
      : { headless: true },
  );
  const page = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
    }),
    errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  async function ready() {
    await page.locator("#loading").waitFor({ state: "hidden" });
    await page.locator("#data-error").waitFor({ state: "hidden" });
  }
  async function stamp() {
    await page.evaluate(() => {
      document.getElementById("notification").hidden = true;
      if (document.getElementById("test-stamp")) return;
      const label = document.createElement("div");
      label.id = "test-stamp";
      label.textContent = "Pratinjau pengujian · data contoh";
      Object.assign(label.style, {
        position: "fixed",
        bottom: "8px",
        left: "50%",
        transform: "translateX(-50%)",
        font: "11px Segoe UI",
        color: "#fff",
        background: "#344b40",
        padding: "5px 10px",
        borderRadius: "4px",
        zIndex: 300,
      });
      document.body.append(label);
    });
  }
  try {
    await page.goto(base);
    await page.locator("#auth-screen").waitFor({ state: "visible" });
    await page.screenshot({
      path: path.join(output, "login.png"),
      fullPage: true,
    });
    await page.locator("#auth-switch").click();
    await page.locator("#auth-name").fill("Fatir (akun uji)");
    await page.locator("#auth-email").fill("preview@example.test");
    await page.locator("#auth-password").fill("preview-test-password");
    await page.locator("#auth-submit").click();
    await page.locator("#application").waitFor({ state: "visible" });
    await ready();
    assert.match(
      await page.locator("#recent-table").innerText(),
      /Belum ada transaksi/,
    );
    const user = await User.findOne({ email: "preview@example.test" });
    const records = [];
    for (let m = 7; m <= 12; m++) {
      const period = `2026-${String(m).padStart(2, "0")}`;
      for (const [type, category, amount, description, day] of [
        ["income", "salary", 5500000, "Gaji bulanan", "01"],
        ["income", "freelance", 1500000, "Pembayaran proyek", "08"],
        [
          "expense",
          "food",
          625000 + m * 10000,
          "Belanja makanan bulanan",
          "09",
        ],
        ["expense", "transport", 400000, "Bensin dan transportasi", "10"],
        ["expense", "bills", 1250000, "Sewa dan tagihan", "11"],
        ["expense", "shopping", 650000, "Belanja kebutuhan", "12"],
        ["expense", "food", 28000, "Nasi ayam", "14"],
      ])
        records.push({
          userId: user._id,
          type,
          category,
          amount,
          description,
          date: period + "-" + day,
          paymentMethod: type === "income" ? "Transfer Bank" : "E-Wallet",
        });
    }
    await Transaction.insertMany(records);
    await page.locator("#period").fill("2026-12");
    await page.locator("#period").dispatchEvent("change");
    await ready();
    await page.locator("#add-transaction").click();
    await page.locator("#tx-date").fill("2026-12-14");
    await page.locator("#tx-amount").fill("25000");
    await page.locator("#tx-description").fill("Makan siang uji");
    await page.locator("#transaction-form button[type=submit]").click();
    await page.locator("#transaction-dialog").waitFor({ state: "hidden" });
    await ready();
    assert.equal(
      await Transaction.countDocuments({
        userId: user._id,
        description: "Makan siang uji",
      }),
      1,
    );
    await page.locator("[data-nav=settings]").click();
    await ready();
    await page.locator("#budget-input").fill("5000000");
    await page.locator("#budget-form button").click();
    await page
      .locator("#notification")
      .filter({ hasText: "tersimpan" })
      .waitFor({ state: "visible" });
    await page.locator("[data-nav=dashboard]").click();
    await ready();
    await page.locator("#cashflow-chart").waitFor({ state: "visible" });
    await page.waitForTimeout(400);
    await stamp();
    await page.screenshot({
      path: path.join(output, "dashboard-desktop.png"),
      fullPage: true,
    });
    await page.locator("[data-nav=transactions]").click();
    await ready();
    await page.locator("#category-filter").selectOption("food");
    assert.equal(await page.locator("#transaction-table tbody tr").count(), 3);
    await page.locator("#search").fill("Nasi");
    assert.equal(await page.locator("#transaction-table tbody tr").count(), 1);
    const downloadPromise = page.waitForEvent("download");
    await page.locator("#export-transactions").click();
    const download = await downloadPromise;
    await download.saveAs(path.join(output, "filtered-transactions.csv"));
    const csv = fs.readFileSync(
      path.join(output, "filtered-transactions.csv"),
      "utf8",
    );
    assert.match(csv, /Nasi ayam/);
    assert.ok(!csv.includes("Bensin"));
    await page.locator("#search").fill("");
    await page.locator("#category-filter").selectOption("transport");
    assert.equal(await page.locator("#transaction-table tbody tr").count(), 1);
    await stamp();
    await page.screenshot({
      path: path.join(output, "history-filter.png"),
      fullPage: true,
    });
    await page.locator("#category-filter").selectOption("food");
    await page.locator("#search").fill("Makan siang uji");
    await page.locator("[data-edit]").click();
    await page.locator("#tx-amount").fill("30000");
    await page.locator("#transaction-form button[type=submit]").click();
    await page.locator("#transaction-dialog").waitFor({ state: "hidden" });
    await ready();
    assert.equal(
      (await Transaction.findOne({ description: "Makan siang uji" })).amount,
      30000,
    );
    page.once("dialog", (dialog) => dialog.accept());
    await page.locator("[data-delete]").click();
    await ready();
    await page.waitForTimeout(100);
    assert.equal(
      await Transaction.countDocuments({ description: "Makan siang uji" }),
      0,
    );
    await page.locator("[data-nav=reports]").click();
    await ready();
    await page.locator("#report-year").fill("2026");
    await page.locator("#report-year").dispatchEvent("change");
    await ready();
    assert.equal(await page.locator("#report-body tr").count(), 12);
    await stamp();
    await page.screenshot({
      path: path.join(output, "monthly-report.png"),
      fullPage: true,
    });
    await page.locator('[data-period="2026-11"]').click();
    await ready();
    assert.equal(await page.locator("#period").inputValue(), "2026-11");
    await page.locator("#period").fill("2026-12");
    await page.locator("#period").dispatchEvent("change");
    await ready();
    await page.locator("[data-nav=dashboard]").click();
    await ready();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await stamp();
    assert.match(
      await page.locator("#closing-balance").innerText(),
      /23.712.000/,
    );
    await page.screenshot({
      path: path.join(output, "dashboard-mobile.png"),
      fullPage: true,
    });
    await page.locator("#open-menu").click();
    await page.locator("[data-nav=transactions]").click();
    await ready();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({
      path: path.join(output, "history-mobile.png"),
      fullPage: true,
    });
    await page.locator("#open-menu").click();
    await page.locator("[data-nav=reports]").click();
    await ready();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator("[data-nav=dashboard]").click();
    await ready();
    await page.locator("#theme-toggle").click();
    await page.waitForTimeout(350);
    await page.screenshot({
      path: path.join(output, "dashboard-dark.png"),
      fullPage: true,
    });
    // Kegagalan server tidak boleh menampilkan mock atau keberhasilan palsu.
    await page.route("**/api/dashboard?*", (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "Uji database tidak tersedia" }),
      }),
    );
    await page.locator("#period").fill("2026-10");
    await page.locator("#period").dispatchEvent("change");
    await page.locator("#data-error").waitFor({ state: "visible" });
    assert.equal(await page.locator("#view-dashboard").isVisible(), false);
    await page.unroute("**/api/dashboard?*");
    await page.locator("#retry").click();
    await ready();
    await page.locator("#logout").click();
    await page.locator("#auth-screen").waitFor({ state: "visible" });
    await page.locator("#auth-switch").click(); // register sebelumnya aktif; pindah login
    assert.equal(await page.locator("#auth-password").inputValue(), "");
    await page.locator('#auth-switch').click();
    await page.locator('#auth-name').fill('Pengguna kedua');
    await page.locator('#auth-email').fill('second-preview@example.test');
    await page.locator('#auth-password').fill('another-test-password');
    await page.locator('#auth-submit').click();
    await page.locator('#application').waitFor({state:'visible'});await ready();
    assert.match(await page.locator('#recent-table').innerText(),/Belum ada transaksi/);
    assert.match(await page.locator('#income').innerText(),/Rp\s*0/);
    assert.deepEqual(errors, []);
    console.log(
      "PASS: login/daftar, transaksi CRUD, filter kategori+pencarian, ekspor terfilter, anggaran, rekap 12 bulan, detail bulan, mobile, tema gelap, kegagalan API, logout.",
    );
    console.log("Screenshots: " + output);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await mongo.stop();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
