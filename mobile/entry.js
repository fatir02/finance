import { Capacitor, CapacitorHttp, registerPlugin } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
const SecureSession = registerPlugin("TirFinanceSession");
const native = Capacitor.isNativePlatform();
let session = "",
  server = "";
if (native) {
  document.body.classList.add("native-app");
  try {
    ({ token: session = "", server: server = "" } = await SecureSession.load());
  } catch {
    session = "";
    server = "";
  }
  const configured = window.TIRFINANCE_API_URL || "";
  if (!server && configured) server = configured;
  async function connect() {
    document.getElementById("boot").hidden = true;
    const screen = document.createElement("section");
    screen.className = "connection-screen";
    screen.innerHTML =
      '<div class="connection-panel"><h1>TirFinance</h1><p>Hubungkan aplikasi ke layanan akunmu. Setelah terhubung, transaksi dan rekap akan mengikuti akun di setiap HP.</p><form id="connect-form"><label for="service-url" class="form-label">Alamat layanan TirFinance</label><input id="service-url" type="url" class="form-control" placeholder="https://…" autocomplete="url" required><p class="text-secondary">Gunakan alamat yang diberikan pengelola aplikasi.</p><p id="connection-error" class="error-text" role="alert"></p><button class="btn btn-primary w-100" type="submit">Hubungkan</button></form><small>History tetap tersimpan di layanan akun. Mengganti HP tidak menghapusnya.</small></div>';
    document.body.append(screen);
    await new Promise((resolve) => {
      screen.querySelector("form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const button = event.submitter;
        button.disabled = true;
        try {
          const url = new URL(
            document.getElementById("service-url").value.trim(),
          );
          if (
            url.protocol !== "https:" ||
            url.username ||
            url.password ||
            url.pathname !== "/" ||
            url.search ||
            url.hash
          )
            throw new Error(
              "Gunakan alamat layanan HTTPS tanpa path atau kata sandi.",
            );
          const result = await CapacitorHttp.get({
            url: url.origin + "/api/health",
            connectTimeout: 10000,
            readTimeout: 10000,
          });
          if (result.status !== 200 || result.data?.service !== "tirfinance")
            throw new Error(
              "Layanan TirFinance belum tersedia di alamat tersebut.",
            );
          server = url.origin;
          session = "";
          await SecureSession.save({ token: session, server });
          screen.remove();
          document.getElementById("boot").hidden = false;
          resolve();
        } catch (error) {
          document.getElementById("connection-error").textContent =
            error.message || "Tidak dapat terhubung. Periksa koneksi internet.";
        } finally {
          button.disabled = false;
        }
      });
    });
  }
  if (!server) await connect();
  window.TirFinanceNative = {
    async request(url, options = {}) {
      let data;
      try {
        data = options.body ? JSON.parse(options.body) : undefined;
      } catch {
        throw new Error("Data permintaan tidak valid.");
      }
      try {
        const response = await CapacitorHttp.request({
          url: server + url,
          method: options.method || "GET",
          headers: {
            "Content-Type": "application/json",
            "X-TirFinance-Client": "android",
            ...(session ? { Authorization: "Bearer " + session } : {}),
          },
          data,
          connectTimeout: 10000,
          readTimeout: 15000,
        });
        if (response.data?.sessionToken) {
          session = response.data.sessionToken;
          await SecureSession.save({ token: session, server });
          delete response.data.sessionToken;
        }
        if (response.status === 401 || url === "/api/auth/logout") {
          session = "";
          await SecureSession.save({ token: "", server });
        }
        return new Response(
          typeof response.data === "string"
            ? response.data
            : JSON.stringify(response.data),
          {
            status: response.status,
            headers: { "Content-Type": "application/json" },
          },
        );
      } catch {
        throw new Error(
          "Belum bisa terhubung. Periksa internet lalu coba lagi.",
        );
      }
    },
    async exportFile(filename, content) {
      const result = await Filesystem.writeFile({
        path: filename,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({
        title: "Ekspor TirFinance",
        files: [result.uri],
        dialogTitle: "Simpan atau bagikan rekap",
      });
    },
  };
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
  const account = document.querySelector(
    "#view-settings .settings-card:last-child",
  );
  const logout = document.createElement("button");
  logout.type = "button";
  logout.className = "btn btn-outline-secondary";
  logout.textContent = "Keluar akun";
  logout.addEventListener("click", () =>
    document.getElementById("logout").click(),
  );
  account.append(logout);
  async function changeServer() {
    if (
      !confirm(
        "Ganti layanan dan keluar dari akun di HP ini? Data di server tetap tersimpan.",
      )
    )
      return;
    try {
      await window.TirFinanceNative.request("/api/auth/logout", {
        method: "POST",
        body: "{}",
      });
    } catch {}
    session = "";
    await SecureSession.save({ token: "", server });
    document.getElementById("application").hidden = true;
    document.getElementById("auth-screen").hidden = true;
    nav.hidden = true;
    await connect();
    window.location.reload();
  }
  for (const parent of [account, document.getElementById("auth-form")]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "link-button change-service";
    button.textContent = "Ganti layanan akun";
    button.addEventListener("click", () =>
      changeServer().catch(() => {
        document.getElementById("auth-error").textContent =
          "Koneksi belum dapat diubah. Coba lagi.";
      }),
    );
    parent.append(button);
  }
  App.addListener("backButton", () => {
    const dialog = document.querySelector("dialog[open]");
    if (dialog) {
      dialog.close();
      return;
    }
    if (location.hash && location.hash !== "#dashboard")
      location.hash = "dashboard";
    else App.minimizeApp();
  });
  App.addListener("appStateChange", (state) => {
    if (state.isActive) window.dispatchEvent(new Event("tirfinance:refresh"));
  });
  const reload = document.createElement("button");
  reload.type = "button";
  reload.className = "icon-button";
  reload.setAttribute("aria-label", "Sinkronkan catatan");
  reload.title = "Sinkronkan catatan";
  reload.innerHTML =
    '<svg class="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M6 6a8 8 0 0 1 13 3M18 18a8 8 0 0 1-13-3"/></svg>';
  reload.addEventListener("click", () =>
    window.dispatchEvent(new Event("tirfinance:refresh")),
  );
  document.getElementById("theme-toggle").before(reload);
}
await import("../public/js/tirfinance.js");
