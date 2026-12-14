const fs = require("node:fs");
fs.mkdirSync("public/vendor", { recursive: true });
for (const [src, dst] of [
  ["node_modules/@tabler/core/dist/css/tabler.min.css", "tabler.min.css"],
  ["node_modules/chart.js/dist/chart.umd.js", "chart.umd.js"],
  ["node_modules/chart.js/LICENSE.md", "CHARTJS-LICENSE.md"],
])
  fs.copyFileSync(src, "public/vendor/" + dst);
if (!fs.existsSync("public/vendor/TABLER-LICENSE.txt"))
  throw new Error("Lisensi Tabler harus disertakan dari repository asal.");
