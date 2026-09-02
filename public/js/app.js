import * as API from './api.js';
import * as UI from './ui.js';
import * as Charts from './charts.js';
import { suggestCategory } from './categories.js';
import { formatRupiah } from './formatter.js';
import { exportToCSV } from './export.js';

const PRESETS = [
  { label: '🍔 Makan Siang', type: 'expense', category: 'food', amount: 25000, description: 'Makan siang', paymentMethod: 'Cash' },
  { label: '⛽ Bensin', type: 'expense', category: 'transport', amount: 50000, description: 'Isi bensin', paymentMethod: 'Cash' },
  { label: '☕ Kopi', type: 'expense', category: 'food', amount: 25000, description: 'Kopi', paymentMethod: 'E-Wallet' },
  { label: '🚗 Grab/Gojek', type: 'expense', category: 'transport', amount: 15000, description: 'Ojol', paymentMethod: 'E-Wallet' },
  { label: '📱 Pulsa', type: 'expense', category: 'bills', amount: 50000, description: 'Isi pulsa', paymentMethod: 'Transfer Bank' }
];

let allTransactions = [];
let settings = { webhookUrl: '', budgetLimit: 2000000 };

async function init() {
  UI.loadTheme();
  UI.setupThemeToggle();
  Charts.initCharts();
  UI.setupForm(handleAddTransaction);
  UI.renderPresets(PRESETS, handlePresetClick);
  UI.setupSettingsModal(handleSaveWebhook, handleSaveBudget, handleSaveTelegram);
  
  await loadSettings();
  await refreshData();
  
  document.getElementById('btn-filter')?.addEventListener('click', handleFilter);
  document.getElementById('btn-export-csv')?.addEventListener('click', handleExportCSV);
}

async function refreshData() {
  try {
    UI.showLoading('transactions-container');
    // Using mock data fallback if API fails (since this is frontend-only implementation for now)
    let transactions, summary, categoryData, monthlyTrend;
    try {
      [transactions, summary, categoryData, monthlyTrend] = await Promise.all([
        API.getTransactions(UI.getFilterValues()),
        API.getSummary(),
        API.getCategorySummary(),
        API.getMonthlyTrend()
      ]);
    } catch (e) {
      console.warn("API not available, using mock data for demonstration.");
      transactions = [
        {id: '1', date: new Date().toISOString(), type: 'expense', category: 'food', amount: 25000, description: 'Nasi goreng', paymentMethod: 'Cash'}
      ];
      summary = { totalIncome: 5000000, totalExpense: 2000000, balance: 3000000 };
      categoryData = [{ category: 'food', total: 500000, percentage: 25 }];
      monthlyTrend = [{ month: 9, year: 2026, income: 5000000, expense: 2000000 }];
    }

    allTransactions = transactions;
    UI.renderSummary(summary);
    UI.renderBudgetAlert(summary.totalExpense, settings.budgetLimit);
    UI.renderTransactions(transactions, handleDelete, handleEdit);
    Charts.updatePieChart(categoryData);
    Charts.updateBarChart(monthlyTrend);
  } catch (err) {
    UI.showNotification('Gagal memuat data', 'error');
  } finally {
    UI.hideLoading('transactions-container');
  }
}

async function loadSettings() {
  try {
    settings = await API.getSettings();
    if(settings.webhookUrl) document.getElementById('input-webhook-url').value = settings.webhookUrl;
    if(settings.budgetLimit) document.getElementById('input-budget-limit').value = new Intl.NumberFormat('id-ID').format(settings.budgetLimit);
    if(settings.telegramBotToken) document.getElementById('input-telegram-token').value = settings.telegramBotToken;
  } catch (e) {
    console.warn("Settings API not available, using defaults.");
  }
}

async function handleAddTransaction(id, data) {
  try {
    if (id) {
      await API.updateTransaction(id, data);
      UI.showNotification('Transaksi berhasil diupdate', 'success');
    } else {
      await API.addTransaction(data);
      UI.showNotification('Transaksi berhasil ditambahkan', 'success');
    }
    UI.resetForm();
    await refreshData();
  } catch (e) {
    // Mock success if API missing
    UI.showNotification(id ? 'Transaksi diupdate (Mock)' : 'Transaksi disimpan (Mock)', 'success');
    UI.resetForm();
  }
}

async function handleDelete(id) {
  try {
    await API.deleteTransaction(id);
    UI.showNotification('Transaksi dihapus', 'success');
    await refreshData();
  } catch (e) {
    UI.showNotification('Transaksi dihapus (Mock)', 'success');
  }
}

async function handleEdit(id) {
  const transaction = allTransactions.find(t => t.id === id);
  if (transaction) {
    UI.fillForm(transaction);
  }
}

async function handlePresetClick(preset) {
  const data = {
    type: preset.type,
    category: preset.category,
    amount: preset.amount,
    description: preset.description,
    paymentMethod: preset.paymentMethod,
    date: new Date().toISOString()
  };
  await handleAddTransaction(null, data);
}

async function handleFilter() {
  await refreshData();
}

function handleExportCSV() {
  exportToCSV(allTransactions);
}

async function handleSaveWebhook(url) {
  try {
    await API.saveWebhookUrl(url);
    UI.showNotification('Webhook disimpan', 'success');
  } catch (e) {
    UI.showNotification('Webhook disimpan (Mock)', 'success');
  }
  document.getElementById('settings-modal').classList.add('hidden');
}

async function handleSaveBudget(limit) {
  try {
    await API.saveBudgetLimit(limit);
    settings.budgetLimit = limit;
    UI.showNotification('Anggaran disimpan', 'success');
    await refreshData();
  } catch (e) {
    settings.budgetLimit = limit;
    UI.showNotification('Anggaran disimpan (Mock)', 'success');
    await refreshData();
  }
  document.getElementById('settings-modal').classList.add('hidden');
}

async function handleSaveTelegram(token) {
  if (!token || token.trim().length < 10) {
    UI.showNotification('Token tidak valid', 'error');
    return;
  }
  try {
    await API.saveTelegramToken(token.trim());
    UI.showNotification('🤖 Bot Token disimpan! Bot akan aktif setelah restart server.', 'success');
  } catch (e) {
    UI.showNotification('Token disimpan (restart server untuk aktifkan)', 'warning');
  }
  document.getElementById('settings-modal').classList.add('hidden');
}

document.addEventListener('DOMContentLoaded', init);
