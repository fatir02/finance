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
app.use(express.static('public'));

const DATA_DIR = path.join(__dirname, 'data');
const TRANSACTIONS_FILE = path.join(DATA_DIR, 'transactions.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

// Ensure data directory and files exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(TRANSACTIONS_FILE)) {
  fs.writeFileSync(TRANSACTIONS_FILE, JSON.stringify([]));
}
if (!fs.existsSync(SETTINGS_FILE)) {
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify({}));
}

// Helpers
function getTransactions() {
  try {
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

  console.log('📤 Sending to Google Sheets...');

  // Google Apps Script always redirects (302/307), so we need to follow redirects
  function doRequest(url, body, redirectCount) {
    if (redirectCount > 5) {
      console.error('❌ Too many redirects to Google Sheets');
      return;
    }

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
          // Follow redirects (302, 303, 307)
          if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
            console.log(`↪️  Redirect ${res.statusCode} → following...`);
            // On 302/303 redirect, switch to GET (Google Apps Script behavior)
            if (res.statusCode === 302 || res.statusCode === 303) {
              doRequest(res.headers.location, null, redirectCount + 1);
            } else {
              doRequest(res.headers.location, body, redirectCount + 1);
            }
          } else if (res.statusCode >= 200 && res.statusCode < 300) {
            console.log('✅ Data sent to Google Sheets successfully!');
            try {
              const parsed = JSON.parse(responseData);
              console.log(`   Row: ${parsed.row || 'unknown'}`);
            } catch(e) {}
          } else {
            console.error(`❌ Google Sheets error: Status ${res.statusCode}`, responseData.substring(0, 200));
          }
        });
      });

      req.on('error', (error) => {
        console.error('❌ Request error to Google Sheets:', error.message);
      });

      if (body) req.write(body);
      req.end();
    } catch (err) {
      console.error('❌ Error processing webhook URL:', err.message);
    }
  }

  doRequest(settings.webhookUrl, payload, 0);
}

// API Routes

