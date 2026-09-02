const express = require('express');
const cors = require('cors');
const path = require('path');
const https = require('https');
const mongoose = require('mongoose');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Koneksi MongoDB Ter-cache untuk Vercel Serverless ───
const MONGODB_URI = process.env.MONGODB_URI;
let cachedConnection = null;

async function connectToDatabase() {
  if (cachedConnection && mongoose.connection.readyState === 1) {
    return cachedConnection;
  }
  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI environment variable belum diset.');
  }
  cachedConnection = await mongoose.connect(MONGODB_URI, {
    bufferCommands: false
  });
  return cachedConnection;
}

app.use(async (req, res, next) => {
  if (req.path.startsWith('/api')) {
    try {
      await connectToDatabase();
      next();
    } catch (err) {
      return res.status(500).json({ error: 'Koneksi database gagal: ' + err.message });
    }
  } else {
    next();
  }
});

// ─── Skema Database ───
const TransactionSchema = new mongoose.Schema({
  date: { type: String, required: true },
  type: { type: String, required: true },
  category: { type: String, required: true },
  amount: { type: Number, required: true },
  description: { type: String, required: true },
  paymentMethod: { type: String, default: 'Cash' },
  createdAt: { type: Date, default: Date.now }
}, {
  toJSON: {
    transform: (doc, ret) => {
      ret.id = ret._id.toString();
      delete ret.__v;
      return ret;
    }
  }
});

const SettingSchema = new mongoose.Schema({
  webhookUrl: { type: String, default: '' },
  budgetLimit: { type: Number, default: 0 },
  telegramBotToken: { type: String, default: '' }
});

const Transaction = mongoose.models.Transaction || mongoose.model('Transaction', TransactionSchema);
const Setting = mongoose.models.Setting || mongoose.model('Setting', SettingSchema);

// ─── Helpers Kategori & Format ───
const KEYWORD_MAP = {
  food: ['makan', 'kopi', 'starbucks', 'kenangan', 'janji jiwa', 'nasi', 'ayam', 'bakso', 'mie', 'sate', 'grabfood', 'shopeefood', 'warteg', 'kantin', 'resto', 'cafe', 'minuman', 'snack', 'roti', 'indomie', 'pizza', 'burger', 'sushi', 'mcd', 'kfc', 'gopay food', 'minum'],
  transport: ['grab', 'gojek', 'uber', 'bensin', 'parkir', 'tol', 'bus', 'kereta', 'mrt', 'lrt', 'transjakarta', 'ojek', 'taxi', 'bbm', 'pertamina', 'shell', 'solar'],
  shopping: ['tokopedia', 'shopee', 'lazada', 'blibli', 'baju', 'sepatu', 'tas', 'belanja', 'mall', 'toko', 'olshop', 'fashion'],
  bills: ['listrik', 'pln', 'wifi', 'internet', 'air', 'pdam', 'gas', 'pulsa', 'paket data', 'telkomsel', 'indosat', 'xl', 'sewa', 'kos', 'kontrakan', 'iuran'],
  entertainment: ['netflix', 'spotify', 'bioskop', 'game', 'youtube', 'disney', 'nonton', 'konser', 'wisata', 'liburan', 'rekreasi'],
  health: ['obat', 'dokter', 'rumah sakit', 'apotek', 'vitamin', 'gym', 'bpjs', 'asuransi kesehatan', 'klinik'],
  education: ['buku', 'kursus', 'udemy', 'sekolah', 'kuliah', 'les', 'spp', 'seminar', 'workshop', 'training'],
  salary: ['gaji', 'salary', 'payroll', 'upah', 'honor'],
  freelance: ['freelance', 'project', 'proyek', 'klien', 'client', 'jasa'],
  investment: ['investasi', 'saham', 'reksadana', 'crypto', 'deposito', 'dividen', 'trading', 'obligasi'],
  gift: ['hadiah', 'kado', 'gift', 'bonus', 'thr', 'angpao']
};

const CATEGORY_NAMES = {
  food: '🍔 Makanan & Minuman',
  transport: '🚗 Transportasi',
  shopping: '🛒 Belanja',
  bills: '💡 Tagihan & Utilitas',
  entertainment: '🎬 Hiburan',
  health: '🏥 Kesehatan',
  education: '📚 Pendidikan',
  salary: '💰 Gaji',
  freelance: '💻 Freelance',
  investment: '📈 Investasi',
  gift: '🎁 Hadiah',
  other: '📌 Lainnya'
};

const PAYMENT_ALIASES = {
  cash: 'Cash', tunai: 'Cash',
  transfer: 'Transfer Bank', tf: 'Transfer Bank', bank: 'Transfer Bank',
  ewallet: 'E-Wallet', ovo: 'E-Wallet', gopay: 'E-Wallet', dana: 'E-Wallet', shopeepay: 'E-Wallet',
  cc: 'Kartu Kredit', kredit: 'Kartu Kredit'
};

