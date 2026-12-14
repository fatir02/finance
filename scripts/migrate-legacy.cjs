const mongoose = require("mongoose");
const { User, Transaction, Setting } = require("../lib/models.cjs");
async function migrateLegacy(email, apply = false) {
  const user = await User.findOne({ email: email.trim().toLowerCase() });
  if (!user)
    throw new Error(
      "Akun tujuan belum ada. Daftarkan akun pemilik di TirFinance terlebih dahulu.",
    );
  const legacy = { $or: [{ userId: { $exists: false } }, { userId: null }] };
  const count = await Transaction.countDocuments(legacy);
  const settings = await Setting.find(legacy);
  if (settings.length > 1)
    throw new Error(
      "Ada beberapa pengaturan lama; perlu dipetakan manual sebelum migrasi. Tidak ada data yang diubah.",
    );
  const result = {
    mode: apply ? "apply" : "dry-run",
    transactionsFound: count,
    transactionsAssigned: 0,
    settingsAssigned: 0,
  };
  if (!apply) return result;
  // Filter hanya dokumen yang belum dimiliki. Aman dijalankan ulang saat cutover.
  result.transactionsAssigned = (
    await Transaction.updateMany(legacy, { $set: { userId: user._id } })
  ).modifiedCount;
  if (settings.length) {
    const target = await Setting.findOne({ userId: user._id });
    if (!target) {
      await Setting.updateOne(
        { _id: settings[0]._id, ...legacy },
        { $set: { userId: user._id } },
      );
      result.settingsAssigned = 1;
    } else if (!target.budgetLimit && settings[0].budgetLimit) {
      await Setting.updateOne(
        { _id: target._id },
        { $set: { budgetLimit: settings[0].budgetLimit } },
      );
      result.settingsAssigned = 1;
    }
  }
  return result;
}
if (require.main === module) {
  const index = process.argv.indexOf("--email");
  const email = index >= 0 ? process.argv[index + 1] : "";
  (async () => {
    if (!email || !process.env.MONGODB_URI)
      throw new Error(
        "Gunakan MONGODB_URI database lama dan --email alamat-akun-pemilik. Default dry-run; --apply untuk menautkan data.",
      );
    await mongoose.connect(process.env.MONGODB_URI);
    console.log(
      JSON.stringify(
        await migrateLegacy(email, process.argv.includes("--apply")),
        null,
        2,
      ),
    );
  })()
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
module.exports = { migrateLegacy };
