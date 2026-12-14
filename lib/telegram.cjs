const crypto = require("node:crypto");
const { User, Transaction } = require("./models.cjs");
const {
  dateKey,
  currentPeriod,
  summarize,
  validateTransaction,
} = require("./reports.cjs");
const rupiah = (n) => "Rp " + Number(n).toLocaleString("id-ID");
async function telegramWebhook(req, res) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET,
    received = req.get("X-Telegram-Bot-Api-Secret-Token") || "";
  if (
    !secret ||
    !process.env.TELEGRAM_CHAT_ID ||
    !process.env.TELEGRAM_OWNER_EMAIL ||
    !process.env.TELEGRAM_BOT_TOKEN
  )
    return res
      .status(503)
      .json({ error: "Integrasi Telegram belum dikonfigurasi pengelola." });
  if (
    Buffer.byteLength(secret) !== Buffer.byteLength(received) ||
    !crypto.timingSafeEqual(Buffer.from(secret), Buffer.from(received))
  )
    return res.sendStatus(403);
  const message = req.body.message;
  if (
    !message?.text ||
    String(message.chat.id) !== process.env.TELEGRAM_CHAT_ID
  )
    return res.sendStatus(200);
  try {
    const user = await User.findOne({
      email: process.env.TELEGRAM_OWNER_EMAIL.toLowerCase(),
    });
    if (!user) return res.sendStatus(200);
    const text = message.text.trim();
    let reply;
    if (text === "/start")
      reply =
        "TirFinance\n\nCatat transaksi:\nkeluar Makan siang 25000\nmasuk Gaji 5000000 transfer\n\n/saldo · Saldo bulan ini\n/rekap · Rekap bulan ini\n/riwayat · 10 transaksi terakhir";
    else if (["/saldo", "/rekap"].includes(text)) {
      const s = summarize(
        await Transaction.find({ userId: user._id }).lean(),
        currentPeriod(),
      );
      reply = `TirFinance · ${s.period}\nSaldo awal: ${rupiah(s.openingBalance)}\nPemasukan: ${rupiah(s.income)}\nPengeluaran: ${rupiah(s.expense)}\nSaldo akhir: ${rupiah(s.closingBalance)}`;
    } else if (text === "/riwayat") {
      const tx = await Transaction.find({ userId: user._id })
        .sort({ date: -1 })
        .limit(10)
        .lean();
      reply = tx.length
        ? tx
            .map(
              (t) =>
                `${dateKey(t.date)} · ${t.description} · ${t.type === "income" ? "+" : "−"}${rupiah(t.amount)}`,
            )
            .join("\n")
        : "Belum ada transaksi.";
    } else {
      const match = text.match(
        /^(keluar|masuk|bayar|beli|terima)\s+(.+?)\s+(\d[\d.,]*)(?:\s+(transfer|cash|tunai|gopay|ovo|dana))?$/i,
      );
      if (!match) return res.sendStatus(200);
      const type = /masuk|terima/i.test(match[1]) ? "income" : "expense";
      const description = match[2],
        lower = description.toLowerCase();
      const category =
        type === "income"
          ? "salary"
          : /makan|kopi|nasi|bakso/.test(lower)
            ? "food"
            : /bensin|gojek|grab|parkir/.test(lower)
              ? "transport"
              : /listrik|pulsa|wifi/.test(lower)
                ? "bills"
                : "other";
      const paymentMethod =
        match[4] === "transfer"
          ? "Transfer Bank"
          : /gopay|ovo|dana/.test(match[4] || "")
            ? "E-Wallet"
            : "Cash";
      const data = validateTransaction({
        date: dateKey(new Date()),
        type,
        category,
        description,
        amount: Number(match[3].replace(/[.,]/g, "")),
        paymentMethod,
      });
      if (!Number.isSafeInteger(req.body.update_id)) return res.sendStatus(400);
      const id = crypto
        .createHash("sha256")
        .update(`telegram:${req.body.update_id}:${user._id}`)
        .digest("hex")
        .slice(0, 24);
      await Transaction.updateOne(
        { _id: id, userId: user._id },
        { $setOnInsert: { ...data, userId: user._id } },
        { upsert: true },
      );
      reply = `Tercatat di TirFinance: ${description} · ${rupiah(data.amount)}`;
    }
    const response = await fetch(
      `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: message.chat.id, text: reply }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok) throw new Error("Telegram unavailable");
    return res.sendStatus(200);
  } catch {
    return res.sendStatus(500);
  }
}
module.exports = { telegramWebhook };
