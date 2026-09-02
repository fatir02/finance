import { formatDate, formatRupiah } from './formatter.js';
import { getCategoryById } from './categories.js';

export function exportToCSV(transactions, filename = 'transactions.csv') {
  if (!transactions || transactions.length === 0) {
    alert('Tidak ada data untuk dieksport.');
    return;
  }

  const headers = ['No', 'Tanggal', 'Jenis', 'Kategori', 'Nominal', 'Deskripsi', 'Metode Pembayaran'];
  const rows = transactions.map((t, index) => {
    const cat = getCategoryById(t.category);
    return [
      index + 1,
      formatDate(t.date),
      t.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
      cat.name,
      t.amount,
      `"${(t.description || '').replace(/"/g, '""')}"`,
      t.paymentMethod || '-'
    ];
  });

  const csvContent = [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
  const BOM = '\uFEFF';
  const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
  
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportToJSON(transactions, filename = 'transactions.json') {
  if (!transactions || transactions.length === 0) return;
  const blob = new Blob([JSON.stringify(transactions, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
