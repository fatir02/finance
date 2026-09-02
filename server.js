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

// ─── Koneksi MongoDB ───
const MONGODB_URI = process.env.MONGODB_URI;

if (MONGODB_URI) {
  mongoose.connect(MONGODB_URI)
    .then(() => console.log('🍃 MongoDB Connected'))
    .catch(err => console.error('❌ MongoDB Connection Error:', err));
} else {
  console.log('⚠️ MONGODB_URI environment variable belum diset.');
}

// ─── Skema Database ───
const TransactionSchema = new mongoose.Schema({
  date: { type: String, required: true },
  type: { type: String, required: true }, // 'income' atau 'expense'
  category: { type: String, required: true },
  amount: { type: Number, required: true },
  description: { type: String, required: true },
  paymentMethod: { type: String, default: 'Cash' },
  createdAt: { type: Date, default: Date.now }
});

const SettingSchema = new mongoose.Schema({
  webhookUrl: { type: String, default: '' },
  budgetLimit: { type: Number, default: 0 },
  telegramBotToken: { type: String, default: '' }
});

const Transaction = mongoose.models.Transaction || mongoose.model('Transaction', TransactionSchema);
const Setting = mongoose.models.Setting || mongoose.model('Setting', SettingSchema);

// ─── Helper Google Sheets Webhook ───
async function sendToGoogleSheets(transaction) {
  try {
    const settings = await Setting.findOne();
    if (!settings || !settings.webhookUrl) return;

    const payload = JSON.stringify({
      date: transaction.date,
      type: transaction.type,
      category: transaction.category,
      amount: transaction.amount,
      description: transaction.description,
      paymentMethod: transaction.paymentMethod,
      id: transaction._id
    });

    function doRequest(url, body, redirectCount) {
      if (redirectCount > 5) return;
      try {
        const urlObj = new URL(url);
        const options = {
          hostname: urlObj.hostname,
          path: urlObj.pathname + urlObj.search,
          method: body ? 'POST' : 'GET',
          headers: body ? {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body)
          } : {}
        };

        const req = https.request(options, (res) => {
          let responseData = '';
          res.on('data', (chunk) => { responseData += chunk; });
          res.on('end', () => {
            if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
              doRequest(res.headers.location, [302, 303].includes(res.statusCode) ? null : body, redirectCount + 1);
            }
          });
        });

        req.on('error', (err) => console.error('❌ Google Sheets error:', err.message));
        if (body) req.write(body);
        req.end();
      } catch (e) {}
    }

    doRequest(settings.webhookUrl, payload, 0);
  } catch (err) {
    console.error('❌ Sheets sync error:', err.message);
  }
}

