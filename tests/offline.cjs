const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const express = require("express");
const { chromium } = require("@playwright/test");
const { currentPeriod, shiftPeriod } = require("../lib/reports.cjs");
async function run() {
  const host = express();
  host.use(express.static("mobile-dist"));
  const server = host.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
  const browser = await chromium.launch(
    fs.existsSync(edge)
      ? { executablePath: edge, headless: true }
      : { headless: true },
  );
  const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    }),
    page = await context.newPage(),
    errors = [],
    apiCalls = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.url().includes("/api/")) apiCalls.push(r.url());
  });
  const output = path.resolve("work/offline-ui");
  fs.mkdirSync(output, { recursive: true });
  const period = currentPeriod();
  async function ready() {
    await page.locator("#loading").waitFor({ state: "hidden" });
    await page.locator("#data-error").waitFor({ state: "hidden" });
  }
  async function route(name) {
    await page.locator(`[data-mobile-nav=${name}]`).click();
    await page.locator(`#view-${name}`).waitFor({state:"visible"});
    await ready();
  }
  async function noSideways(label) {
    const bad = await page.evaluate(() => {
      const out = [];
      if (document.documentElement.scrollWidth > innerWidth + 1)
        out.push("document");
      for (const e of document.querySelectorAll(
        "main,.view,.card,.table-responsive,dialog[open]",
      ))
        if (e.getClientRects().length && e.scrollWidth > e.clientWidth + 1)
          out.push(e.id || e.className);
      return out;
    });
    assert.deepEqual(bad, [], label);
  }
  async function backupFile(name) {
    const promise = page.waitForEvent("download");
    await page.locator("#backup-data").click();
    const dl = await promise;
    const file = path.join(output, name);
    await dl.saveAs(file);
    return { file, data: JSON.parse(fs.readFileSync(file, "utf8")) };
  }
  async function importData(data) {
    await page.locator("#backup-file").setInputFiles({
      name: "backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
    await page.locator("#restore-data").waitFor({ state: "visible" });
    await page.waitForFunction?.(() => true).catch(() => {});
  }
  async function stamp() {
    await page.evaluate(() => {
      document.getElementById("notification").hidden = true;
      let p = document.getElementById("test-stamp");
      if (!p) {
        p = document.createElement("div");
        p.id = "test-stamp";
        document.body.append(p);
      }
      p.textContent = "Pratinjau offline · data contoh";
      Object.assign(p.style, {
        position: "fixed",
        left: "12px",
        right: "12px",
        bottom: "77px",
        zIndex: 90,
        textAlign: "center",
        background: "#344b40",
        color: "#fff",
        padding: "4px",
        font: "11px Segoe UI",
        borderRadius: "4px",
      });
    });
  }
  async function metricContrast() {
    const bad = await page.evaluate(() => {
      const luminance = (color) => {
        const values = color
          .match(/[\d.]+/g)
          .slice(0, 3)
          .map(Number)
          .map((v) => {
            v /= 255;
            return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          });
        return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
      };
      const bad = [];
      for (const tile of document.querySelectorAll(".summary-strip>div")) {
        const background = luminance(getComputedStyle(tile).backgroundColor);
        for (const text of tile.querySelectorAll(
          ".metric-label,strong,small",
        )) {
          const foreground = luminance(getComputedStyle(text).color),
            ratio =
              (Math.max(background, foreground) + 0.05) /
              (Math.min(background, foreground) + 0.05);
          if (ratio < 4.5) bad.push({ text: text.textContent, ratio });
        }
      }
      return bad;
    });
    assert.deepEqual(bad, [], "Kontras teks kartu minimal4.5:1");
  }
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.locator("#application").waitFor({ state: "visible" });
    await ready();
    assert.equal(await page.locator("#auth-screen").isVisible(), false);
    assert.equal(await page.locator("#connect-form").count(), 0);
    await context.setOffline(true);
    await page.locator("#add-transaction").click();
    await page.locator("#tx-amount").fill("5000000");
    await page.locator("#tx-type").selectOption("income");
    await page.locator("#tx-category").selectOption("salary");
    await page.locator("#tx-description").fill("Gaji contoh");
    await page.locator("#transaction-form button[type=submit]").click();
    await page.locator("#transaction-dialog").waitFor({ state: "hidden" });
    await ready();
    await route("transactions");
    assert.equal(await page.locator("#transaction-table tbody tr").count(), 1);
    await page.locator("[data-options]").click();
    await page.locator("[data-edit]").click();
    await page.locator("#tx-amount").fill("5500000");
    await page.locator("#transaction-form button[type=submit]").click();
    await page.locator("#transaction-dialog").waitFor({ state: "hidden" });
    await ready();
    await page.locator("#add-transaction").click();
    await page.locator("#tx-amount").fill("1000");
    await page.locator("#tx-description").fill("Penghapusan contoh");
    await page.locator("#transaction-form button[type=submit]").click();
    await page.locator("#transaction-dialog").waitFor({ state: "hidden" });
    await ready();
    await page
      .getByRole("button", {
        name: "Pilihan transaksi Penghapusan contoh",
        exact: true,
      })
      .click();
    page.once("dialog", (d) => d.accept());
    await page
      .getByRole("button", { name: "Hapus Penghapusan contoh", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Hapus Penghapusan contoh", exact: true })
      .waitFor({ state: "hidden" });
    await ready();
    await route("settings");
    await page.locator("#budget-input").fill("2000000");
    await page.locator("#budget-form button").click();
    await page
      .locator("#notification")
      .filter({ hasText: "tersimpan" })
      .waitFor({ state: "visible" });
    const before = await backupFile("before.json");
    assert.equal(before.data.transactions.length, 1);
    assert.equal(before.data.transactions[0].amount, 5500000);
    assert.equal(before.data.settings.budgets[period], 2000000);
    const fixture = {
      transactions: [
        {
          id: "old-income",
          date: shiftPeriod(period, -2) + "-01",
          type: "income",
          category: "salary",
          amount: 5000000,
          description: "Pemasukan lama",
        },
        {
          id: "old-food",
          date: shiftPeriod(period, -2) + "-03",
          type: "expense",
          category: "food",
          amount: 1000000,
          description: "Makanan bulan sebelumnya",
        },
        {
          id: "last-food",
          date: shiftPeriod(period, -1) + "-03",
          type: "expense",
          category: "food",
          amount: 800000,
          description: "Makanan bulan lalu",
        },
        {
          id: "now-food",
          date: period + "-02",
          type: "expense",
          category: "food",
          amount: 25000,
          description: "Makan siang",
        },
        {
          id: "now-transport",
          date: period + "-03",
          type: "expense",
          category: "transport",
          amount: 50000,
          description: "Bensin",
        },
      ],
    };
    await page.locator("#backup-file").setInputFiles({
      name: "history.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(fixture)),
    });
    await page
      .locator("#backup-status")
      .filter({ hasText: "5 transaksi ditambahkan" })
      .waitFor({ state: "visible" });
    await page.locator("#backup-file").setInputFiles({
      name: "history.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(fixture)),
    });
    await page
      .locator("#backup-status")
      .filter({ hasText: "0 transaksi ditambahkan; 5" })
      .waitFor({ state: "visible" });
    await route("dashboard");
    await page
      .locator("#monthly-insight")
      .filter({ hasText: "lebih hemat" })
      .waitFor({ state: "visible" });
    await stamp();
    await metricContrast();
    await page.screenshot({
      path: path.join(output, "dashboard-offline.png"),
      fullPage: false,
    });
    await route("transactions");
    await page.locator("#category-filter").selectOption("transport");
    assert.equal(await page.locator("#transaction-table tbody tr").count(), 1);
    await page.locator("#category-filter").selectOption("");
    await stamp();
    await page.screenshot({
      path: path.join(output, "history-offline.png"),
      fullPage: false,
    });
    await page.locator("#transaction-table tbody tr").filter({hasText:"Bensin"}).screenshot({path:path.join(output,"transaction-row.png")});
    await page.locator("#category-filter").selectOption("");
    await route("reports");
    await stamp();
    await page.screenshot({
      path: path.join(output, "recap-offline.png"),
      fullPage: false,
    });
    await route("settings");
    await stamp();
    await page.screenshot({
      path: path.join(output, "backup-offline.png"),
      fullPage: false,
    });
    const saved = await backupFile("saved.json");
    assert.equal(saved.data.transactions.length, 6);
    await route("dashboard");
    await page.locator("#theme-toggle").click();
    await metricContrast();
    await page.screenshot({
      path: path.join(output, "dashboard-color-dark.png"),
      fullPage: false,
    });
    await page.locator("#theme-toggle").click();
    await route("settings");
    const invalid = {
      transactions: [
        { ...fixture.transactions[0], id: "bad-first" },
        { ...fixture.transactions[1], id: "bad-second", amount: -1 },
      ],
    };
    await page.locator("#backup-file").setInputFiles({
      name: "invalid.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(invalid)),
    });
    await page
      .locator("#backup-status")
      .filter({ hasText: "Tidak ada catatan yang diimpor" })
      .waitFor({ state: "visible" });
    assert.equal(
      (await backupFile("after-invalid.json")).data.transactions.length,
      6,
    );
    await context.setOffline(false);
    await page.reload();
    await page.locator("#application").waitFor({ state: "visible" });
    await ready();
    await route("transactions");
    assert.equal(await page.locator("#transaction-table tbody tr").count(), 3);
    await route("settings");
    assert.equal(await page.locator("#budget-input").inputValue(), "2000000");
    for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      for (const view of ["dashboard", "transactions", "reports", "settings"]) {
        await route(view);
        await noSideways(`${width} ${view}`);
      }
      await route("transactions");
      await page.locator("#add-transaction").click();
      await noSideways(`${width} form`);
      await page.locator("#cancel-transaction").click();
    }
    assert.deepEqual(apiCalls, []);
    assert.deepEqual(errors, []);
    const second = await browser.newContext({
        viewport: { width: 390, height: 844 },
      }),
      fresh = await second.newPage();
    await fresh.goto(`http://127.0.0.1:${server.address().port}`);
    await fresh.locator("#application").waitFor({ state: "visible" });
    await fresh.locator("#loading").waitFor({ state: "hidden" });
    await fresh.locator("[data-mobile-nav=settings]").click();
    await fresh.locator("#backup-file").setInputFiles(saved.file);
    await fresh
      .locator("#backup-status")
      .filter({ hasText: "6 transaksi ditambahkan" })
      .waitFor({ state: "visible" });
    await second.close();
    console.log(
      "PASS: langsung masuk tanpa login/server; CRUD offline, IndexedDB persisten setelah reload, anggaran, impor history, deduplikasi, impor invalid atomik, backup/restore ke profil baru, insight hemat, kategori dan tanpa scroll samping 320/360/390/430. Tidak ada request API jaringan.",
    );
  } catch (error) {
    await page.screenshot({
      path: path.join(output, "failure.png"),
      fullPage: true,
    });
    throw error;
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
