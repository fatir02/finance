import { formatRupiah, formatDateTime, formatDateForInput, getCurrentDateTime } from './formatter.js';
import { CATEGORIES, getCategoryById, getCategoryIcon, getIncomeCategories, getExpenseCategories, suggestCategory } from './categories.js';

let currentOnDelete = null;
let currentOnEdit = null;

function animateValueChange(elementId, newValueStr, isPositive) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = newValueStr;
  el.classList.add('fade-in');
  setTimeout(() => el.classList.remove('fade-in'), 300);
}

export function renderSummary(data) {
  const balEl = document.getElementById('balance-value');
  if (balEl) {
    balEl.textContent = formatRupiah(data.balance);
    if (data.balance >= 0) {
      balEl.classList.remove('text-red-500');
      balEl.classList.add('text-green-500');
    } else {
      balEl.classList.remove('text-green-500');
      balEl.classList.add('text-red-500');
    }
  }
  
  animateValueChange('income-value', formatRupiah(data.totalIncome), true);
  animateValueChange('expense-value', formatRupiah(data.totalExpense), false);
}

export function renderBudgetAlert(totalExpense, budgetLimit) {
  const container = document.getElementById('budget-bar-container');
  const bar = document.getElementById('budget-bar');
  const text = document.getElementById('budget-text');
  if (!container || !bar || !text) return;

  const limit = budgetLimit || 0;
  if (limit === 0) {
    container.style.display = 'none';
    return;
  }
  container.style.display = 'block';

  let percentage = (totalExpense / limit) * 100;
  if (percentage > 100) percentage = 100;

  bar.style.width = `${percentage}%`;
  
  bar.className = 'h-full rounded-full transition-all duration-500';
  if (percentage < 60) {
    bar.classList.add('bg-green-500');
  } else if (percentage < 85) {
    bar.classList.add('bg-yellow-500');
  } else {
    bar.classList.add('bg-red-500');
  }

  text.textContent = `Anggaran Bulanan: ${formatRupiah(totalExpense)} / ${formatRupiah(limit)} (${percentage.toFixed(1)}%)`;
}

export function renderTransactions(transactions, onDelete, onEdit) {
  const tbody = document.getElementById('transactions-tbody');
  if (!tbody) return;
  
  currentOnDelete = onDelete;
  currentOnEdit = onEdit;

  if (!transactions || transactions.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center py-8 text-gray-500 dark:text-gray-400">Belum ada transaksi. Mulai catat keuanganmu! 📝</td></tr>`;
    return;
  }

  tbody.innerHTML = transactions.map((t, i) => {
    const cat = getCategoryById(t.category);
    const isIncome = t.type === 'income';
    const amountColor = isIncome ? 'text-green-500' : 'text-red-500';
    const sign = isIncome ? '+' : '-';

    return `
      <tr class="border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
        <td class="px-4 py-3 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">${formatDateTime(t.date)}</td>
        <td class="px-4 py-3 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">${isIncome ? 'Pemasukan' : 'Pengeluaran'}</td>
        <td class="px-4 py-3 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
          <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium" style="background-color: ${cat.color}20; color: ${cat.color}">
            ${cat.icon} ${cat.name}
          </span>
        </td>
        <td class="px-4 py-3 whitespace-nowrap text-sm font-semibold ${amountColor}">${sign}${formatRupiah(t.amount)}</td>
        <td class="px-4 py-3 text-sm text-gray-900 dark:text-gray-100">${t.description || '-'}</td>
        <td class="px-4 py-3 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">${t.paymentMethod || '-'}</td>
        <td class="px-4 py-3 whitespace-nowrap text-sm font-medium">
          <button onclick="window._handleEdit('${t.id}')" class="text-blue-600 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300 mr-3">Edit</button>
          <button onclick="window._handleDelete('${t.id}')" class="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300">Hapus</button>
        </td>
      </tr>
    `;
  }).join('');
}