function suggestCategory(description, type) {
  if (type === 'income') return 'salary';
  if (!description) return 'other';
  const lower = description.toLowerCase();
  for (const [catId, keywords] of Object.entries(KEYWORD_MAP)) {
    for (const kw of keywords) {
      if (lower.includes(kw)) return catId;
    }
  }
  return 'other';
}

function formatRupiah(num) {
  return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
}

function getIndoDate() {
  const d = new Date();
  const offset = 7 * 60; // UTC+7 (WIB)
  const local = new Date(d.getTime() + offset * 60000);
  return local.toISOString().split('T')[0];
}

// ─── Halaman Utama ───
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Endpoint untuk menghapus data dummy lama
app.get('/api/reset-data', async (req, res) => {
  try {
    await Transaction.deleteMany({});
    res.send('✅ Database berhasil dibersihkan total! Sekarang saldo mulai dari 0.');
  } catch (err) {
    res.status(500).send('Gagal reset: ' + err.message);
  }
});

// ─── API Routes Web ───
app.get('/api/transactions', async (req, res) => {
  try {
    const { startDate, endDate, category, type } = req.query;
    let query = {};

    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = startDate;
      if (endDate) query.date.$lte = endDate;
    }
    if (category) query.category = category;
    if (type) query.type = type;

    const transactions = await Transaction.find(query).sort({ date: -1, createdAt: -1 });
    res.json(transactions.map(t => t.toJSON()));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/transactions', async (req, res) => {
  try {
    const { date, type, category, amount, description, paymentMethod } = req.body;
    const newTransaction = await Transaction.create({
      date: date || getIndoDate(),
      type,
      category,
      amount: Number(amount),
      description,
      paymentMethod: paymentMethod || 'Cash'
    });
    res.status(201).json(newTransaction.toJSON());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/transactions/:id', async (req, res) => {
  try {
    const updated = await Transaction.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(updated ? updated.toJSON() : null);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/transactions/:id', async (req, res) => {
  try {
    await Transaction.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/summary', async (req, res) => {
  try {
    const { month, year } = req.query;
    let query = {};

    if (month && year) {
      const m = month.toString().padStart(2, '0');
      query.date = { $regex: new RegExp(`^${year}-${m}`) };
    }

    const transactions = await Transaction.find(query);
    let totalIncome = 0;
    let totalExpense = 0;
    let countIncome = 0;
    let countExpense = 0;

    transactions.forEach(t => {
      const val = Number(t.amount) || 0;
      if (t.type === 'income') {
        totalIncome += val;
        countIncome++;
      } else {
        totalExpense += val;
        countExpense++;
      }
    });

    res.json({
      totalIncome,
      totalExpense,
      balance: totalIncome - totalExpense,
      countIncome,
      countExpense
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/summary/by-category', async (req, res) => {
  try {
    const { month, year } = req.query;
    let query = { type: 'expense' };

    if (month && year) {
      const m = month.toString().padStart(2, '0');
      query.date = { $regex: new RegExp(`^${year}-${m}`) };
    }

    const expenses = await Transaction.find(query);
    const categoryMap = {};
    let totalExpense = 0;

    expenses.forEach(t => {
      const val = Number(t.amount) || 0;
      totalExpense += val;
      const catKey = t.category || 'other';
      categoryMap[catKey] = (categoryMap[catKey] || 0) + val;
    });

    const result = Object.keys(categoryMap).map(category => ({
      category,
      total: categoryMap[category],
      percentage: totalExpense === 0 ? 0 : (categoryMap[category] / totalExpense) * 100
    })).sort((a, b) => b.total - a.total);

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/summary/monthly-trend', async (req, res) => {
  try {
    const result = [];
    const now = new Date();

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const m = (d.getMonth() + 1).toString().padStart(2, '0');
      const y = d.getFullYear();

      const txs = await Transaction.find({ date: { $regex: new RegExp(`^${y}-${m}`) } });
      let income = 0;
      let expense = 0;

      txs.forEach(t => {
        const val = Number(t.amount) || 0;
        if (t.type === 'income') income += val;
        else expense += val;
      });

      result.push({ month: m, year: y, income, expense });
    }

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/settings', async (req, res) => {
  try {
    let settings = await Setting.findOne();
    if (!settings) settings = await Setting.create({});
    res.json(settings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/settings/budget', async (req, res) => {
  try {
    let settings = await Setting.findOne();
    if (!settings) settings = new Setting();
    settings.budgetLimit = Number(req.body.budgetLimit) || 0;
    await settings.save();
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ─── Telegram Webhook ───
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

function sendTelegramMessage(chatId, text) {
  if (!BOT_TOKEN) return;
  const payload = JSON.stringify({ chat_id: chatId, text, parse_mode: 'Markdown' });
  const req = https.request({
    hostname: 'api.telegram.org',
    path: `/bot${BOT_TOKEN}/sendMessage`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  });
  req.write(payload);
  req.end();
}

app.get('/api/setup-telegram', (req, res) => {
  if (!BOT_TOKEN) return res.status(400).send('TELEGRAM_BOT_TOKEN belum diset di Vercel');
  const webhookUrl = `https://${req.headers.host}/api/telegram-webhook`;

  https.get(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook?url=${webhookUrl}`, (apiRes) => {
    let data = '';
    apiRes.on('data', chunk => data += chunk);
    apiRes.on('end', () => res.send(data));
  }).on('error', err => res.status(500).send(err.message));
});

app.post('/api/telegram-webhook', async (req, res) => {
  res.sendStatus(200);
  const msg = req.body.message;
  if (!msg || !msg.text) return;

  const chatId = msg.chat.id;
  const text = msg.text.trim();

  if (text === '/start') {
    return sendTelegramMessage(chatId,
`Halo! 👋 Selamat datang di *FinanceTracker Bot* 💰

Catat keuanganmu langsung dari Telegram!

*Format input:*
\`keluar [deskripsi] [nominal]\`
\`masuk [deskripsi] [nominal]\`

*Contoh:*
• \`keluar Makan Bakso 20000\`
• \`masuk Gaji 5000000 transfer\`

*Perintah:*
/saldo — Cek saldo & ringkasan
/riwayat — 10 transaksi terakhir`
    );
  }

  if (text === '/saldo') {
    try {
      const txs = await Transaction.find();
      let inc = 0, exp = 0, countInc = 0, countExp = 0;
      txs.forEach(t => {
        if (t.type === 'income') {
          inc += t.amount;
          countInc++;
        } else {
          exp += t.amount;
          countExp++;
        }
      });
      const bal = inc - exp;
      const emoji = bal >= 0 ? '💚' : '❤️';

      return sendTelegramMessage(chatId,
`📊 *Ringkasan Keuangan*

${emoji} *Saldo:* ${formatRupiah(bal)}
📈 *Pemasukan:* ${formatRupiah(inc)} (${countInc} transaksi)
📉 *Pengeluaran:* ${formatRupiah(exp)} (${countExp} transaksi)`
      );
    } catch (e) {
      return sendTelegramMessage(chatId, '❌ Gagal membaca saldo: ' + e.message);
    }
  }

  if (text === '/riwayat') {
    try {
      const recent = await Transaction.find().sort({ date: -1, createdAt: -1 }).limit(10);
      if (recent.length === 0) {
        return sendTelegramMessage(chatId, '📋 Belum ada transaksi. Mulai catat keuanganmu!');
      }
      let rText = '📋 *10 Transaksi Terakhir:*\n\n';
      recent.forEach(t => {
        const sign = t.type === 'income' ? '+' : '-';
        const icon = t.type === 'income' ? '🟢' : '🔴';
        const d = new Date(t.date);
        const dateStr = `${d.getDate()}/${d.getMonth() + 1}`;
        rText += `${icon} ${dateStr} | ${sign}${formatRupiah(t.amount)} | ${t.description}\n`;
      });
      return sendTelegramMessage(chatId, rText);
    } catch (e) {
      return sendTelegramMessage(chatId, '❌ Gagal membaca riwayat: ' + e.message);
    }
  }

  const words = text.split(/\s+/);
  if (words.length >= 3) {
    const first = words[0].toLowerCase();
    let type = null;
    if (['keluar', 'pengeluaran', 'bayar', 'beli', 'expense', 'out', '-'].includes(first)) {
      type = 'expense';
    } else if (['masuk', 'pemasukan', 'terima', 'income', 'in', '+'].includes(first)) {
      type = 'income';
    }

    if (!type) return;

    let amount = null;
    let amountIndex = -1;
    for (let i = words.length - 1; i >= 1; i--) {
      const cleaned = words[i].replace(/[.,]/g, '');
      if (/^\d+$/.test(cleaned) && parseInt(cleaned) > 0) {
        amount = parseInt(cleaned);
        amountIndex = i;
        break;
      }
    }

    if (!amount) return;

    let paymentMethod = 'Cash';
    if (amountIndex < words.length - 1) {
      const afterAmount = words.slice(amountIndex + 1).join(' ').toLowerCase();
      for (const [alias, method] of Object.entries(PAYMENT_ALIASES)) {
        if (afterAmount.includes(alias)) {
          paymentMethod = method;
          break;
        }
      }
    }

    const descWords = words.slice(1, amountIndex);
    if (descWords.length === 0) return;
    const description = descWords.join(' ');
    const catId = suggestCategory(description, type);
    const catName = CATEGORY_NAMES[catId] || catId;
    const date = getIndoDate();

    try {
      await Transaction.create({
        date,
        type,
        category: catId,
        amount,
        description,
        paymentMethod
      });

      const typeLabel = type === 'income' ? '📈 Pemasukan' : '📉 Pengeluaran';

      return sendTelegramMessage(chatId,
`✅ *Transaksi Tercatat!*

${typeLabel}: *${formatRupiah(amount)}*
📝 ${description}
📂 ${catName}
💳 ${paymentMethod}

_Ketik /saldo untuk cek saldo_`
      );
    } catch (err) {
      return sendTelegramMessage(chatId, '❌ Gagal menyimpan transaksi: ' + err.message);
    }
  }
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => console.log(`🚀 Port ${PORT}`));
}

module.exports = app;