// ─── Halaman Utama ───
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── API Routes Transaksi ───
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
    res.json(transactions);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/transactions', async (req, res) => {
  try {
    const { date, type, category, amount, description, paymentMethod } = req.body;
    if (!date || !type || !category || amount === undefined || !description || !paymentMethod) {
      return res.status(400).json({ error: 'Data wajib diisi semua' });
    }

    const newTransaction = await Transaction.create({
      date,
      type,
      category,
      amount: Number(amount),
      description,
      paymentMethod
    });

    sendToGoogleSheets(newTransaction);
    res.status(201).json(newTransaction);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/transactions/:id', async (req, res) => {
  try {
    const updated = await Transaction.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!updated) return res.status(404).json({ error: 'Transaksi tidak ditemukan' });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/transactions/:id', async (req, res) => {
  try {
    const deleted = await Transaction.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Transaksi tidak ditemukan' });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ─── API Routes Summary ───
app.get('/api/summary', async (req, res) => {
  try {
    const { month, year } = req.query;
    let query = {};

    if (month && year) {
      const m = month.padStart(2, '0');
      query.date = { $regex: new RegExp(`^${year}-${m}`) };
    }

    const transactions = await Transaction.find(query);
    let totalIncome = 0;
    let totalExpense = 0;
    let countIncome = 0;
    let countExpense = 0;

    transactions.forEach(t => {
      if (t.type === 'income') {
        totalIncome += t.amount;
        countIncome++;
      } else {
        totalExpense += t.amount;
        countExpense++;
      }
    });

    res.json({ totalIncome, totalExpense, balance: totalIncome - totalExpense, countIncome, countExpense });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/summary/by-category', async (req, res) => {
  try {
    const { month, year } = req.query;
    let query = { type: 'expense' };

    if (month && year) {
      const m = month.padStart(2, '0');
      query.date = { $regex: new RegExp(`^${year}-${m}`) };
    }

    const expenses = await Transaction.find(query);
    const categoryMap = {};
    let totalExpense = 0;

    expenses.forEach(t => {
      totalExpense += t.amount;
      categoryMap[t.category] = (categoryMap[t.category] || 0) + t.amount;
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
        if (t.type === 'income') income += t.amount;
        else expense += t.amount;
      });

      result.push({ month: m, year: y, income, expense });
    }

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ─── API Settings ───
app.get('/api/settings', async (req, res) => {
  try {
    let settings = await Setting.findOne();
    if (!settings) settings = await Setting.create({});
    res.json(settings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/settings/sheets-webhook', async (req, res) => {
  try {
    let settings = await Setting.findOne();
    if (!settings) settings = new Setting();
    settings.webhookUrl = req.body.webhookUrl;
    await settings.save();
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/settings/budget', async (req, res) => {
  try {
    let settings = await Setting.findOne();
    if (!settings) settings = new Setting();
    settings.budgetLimit = req.body.budgetLimit;
    await settings.save();
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ─── Telegram Webhook & Integration ───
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

// Endpoint untuk registrasi Webhook ke Telegram
app.get('/api/setup-telegram', (req, res) => {
  if (!BOT_TOKEN) return res.status(400).send('TELEGRAM_BOT_TOKEN belum diset di Vercel');
  const webhookUrl = `https://${req.headers.host}/api/telegram-webhook`;
  
  https.get(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook?url=${webhookUrl}`, (apiRes) => {
    let data = '';
    apiRes.on('data', chunk => data += chunk);
    apiRes.on('end', () => res.send(data));
  }).on('error', err => res.status(500).send(err.message));
});

// Endpoint penerima pesan Telegram (Webhook Handler)
app.post('/api/telegram-webhook', async (req, res) => {
  res.sendStatus(200); // Balas Telegram secepatnya
  const msg = req.body.message;
  if (!msg || !msg.text) return;

  const chatId = msg.chat.id;
  const text = msg.text.trim();

  if (text === '/start') {
    return sendTelegramMessage(chatId, 'Halo! Kirim pesan dengan format:\n`keluar Makan 25000`\n`masuk Gaji 5000000`');
  }

  const words = text.split(/\s+/);
  if (words.length >= 3) {
    const first = words[0].toLowerCase();
    const type = ['keluar', 'bayar', 'beli'].includes(first) ? 'expense' : (['masuk', 'terima'].includes(first) ? 'income' : null);
    
    // Cari nominal di kata terakhir
    const cleanAmount = words[words.length - 1].replace(/[.,]/g, '');
    const amount = parseInt(cleanAmount);

    if (type && amount > 0) {
      const description = words.slice(1, words.length - 1).join(' ');
      const today = new Date().toISOString().split('T')[0];

      try {
        const tx = await Transaction.create({
          date: today,
          type,
          category: type === 'income' ? 'Gaji' : 'Makanan & Minuman',
          amount,
          description,
          paymentMethod: 'Cash'
        });

        sendToGoogleSheets(tx);
        return sendTelegramMessage(chatId, `✅ *Transaksi Berhasil Disimpan!*\n${type === 'income' ? 'Pemasukan' : 'Pengeluaran'}: Rp ${amount.toLocaleString('id-ID')}\nKet: ${description}`);
      } catch (err) {
        return sendTelegramMessage(chatId, '❌ Gagal simpan ke database: ' + err.message);
      }
    }
  }
});

// Jalankan di lokal jika bukan Vercel
if (!process.env.VERCEL) {
  app.listen(PORT, () => console.log(`🚀 Server on port ${PORT}`));
}

module.exports = app;