// GET /api/transactions
app.get('/api/transactions', (req, res) => {
  try {
    let transactions = getTransactions();
    const { startDate, endDate, category, type } = req.query;

    if (startDate) {
      transactions = transactions.filter(t => t.date >= startDate);
    }
    if (endDate) {
      transactions = transactions.filter(t => t.date <= endDate);
    }
    if (category) {
      transactions = transactions.filter(t => t.category === category);
    }
    if (type) {
      transactions = transactions.filter(t => t.type === type);
    }

    transactions.sort((a, b) => new Date(b.date) - new Date(a.date));
    res.json(transactions);
  } catch (error) {
    console.error('❌ Error fetching transactions:', error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/transactions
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

    console.log('✅ Transaction added:', newTransaction.id);
    res.status(201).json(newTransaction);
  } catch (error) {
    console.error('❌ Error creating transaction:', error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/transactions/:id
app.put('/api/transactions/:id', (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;
    
    const transactions = getTransactions();
    const index = transactions.findIndex(t => t.id === id);
    
    if (index === -1) {
      return res.status(404).json({ error: 'Transaction not found' });
    }

    const updatedTransaction = { ...transactions[index], ...updateData };
    transactions[index] = updatedTransaction;
    saveTransactions(transactions);
    
    console.log('✅ Transaction updated:', id);
    res.json(updatedTransaction);
  } catch (error) {
    console.error('❌ Error updating transaction:', error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/transactions/:id
app.delete('/api/transactions/:id', (req, res) => {
  try {
    const { id } = req.params;
    let transactions = getTransactions();
    const initialLength = transactions.length;
    
    transactions = transactions.filter(t => t.id !== id);
    
    if (transactions.length === initialLength) {
      return res.status(404).json({ error: 'Transaction not found' });
    }

    saveTransactions(transactions);
    console.log('✅ Transaction deleted:', id);
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Error deleting transaction:', error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/summary
app.get('/api/summary', (req, res) => {
  try {
    console.log('📊 Summary requested');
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

    res.json({
      totalIncome,
      totalExpense,
      balance: totalIncome - totalExpense,
      countIncome,
      countExpense
    });
  } catch (error) {
    console.error('❌ Error generating summary:', error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/summary/by-category
app.get('/api/summary/by-category', (req, res) => {
  try {
    console.log('📊 Category summary requested');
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
    console.error('❌ Error generating category summary:', error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/summary/monthly-trend
app.get('/api/summary/monthly-trend', (req, res) => {
  try {
    console.log('📊 Monthly trend requested');
    const transactions = getTransactions();
    const result = [];
    
    // Get last 6 months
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
      
      result.push({
        month: monthStr,
        year,
        income,
        expense
      });
    }
    
    res.json(result);
  } catch (error) {
    console.error('❌ Error generating monthly trend:', error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/settings/sheets-webhook
app.post('/api/settings/sheets-webhook', (req, res) => {
  try {
    const { webhookUrl } = req.body;
    const settings = getSettings();
    settings.webhookUrl = webhookUrl;
    saveSettings(settings);
    console.log('✅ Sheets webhook updated');
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Error updating webhook:', error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/settings
app.get('/api/settings', (req, res) => {
  try {
    const settings = getSettings();
    res.json({
      webhookUrl: settings.webhookUrl || '',
      budgetLimit: settings.budgetLimit || 0,
      telegramBotToken: settings.telegramBotToken || ''
    });
  } catch (error) {
    console.error('❌ Error fetching settings:', error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/settings/budget
app.post('/api/settings/budget', (req, res) => {
  try {
    const { budgetLimit } = req.body;
    const settings = getSettings();
    settings.budgetLimit = budgetLimit;
    saveSettings(settings);
    console.log('✅ Budget limit updated');
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Error updating budget:', error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/export/csv
app.get('/api/export/csv', (req, res) => {
  try {
    const transactions = getTransactions();
    transactions.sort((a, b) => new Date(b.date) - new Date(a.date));
    
    let csv = 'Tanggal,Jenis,Kategori,Nominal,Deskripsi,Metode Pembayaran\n';
    
    transactions.forEach(t => {
      const desc = t.description ? t.description.replace(/"/g, '""') : '';
      const row = [
        t.date,
        t.type,
        t.category,
        t.amount,
        `"${desc}"`,
        t.paymentMethod
      ].join(',');
      csv += row + '\n';
    });
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="transactions.csv"');
    res.send(csv);
  } catch (error) {
    console.error('❌ Error exporting CSV:', error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/settings/telegram-token
app.post('/api/settings/telegram-token', (req, res) => {
  try {
    const { telegramBotToken } = req.body;
    const settings = getSettings();
    settings.telegramBotToken = telegramBotToken;
    saveSettings(settings);
    console.log('✅ Telegram Bot Token updated');
    
    // Try to start bot with new token
    startTelegramBot();
    
    res.json({ success: true, message: 'Token saved. Restart server to activate bot.' });
  } catch (error) {
    console.error('❌ Error saving telegram token:', error.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── Telegram Bot Integration ───
let telegramBot = null;

function startTelegramBot() {
  try {
    // Stop existing bot if running
    if (telegramBot) {
      try { telegramBot.stopPolling(); } catch(e) {}
      telegramBot = null;
    }

    const { createBot } = require('./telegram-bot');
    
    // Provide data access functions to the bot
    const addTxForBot = (data) => {
      const newTransaction = {
        id: crypto.randomUUID(),
        date: data.date,
        type: data.type,
        category: data.category,
        amount: data.amount,
        description: data.description,
        paymentMethod: data.paymentMethod,
        createdAt: new Date().toISOString()
      };
      const transactions = getTransactions();
      transactions.push(newTransaction);
      saveTransactions(transactions);
      sendToGoogleSheets(newTransaction);
      console.log('✅ Transaction added via Telegram:', newTransaction.id);
      return newTransaction;
    };

    const deleteTxForBot = (id) => {
      let transactions = getTransactions();
      transactions = transactions.filter(t => t.id !== id);
      saveTransactions(transactions);
      console.log('✅ Transaction deleted via Telegram:', id);
    };

    const getSummaryForBot = () => {
      const transactions = getTransactions();
      let totalIncome = 0, totalExpense = 0, countIncome = 0, countExpense = 0;
      transactions.forEach(t => {
        if (t.type === 'income') { totalIncome += t.amount; countIncome++; }
        else { totalExpense += t.amount; countExpense++; }
      });
      return { totalIncome, totalExpense, balance: totalIncome - totalExpense, countIncome, countExpense };
    };

    telegramBot = createBot(getTransactions, addTxForBot, deleteTxForBot, getSummaryForBot);
  } catch (err) {
    console.log('⚠️  Telegram bot not started:', err.message);
  }
}

app.listen(PORT, () => {
  console.log(`🚀 Server started on port ${PORT}`);
  console.log(`🌐 Open http://localhost:${PORT} in your browser`);
  
  // Start Telegram bot
  startTelegramBot();
});
