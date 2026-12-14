// Menjalankan bundel APK di browser dengan bridge native disimulasikan.
// Ini bukan pengganti tes perangkat Android/Keystore nyata.
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const express = require("express"),
  mongoose = require("mongoose");
const { chromium } = require("@playwright/test");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { User, Transaction } = require("../lib/models.cjs");
const { currentPeriod, shiftPeriod } = require("../lib/reports.cjs");
async function run() {
  const mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  const host = express();
  host.use(express.static("mobile-dist"));
  host.use(require("../server.js"));
  const server = host.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({
    executablePath:
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let session = { token: "", server: "" },
    shared = 0;
  await page.exposeFunction(
    "nativeTestCall",
    async (plugin, method, options) => {
      if (plugin === "TirFinanceSession") {
        if (method === "load") return session;
        if (method === "save") {
          session = { ...options };
          return {};
        }
      }
      if (plugin === "CapacitorHttp") {
        const url = new URL(options.url);
        const response = await fetch(base + url.pathname + url.search, {
          method: options.method || "GET",
          headers: options.headers,
          ...(options.data ? { body: JSON.stringify(options.data) } : {}),
        });
        return {
          status: response.status,
          data: await response.json(),
          headers: {},
        };
      }
      if (plugin === "Filesystem") return { uri: "file:///cache/rekap.csv" };
      if (plugin === "Share") {
        shared++;
        return {};
      }
      return {};
    },
  );
  await page.addInitScript(() => {
    window.androidBridge = {};
    window.Capacitor = {
      PluginHeaders: [
        {
          name: "TirFinanceSession",
          methods: [
            { name: "load", rtype: "promise" },
            { name: "save", rtype: "promise" },
          ],
        },
        {
          name: "CapacitorHttp",
          methods: [
            { name: "request", rtype: "promise" },
            { name: "get", rtype: "promise" },
          ],
        },
        {
          name: "App",
          methods: [
            { name: "addListener", rtype: "callback" },
            { name: "removeListener", rtype: "promise" },
            { name: "minimizeApp", rtype: "promise" },
          ],
        },
        {
          name: "Filesystem",
          methods: [{ name: "writeFile", rtype: "promise" }],
        },
        { name: "Share", methods: [{ name: "share", rtype: "promise" }] },
      ],
      nativePromise: (p, m, o) => window.nativeTestCall(p, m, o),
      nativeCallback: () => "test-listener",
    };
  });
  const output = path.resolve("work/ui");
  fs.mkdirSync(output, { recursive: true });
  async function ready() {
    await page.locator("#loading").waitFor({ state: "hidden" });
    await page.locator("#data-error").waitFor({ state: "hidden" });
  }
  async function stamp() {
    await page.evaluate(() => {
      document.getElementById("notification").hidden = true;
      let label = document.getElementById("test-stamp");
      if (!label) {
        label = document.createElement("div");
        label.id = "test-stamp";
        document.body.append(label);
      }
      label.textContent = "Pratinjau APK · data contoh · bridge simulasi";
      Object.assign(label.style, {
        position: "fixed",
        bottom: "77px",
        left: "12px",
        right: "12px",
        textAlign: "center",
        font: "10px Segoe UI",
        background: "#344b40",
        color: "#fff",
        padding: "4px",
        borderRadius: "4px",
        zIndex: 90,
      });
    });
  }
  try {
    await page.goto(base);
    await page.locator("#connect-form").waitFor({ state: "visible" });
    await page.screenshot({
      path: path.join(output, "android-setup.png"),
      fullPage: true,
    });
    await page.locator("#service-url").fill("https://sync.example.test");
    await page.locator("#connect-form button").click();
    await page.locator("#auth-screen").waitFor({ state: "visible" });
    await page.locator("#auth-switch").click();
    await page.locator("#auth-name").fill("Fatir (akun uji)");
    await page.locator("#auth-email").fill("native-preview@example.test");
    await page.locator("#auth-password").fill("native-test-password");
    await page.locator("#auth-submit").click();
    await page.locator("#application").waitFor({ state: "visible" });
    await ready();
    assert.match(session.token, /^[a-f0-9]{64}$/);
    assert.equal(session.server, "https://sync.example.test");
    const user = await User.findOne({ email: "native-preview@example.test" }),
      period = currentPeriod();
    await Transaction.insertMany([
      {
        userId: user._id,
        date: shiftPeriod(period, -2) + "-01",
        type: "expense",
        category: "food",
        amount: 2500000,
        description: "Kebutuhan dua bulan lalu",
      },
      {
        userId: user._id,
        date: shiftPeriod(period, -1) + "-01",
        type: "expense",
        category: "food",
        amount: 2000000,
        description: "Kebutuhan bulan lalu",
      },
      {
        userId: user._id,
        date: period + "-01",
        type: "income",
        category: "salary",
        amount: 7000000,
        description: "Gaji dan pendapatan",
      },
      {
        userId: user._id,
        date: period + "-14",
        type: "expense",
        category: "food",
        amount: 275000,
        description: "Belanja makanan",
      },
      {
        userId: user._id,
        date: period + "-12",
        type: "expense",
        category: "transport",
        amount: 50000,
        description: "Bensin",
      },
    ]);
    await page.locator('[aria-label="Sinkronkan catatan"]').click();
    await ready();
    await page
      .locator("#monthly-insight")
      .filter({ hasText: "lebih hemat" })
      .waitFor({ state: "visible" });
    await page.waitForTimeout(400);
    assert.equal(await page.locator(".mobile-bottom-nav").isVisible(), true);
    assert.equal(await page.locator(".sidebar").isVisible(), false);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await stamp();
    await page.screenshot({
      path: path.join(output, "android-dashboard.png"),
      fullPage: false,
    });
    await page.locator("[data-mobile-nav=transactions]").click();
    await ready();
    await page.locator("#category-filter").selectOption("transport");
    assert.equal(await page.locator("#transaction-table tbody tr").count(), 1);
    await stamp();
    await page.screenshot({
      path: path.join(output, "android-history.png"),
      fullPage: false,
    });
    await page.locator("#export-transactions").click();
    await page.waitForTimeout(100);
    assert.equal(shared, 1);
    await page.locator("[data-mobile-nav=reports]").click();
    await ready();
    await stamp();
    await page.screenshot({
      path: path.join(output, "android-recap.png"),
      fullPage: false,
    });
    // Tidak ada scroll horizontal, termasuk pada komponen di layar kecil dan data panjang.
    const stress=await Transaction.create({userId:user._id,date:period+'-14',type:'expense',category:'food',amount:1000000000000,description:'KeteranganTransaksiPanjang'.repeat(7),paymentMethod:'Cash'});
    await page.locator('[data-mobile-nav=transactions]').click();await ready();
    await page.locator('#category-filter').selectOption('');
    await page.locator('#type-filter').selectOption('');
    await page.locator('#search').fill('');
    async function noSideways(context){
      const problems=await page.evaluate(()=>{
        const bad=[];if(document.documentElement.scrollWidth>innerWidth+1)bad.push('document');
        for(const el of document.querySelectorAll('main,.view,.card,.table-responsive,dialog[open],.connection-screen'))if(el.getClientRects().length&&el.scrollWidth>el.clientWidth+1)bad.push(el.id||el.className);
        return bad;
      });assert.deepEqual(problems,[],context);
    }
    for(const width of [320,360,390,430]){
      await page.setViewportSize({width,height:844});
      for(const route of ['dashboard','transactions','reports','settings']){
        await page.locator(`[data-mobile-nav=${route}]`).click();await ready();await noSideways(`${width}px ${route}`);
      }
      await page.locator('[data-mobile-nav=transactions]').click();await ready();await page.locator('#add-transaction').click();await noSideways(`${width}px form`);await page.locator('#cancel-transaction').click();
    }
    await Transaction.deleteOne({_id:stress._id});
    await page.locator("[data-mobile-nav=settings]").click();
    await ready();
    page.once("dialog", (d) => d.accept());
    await page.locator("#view-settings .change-service").click();
    await page.locator("#connect-form").waitFor({ state: "visible" });
    await noSideways('320px koneksi');
    assert.equal(session.token, "");
    assert.deepEqual(errors, []);
    console.log(
      "PASS: bundel Android, koneksi layanan HTTPS, bearer login, navigasi bawah, insight hemat, filter kategori, ekspor bridge, ganti layanan. Bridge native disimulasikan; tidak menguji Keystore/perangkat.",
    );
  } catch (error) {
    console.error("Browser errors:", errors);
    console.error("Visible UI:", await page.locator("body").innerText());
    await page.screenshot({
      path: path.join(output, "android-test-failure.png"),
      fullPage: true,
    });
    throw error;
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
    await mongoose.disconnect();
    await mongo.stop();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
