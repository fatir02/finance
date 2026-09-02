export function formatRupiah(number) {
  if (isNaN(number)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(number).replace('IDR', 'Rp');
}

export function parseRupiah(str) {
  if (!str) return 0;
  return parseInt(str.replace(/[^0-9]/g, ''), 10) || 0;
}

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export function getMonthName(monthIndex) {
  return MONTHS[monthIndex];
}

export function formatDate(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  const day = String(date.getDate()).padStart(2, '0');
  const month = getMonthName(date.getMonth()).substring(0, 3);
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
}

export function formatDateTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  return `${formatDate(isoString)}, ${time}`;
}

export function formatDateForInput(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  const offset = date.getTimezoneOffset() * 60000;
  const localISOTime = (new Date(date.getTime() - offset)).toISOString().slice(0, 16);
  return localISOTime;
}

export function getCurrentDateTime() {
  const date = new Date();
  const offset = date.getTimezoneOffset() * 60000;
  const localISOTime = (new Date(date.getTime() - offset)).toISOString().slice(0, 16);
  return localISOTime;
}

export function formatCompact(number) {
  if (isNaN(number)) return '0';
  if (number >= 1000000) {
    return (number / 1000000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + 'jt';
  }
  if (number >= 1000) {
    return (number / 1000).toLocaleString('id-ID', { maximumFractionDigits: 0 }) + 'rb';
  }
  return number.toString();
}
