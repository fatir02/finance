const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Sajikan folder public secara absolut untuk Vercel & lokal
app.use(express.static(path.join(__dirname, 'public')));

// Mengarahkan halaman utama langsung ke index.html
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Gunakan folder /tmp jika di Vercel agar tidak crash read-only error
const DATA_DIR = process.env.VERCEL ? path.join('/tmp', 'data') : path.join(__dirname, 'data');
const TRANSACTIONS_FILE = path.join(DATA_DIR, 'transactions.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

// Ensure data directory and files exist
try {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(TRANSACTIONS_FILE)) {
    fs.writeFileSync(TRANSACTIONS_FILE, JSON.stringify([]));
  }
  if (!fs.existsSync(SETTINGS_FILE)) {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify({}));
  }
} catch (e) {
  console.log('File init note:', e.message);
}

// Helpers
function getTransactions() {
  try {
    if (!fs.existsSync(TRANSACTIONS_FILE)) return [];
    const data = fs.readFileSync(TRANSACTIONS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('❌ Error reading transactions file:', error.message);
    return [];
  }
}

function saveTransactions(transactions) {
  try {
    fs.writeFileSync(TRANSACTIONS_FILE, JSON.stringify(transactions, null, 2));
  } catch (error) {
    console.error('❌ Error writing transactions file:', error.message);
  }
}

function getSettings() {
  try {
    if (!fs.existsSync(SETTINGS_FILE)) return {};
    const data = fs.readFileSync(SETTINGS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('❌ Error reading settings file:', error.message);
    return {};
  }
}

function saveSettings(settings) {
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
  } catch (error) {
    console.error('❌ Error writing settings file:', error.message);
  }
}

function sendToGoogleSheets(transaction) {
  const settings = getSettings();
  if (!settings.webhookUrl) return;

  const payload = JSON.stringify({
    date: transaction.date,
    type: transaction.type,
    category: transaction.category,
    amount: transaction.amount,
    description: transaction.description,
    paymentMethod: transaction.paymentMethod,
    id: transaction.id
  });

  function doRequest(url, body, redirectCount) {
    if (redirectCount > 5) return;

    try {
      const urlObj = new URL(url);
      const lib = urlObj.protocol === 'https:' ? https : require('http');

      const options = {
        hostname: urlObj.hostname,
        path: urlObj.pathname + urlObj.search,
        method: body ? 'POST' : 'GET',
        headers: body ? {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body)
        } : {}
      };

      const req = lib.request(options, (res) => {
        let responseData = '';
        res.on('data', (chunk) => { responseData += chunk; });
        res.on('end', () => {
          if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
            if (res.statusCode === 302 || res.statusCode === 303) {
              doRequest(res.headers.location, null, redirectCount + 1);
            } else {
              doRequest(res.headers.location, body, redirectCount + 1);
            }
          }
        });
      });

      req.on('error', (error) => {
        console.error('❌ Google Sheets error:', error.message);
      });

      if (body) req.write(body);
      req.end();
    } catch (err) {
      console.error('❌ Error:', err.message);
    }
  }

  doRequest(settings.webhookUrl, payload, 0);
}