// Global exposure for inline event handlers
window._handleDelete = (id) => {
  if (confirm('Yakin ingin menghapus transaksi ini?') && currentOnDelete) {
    currentOnDelete(id);
  }
};
window._handleEdit = (id) => {
  if (currentOnEdit) currentOnEdit(id);
};

export function populateCategoryDropdown(type) {
  const select = document.getElementById('input-category');
  const filterSelect = document.getElementById('filter-category');
  if (!select) return;

  const categories = type === 'income' ? getIncomeCategories() : getExpenseCategories();
  const optionsHtml = categories.map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('');
  select.innerHTML = optionsHtml;

  if (filterSelect && filterSelect.options.length <= 1) {
    filterSelect.innerHTML = `<option value="">Semua Kategori</option>` + CATEGORIES.map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('');
  }
}

export function setupForm(onSubmit) {
  const form = document.getElementById('transaction-form');
  const inputType = document.getElementById('input-type');
  const inputAmount = document.getElementById('input-amount');
  const inputDesc = document.getElementById('input-description');
  const inputDate = document.getElementById('input-date');
  const btnCancel = document.getElementById('btn-cancel-edit');
  
  if (!form) return;

  // Defaults
  if (inputDate) inputDate.value = getCurrentDateTime();
  populateCategoryDropdown('expense');

  // Type change
  if (inputType) {
    inputType.addEventListener('change', (e) => {
      populateCategoryDropdown(e.target.value);
    });
  }

  // Auto categorize
  if (inputDesc) {
    inputDesc.addEventListener('input', (e) => {
      const type = inputType.value;
      if (type === 'expense') {
        const catId = suggestCategory(e.target.value);
        const catSelect = document.getElementById('input-category');
        if (catSelect && catId !== 'other') {
          catSelect.value = catId;
        }
      }
    });
  }

  // Rupiah formatting on type
  if (inputAmount) {
    inputAmount.addEventListener('input', (e) => {
      let val = e.target.value.replace(/[^0-9]/g, '');
      if (val) {
        e.target.value = new Intl.NumberFormat('id-ID').format(val);
      } else {
        e.target.value = '';
      }
    });
  }

  // Submit
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = document.getElementById('input-edit-id').value;
    const amountRaw = inputAmount.value.replace(/[^0-9]/g, '');
    const data = {
      type: inputType.value,
      category: document.getElementById('input-category').value,
      amount: parseInt(amountRaw, 10),
      description: inputDesc.value,
      date: new Date(document.getElementById('input-date').value).toISOString(),
      paymentMethod: document.getElementById('input-payment').value
    };
    if (onSubmit) onSubmit(id, data);
  });

  if (btnCancel) {
    btnCancel.addEventListener('click', resetForm);
  }
}

export function resetForm() {
  const form = document.getElementById('transaction-form');
  if (!form) return;
  form.reset();
  document.getElementById('input-edit-id').value = '';
  document.getElementById('input-date').value = getCurrentDateTime();
  document.getElementById('btn-cancel-edit').classList.add('hidden');
  document.getElementById('btn-submit').textContent = '💾 Simpan Transaksi';
  populateCategoryDropdown('expense');
}

export function fillForm(transaction) {
  document.getElementById('input-edit-id').value = transaction.id;
  document.getElementById('input-type').value = transaction.type;
  populateCategoryDropdown(transaction.type);
  document.getElementById('input-category').value = transaction.category;
  document.getElementById('input-amount').value = new Intl.NumberFormat('id-ID').format(transaction.amount);
  document.getElementById('input-description').value = transaction.description || '';
  document.getElementById('input-date').value = formatDateForInput(transaction.date);
  if (transaction.paymentMethod) {
    document.getElementById('input-payment').value = transaction.paymentMethod;
  }
  
  document.getElementById('btn-cancel-edit').classList.remove('hidden');
  document.getElementById('btn-submit').textContent = '💾 Update Transaksi';
  document.getElementById('transaction-form').scrollIntoView({ behavior: 'smooth' });
}

