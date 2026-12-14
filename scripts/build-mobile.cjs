const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");
async function build() {
  const output = path.resolve("mobile-dist");
  // Hanya direktori keluaran milik build ini yang ditimpa; bukan source atau data pengguna.
  fs.mkdirSync(output, { recursive: true });
  fs.cpSync("public", output, { recursive: true });
  let html = fs
    .readFileSync(path.join(output, "index.html"), "utf8")
    .replace("/js/tirfinance.js", "/js/native-app.js");
  fs.writeFileSync(path.join(output, "index.html"), html);
  await esbuild.build({
    entryPoints: ["mobile/offline-entry.js"],
    bundle: true,
    format: "esm",
    target: "es2022",
    outfile: path.join(output, "js/native-app.js"),
    minify: true,
  });
  console.log(
    "TirFinance offline dibundel: data di HP, tanpa login dan tanpa server.",
  );
}
build().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