// Routes
app.get('/api/transactions', (req, res) => {
  try {
    let transactions = getTransactions();
    const { startDate, endDate, category, type } = req.query;

    if (startDate) transactions = transactions.filter(t => t.date >= startDate);
    if (endDate) transactions = transactions.filter(t => t.date <= endDate);
    if (category) transactions = transactions.filter(t => t.category === category);
    if (type) transactions = transactions.filter(t => t.type === type);

    transactions.sort((a, b) => new Date(b.date) - new Date(a.date));
    res.json(transactions);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/transactions', (req, res) => {
  try {
    const { date, type, category, amount, description, paymentMethod } = req.body;
    if (!date || !type || !category || amount === undefined || !description || !paymentMethod) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const newTransaction = {
      id: crypto.randomUUID(),
      date,
      type,
      category,
      amount,
      description,
      paymentMethod,
      createdAt: new Date().toISOString()
    };

    const transactions = getTransactions();
    transactions.push(newTransaction);
    saveTransactions(transactions);
    sendToGoogleSheets(newTransaction);

    res.status(201).json(newTransaction);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.put('/api/transactions/:id', (req, res) => {
  try {
    const { id } = req.params;
    const transactions = getTransactions();
    const index = transactions.findIndex(t => t.id === id);
    if (index === -1) return res.status(404).json({ error: 'Transaction not found' });

    transactions[index] = { ...transactions[index], ...req.body };
    saveTransactions(transactions);
    res.json(transactions[index]);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.delete('/api/transactions/:id', (req, res) => {
  try {
    const { id } = req.params;
    let transactions = getTransactions();
    const initialLength = transactions.length;
    transactions = transactions.filter(t => t.id !== id);
    if (transactions.length === initialLength) return res.status(404).json({ error: 'Transaction not found' });

    saveTransactions(transactions);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/summary', (req, res) => {
  try {
    const { month, year } = req.query;
    let transactions = getTransactions();

    if (month && year) {
      transactions = transactions.filter(t => {
        const d = new Date(t.date);
        return d.getMonth() + 1 === parseInt(month) && d.getFullYear() === parseInt(year);
      });
    }

    let totalIncome = 0;
    let totalExpense = 0;
    let countIncome = 0;
    let countExpense = 0;

    transactions.forEach(t => {
      if (t.type === 'income') {
        totalIncome += t.amount;
        countIncome++;
      } else if (t.type === 'expense') {
        totalExpense += t.amount;
        countExpense++;
      }
    });

    res.json({ totalIncome, totalExpense, balance: totalIncome - totalExpense, countIncome, countExpense });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/summary/by-category', (req, res) => {
  try {
    const { month, year } = req.query;
    let transactions = getTransactions().filter(t => t.type === 'expense');

    if (month && year) {
      transactions = transactions.filter(t => {
        const d = new Date(t.date);
        return d.getMonth() + 1 === parseInt(month) && d.getFullYear() === parseInt(year);
      });
    } else {
      const now = new Date();
      transactions = transactions.filter(t => {
        const d = new Date(t.date);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      });
    }

    const categoryMap = {};
    let totalExpense = 0;
    transactions.forEach(t => {
      totalExpense += t.amount;
      categoryMap[t.category] = (categoryMap[t.category] || 0) + t.amount;
    });

    const result = Object.keys(categoryMap).map(category => ({
      category,
      total: categoryMap[category],
      percentage: totalExpense === 0 ? 0 : (categoryMap[category] / totalExpense) * 100
    }));

    result.sort((a, b) => b.total - a.total);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/summary/monthly-trend', (req, res) => {
  try {
    const transactions = getTransactions();
    const result = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthStr = (d.getMonth() + 1).toString().padStart(2, '0');
      const year = d.getFullYear();
      let income = 0;
      let expense = 0;

      transactions.forEach(t => {
        const tDate = new Date(t.date);
        if (tDate.getMonth() === d.getMonth() && tDate.getFullYear() === year) {
          if (t.type === 'income') income += t.amount;
          else if (t.type === 'expense') expense += t.amount;
        }
      });

      result.push({ month: monthStr, year, income, expense });
    }
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/settings', (req, res) => {
  try {
    const settings = getSettings();
    res.json({
      webhookUrl: settings.webhookUrl || '',
      budgetLimit: settings.budgetLimit || 0,
      telegramBotToken: settings.telegramBotToken || ''
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/settings/sheets-webhook', (req, res) => {
  try {
    const { webhookUrl } = req.body;
    const settings = getSettings();
    settings.webhookUrl = webhookUrl;
    saveSettings(settings);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/settings/budget', (req, res) => {
  try {
    const { budgetLimit } = req.body;
    const settings = getSettings();
    settings.budgetLimit = budgetLimit;
    saveSettings(settings);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/export/csv', (req, res) => {
  try {
    const transactions = getTransactions();
    transactions.sort((a, b) => new Date(b.date) - new Date(a.date));
    let csv = 'Tanggal,Jenis,Kategori,Nominal,Deskripsi,Metode Pembayaran\n';
    transactions.forEach(t => {
      const desc = t.description ? t.description.replace(/"/g, '""') : '';
      csv += `${t.date},${t.type},${t.category},${t.amount},"${desc}",${t.paymentMethod}\n`;
    });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="transactions.csv"');
    res.send(csv);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Jalankan server jika di lokal, atau export jika di Vercel
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`🚀 Server started on port ${PORT}`);
  });
}

module.exports = app;
