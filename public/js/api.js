const BASE = '/api';

async function fetchJSON(url, options = {}) {
  try {
    const response = await fetch(url, options);
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.message || `HTTP error! status: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error(`API Error (${url}):`, error);
    throw error;
  }
}

export async function getTransactions(filters = {}) {
  const params = new URLSearchParams(filters).toString();
  const query = params ? `?${params}` : '';
  return await fetchJSON(`${BASE}/transactions${query}`);
}

export async function addTransaction(data) {
  return await fetchJSON(`${BASE}/transactions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
}

export async function updateTransaction(id, data) {
  return await fetchJSON(`${BASE}/transactions/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
}

export async function deleteTransaction(id) {
  return await fetchJSON(`${BASE}/transactions/${id}`, {
    method: 'DELETE'
  });
}

export async function getSummary(month, year) {
  const params = new URLSearchParams();
  if (month) params.append('month', month);
  if (year) params.append('year', year);
  const query = params.toString() ? `?${params.toString()}` : '';
  return await fetchJSON(`${BASE}/summary${query}`);
}

export async function getCategorySummary(month, year) {
  const params = new URLSearchParams();
  if (month) params.append('month', month);
  if (year) params.append('year', year);
  const query = params.toString() ? `?${params.toString()}` : '';
  return await fetchJSON(`${BASE}/summary/by-category${query}`);
}

export async function getMonthlyTrend() {
  return await fetchJSON(`${BASE}/summary/monthly-trend`);
}

export async function getSettings() {
  return await fetchJSON(`${BASE}/settings`);
}

export async function saveWebhookUrl(webhookUrl) {
  return await fetchJSON(`${BASE}/settings/sheets-webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ webhookUrl })
  });
}

export async function saveBudgetLimit(limit) {
  return await fetchJSON(`${BASE}/settings/budget`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ limit })
  });
}

export async function exportCSV() {
  try {
    const response = await fetch(`${BASE}/export/csv`);
    if (!response.ok) throw new Error('Export failed');
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transactions_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  } catch (error) {
    console.error('Export CSV Error:', error);
    throw error;
  }
}

export async function saveTelegramToken(telegramBotToken) {
  return await fetchJSON(`${BASE}/settings/telegram-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ telegramBotToken })
  });
}
