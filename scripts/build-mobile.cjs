const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");
async function build() {
  let initialHistory=null;
  const historyFlag=process.argv.indexOf('--history');
  if(historyFlag!==-1){
    const file=process.argv[historyFlag+1];
    if(!file)throw new Error('Path file history pribadi belum diberikan.');
    const {dateKey,validateTransaction}=require('../lib/reports.cjs');
    const raw=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
    const rows=Array.isArray(raw)?raw:raw.transactions;
    if(!Array.isArray(rows)||!rows.length||rows.length>100000)throw new Error('File history pribadi tidak valid.');
    const transactions=rows.map(r=>{const id=String(r.id||r._id||'');if(!id||id.length>120)throw new Error('ID history pribadi tidak valid.');return {...validateTransaction({...r,date:dateKey(r.date)}),id,createdAt:typeof r.createdAt==='string'?r.createdAt:''};});
    if(new Set(transactions.map(r=>r.id)).size!==transactions.length)throw new Error('ID history pribadi duplikat.');
    initialHistory={migrationId:require('node:crypto').createHash('sha256').update(JSON.stringify(transactions)).digest('hex'),transactions};
  }
  const outFlag=process.argv.indexOf('--outdir');
  const output = path.resolve(outFlag===-1?'mobile-dist':process.argv[outFlag+1]||'mobile-dist');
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
    define:{__TIRFINANCE_INITIAL_HISTORY__:JSON.stringify(initialHistory)},
  });
  if(initialHistory)console.log('BUILD PRIBADI: history akan dipulihkan sekali. Jangan publikasikan APK atau bundle ini. Jumlah:',initialHistory.transactions.length);
  console.log(
    "TirFinance offline dibundel: data di HP, tanpa login dan tanpa server.",
  );
}
build().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
