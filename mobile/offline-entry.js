import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { localRequest, backup, importBackup } from "./local-store.js";
import {installNfcUI} from './nfc-ui.js';
import {installWalletUI} from './wallet-ui.js';
import {restoreInitialHistory} from './initial-history.js';
const native = Capacitor.isNativePlatform();
document.body.classList.add("native-app", "offline-app");
installWalletUI();
installNfcUI();
async function saveFile(filename, content) {
  if (native) {
    const result = await Filesystem.writeFile({
      path: filename,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({
      title: "Cadangan TirFinance",
      files: [result.uri],
      dialogTitle: "Simpan atau bagikan file",
    });
  } else {
    const blob = new Blob([content], {
        type: filename.endsWith(".json")
          ? "application/json"
          : "text/csv;charset=utf-8",
      }),
      url = URL.createObjectURL(blob),
      link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
window.TirFinanceNative = {
  local: true,
  request: localRequest,
  exportFile: saveFile,
};
document.getElementById("logout").hidden = true;
document.querySelector(".topbar>div:first-child .text-secondary").textContent =
  "Catatan pribadi";
const account = document.querySelector(
  "#view-settings .settings-card:last-child",
);
account.innerHTML =
  '<h2>Data tersimpan di HP ini</h2><p class="text-secondary">Langsung pakai tanpa akun atau internet. Untuk pindah HP, simpan cadangan lalu pulihkan di HP baru.</p><dl hidden><dd id="settings-name"></dd><dd id="settings-email"></dd></dl><div class="backup-actions"><button id="backup-data" class="btn btn-primary">Cadangkan semua data</button><button id="restore-data" class="btn btn-outline-secondary">Impor history / pulihkan cadangan</button></div><input id="backup-file" type="file" accept="application/json,.json" hidden><p id="backup-status" class="backup-status" role="status"></p><p class="text-secondary">Simpan file cadangan di tempat pribadi. Cadangan memuat semua history, anggaran, kartu, saldo awal, transfer, dan hasil scan NFC. Data yang sudah ada tidak akan ditimpa; transaksi yang sama tidak digandakan.</p><h3>Rekap otomatis</h3><p class="text-secondary">Bulan baru langsung punya rekapnya sendiri. Ringkasan lebih hemat/boros muncul dari perbandingan dua bulan penuh.</p>';
const status = document.getElementById("backup-status");
document
  .getElementById("backup-data")
  .addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const payload = await backup();
      await saveFile(
        `tirfinance-cadangan-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(payload, null, 2),
      );
      status.textContent =
        "File cadangan disiapkan. Simpan file tersebut agar bisa dipulihkan nanti.";
    } catch (error) {
      status.textContent = "Cadangan belum tersimpan. " + error.message;
    } finally {
      button.disabled = false;
    }
  });
document
  .getElementById("restore-data")
  .addEventListener("click", () =>
    document.getElementById("backup-file").click(),
  );
document
  .getElementById("backup-file")
  .addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const button = document.getElementById("restore-data");
    button.disabled = true;
    try {
      if (file.size > 30 * 1024 * 1024)
        throw new Error("File terlalu besar, maksimal 30 MB.");
      const payload = JSON.parse(await file.text());
      const result = await importBackup(payload);
      if (result.latestPeriod)
        document.getElementById("period").value = result.latestPeriod;
      status.textContent = `${result.added} transaksi ditambahkan; ${result.skipped} transaksi yang sudah ada dilewati.${result.addedScans?` ${result.addedScans} hasil scan NFC dipulihkan.`:""}`;
      window.dispatchEvent(new Event("tirfinance:refresh"));
    } catch (error) {
      status.textContent =
        error instanceof SyntaxError
          ? "File JSON tidak dapat dibaca. Pilih cadangan TirFinance yang benar."
          : error.message;
    } finally {
      button.disabled = false;
      event.target.value = "";
    }
  });
const nav = document.createElement("nav");
nav.className = "mobile-bottom-nav";
nav.setAttribute("aria-label", "Navigasi aplikasi");
for (const link of document.querySelectorAll(".sidebar nav a")) {
  const copy = link.cloneNode(true);
  copy.removeAttribute("data-nav");
  copy.dataset.mobileNav = link.dataset.nav;
  nav.append(copy);
}
document.body.append(nav);
function selected() {
  const key = location.hash.slice(1) || "dashboard";
  for (const item of nav.children) {
    if (item.dataset.mobileNav === key)
      item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  }
}
window.addEventListener("hashchange", selected);
selected();
new MutationObserver(() => {
  nav.hidden = document.getElementById("application").hidden;
}).observe(document.getElementById("application"), {
  attributes: true,
  attributeFilter: ["hidden"],
});
nav.hidden = true;
if (native) {
  App.addListener("backButton", () => {
    const dialog = document.querySelector("dialog[open]");
    if (dialog) dialog.close();
    else if (location.hash && location.hash !== "#dashboard")
      location.hash = "dashboard";
    else App.minimizeApp();
  });
  App.addListener("appStateChange", (state) => {
    if (state.isActive) window.dispatchEvent(new Event("tirfinance:refresh"));
  });
}
let restored;
try {
  restored=await restoreInitialHistory(typeof __TIRFINANCE_INITIAL_HISTORY__==='undefined'?null:__TIRFINANCE_INITIAL_HISTORY__);
  if(restored?.latestPeriod){window.TirFinanceNative.initialPeriod=restored.latestPeriod;location.hash='transactions';}
  if(restored)status.textContent=`History lama dipulihkan: ${restored.added} transaksi ditambahkan, ${restored.skipped} yang sudah ada dilewati. Lihat tab Transaksi dan pilih bulan history.`;
} catch {
  status.textContent='History lama belum berhasil dipulihkan. Catatan sebelumnya tetap tersimpan. Tutup lalu buka kembali untuk mencoba ulang, atau impor file cadangan.';
}
await import("../public/js/tirfinance.js");

if(restored){const note=document.createElement("p");note.className="quiet-note";note.setAttribute("role","status");note.textContent=`History lama: ${restored.added} transaksi ditambahkan, ${restored.skipped} catatan yang sudah ada dipertahankan. Semua bulan tersimpan; pilih bulan untuk melihat rinciannya.`;document.getElementById("view-transactions").prepend(note);}