export function renderPresets(presets, onPresetClick) {
  const container = document.getElementById('presets-container');
  if (!container || !presets) return;

  container.innerHTML = presets.map((p, i) => `
    <button class="preset-btn px-4 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-full text-sm font-medium hover:bg-blue-50 dark:hover:bg-blue-900 transition-colors shadow-sm" data-index="${i}">
      ${p.label}
    </button>
  `).join('');

  container.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = btn.getAttribute('data-index');
      if (onPresetClick) onPresetClick(presets[idx]);
    });
  });
}

export function showNotification(message, type = 'success') {
  const toast = document.createElement('div');
  const colors = {
    success: 'bg-green-500',
    error: 'bg-red-500',
    warning: 'bg-yellow-500'
  };
  
  toast.className = `notification fixed top-20 right-4 ${colors[type]} text-white px-6 py-3 rounded-lg shadow-xl z-50 flex items-center space-x-2`;
  toast.innerHTML = `
    <span>${type === 'success' ? '✅' : type === 'error' ? '❌' : '⚠️'}</span>
    <span>${message}</span>
  `;
  
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

export function setupThemeToggle() {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const html = document.documentElement;
    html.classList.toggle('dark');
    const isDark = html.classList.contains('dark');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    btn.innerHTML = isDark ? '☀️' : '🌙';
  });
}

export function loadTheme() {
  const html = document.documentElement;
  const saved = localStorage.getItem('theme');
  const btn = document.getElementById('theme-toggle');
  let isDark = true;
  
  if (saved === 'light') {
    isDark = false;
    html.classList.remove('dark');
  } else {
    html.classList.add('dark');
  }
  
  if (btn) btn.innerHTML = isDark ? '☀️' : '🌙';
}

export function getFilterValues() {
  return {
    startDate: document.getElementById('filter-start')?.value,
    endDate: document.getElementById('filter-end')?.value,
    category: document.getElementById('filter-category')?.value,
    type: document.getElementById('filter-type')?.value
  };
}

export function setupSettingsModal(onSaveWebhook, onSaveBudget, onSaveTelegram) {
  const modal = document.getElementById('settings-modal');
  const btnOpen = document.getElementById('btn-settings');
  const btnClose = document.getElementById('btn-close-settings');
  
  if (btnOpen) btnOpen.addEventListener('click', () => modal.classList.remove('hidden'));
  if (btnClose) btnClose.addEventListener('click', () => modal.classList.add('hidden'));
  
  // Close on backdrop click
  modal?.addEventListener('click', (e) => {
    if (e.target === modal || e.target.classList.contains('backdrop-blur-sm')) {
      modal.classList.add('hidden');
    }
  });
  
  document.getElementById('btn-save-webhook')?.addEventListener('click', () => {
    if (onSaveWebhook) onSaveWebhook(document.getElementById('input-webhook-url').value);
  });
  
  document.getElementById('btn-save-budget')?.addEventListener('click', () => {
    if (onSaveBudget) {
      const val = document.getElementById('input-budget-limit').value.replace(/[^0-9]/g, '');
      onSaveBudget(parseInt(val, 10));
    }
  });

  document.getElementById('btn-save-telegram')?.addEventListener('click', () => {
    if (onSaveTelegram) onSaveTelegram(document.getElementById('input-telegram-token').value);
  });

  const budgetInput = document.getElementById('input-budget-limit');
  if (budgetInput) {
    budgetInput.addEventListener('input', (e) => {
      let val = e.target.value.replace(/[^0-9]/g, '');
      if (val) e.target.value = new Intl.NumberFormat('id-ID').format(val);
    });
  }
}

export function showLoading(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  // simplistic implementation for example
  container.style.opacity = '0.5';
  container.style.pointerEvents = 'none';
}

export function hideLoading(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.style.opacity = '1';
  container.style.pointerEvents = 'auto';
}
