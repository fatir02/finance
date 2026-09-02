export const CATEGORIES = [
  { id: 'food', name: 'Makanan & Minuman', icon: '🍔', color: '#FF6384' },
  { id: 'transport', name: 'Transportasi', icon: '🚗', color: '#36A2EB' },
  { id: 'shopping', name: 'Belanja', icon: '🛒', color: '#FFCE56' },
  { id: 'bills', name: 'Tagihan & Utilitas', icon: '💡', color: '#4BC0C0' },
  { id: 'entertainment', name: 'Hiburan', icon: '🎬', color: '#9966FF' },
  { id: 'health', name: 'Kesehatan', icon: '🏥', color: '#FF9F40' },
  { id: 'education', name: 'Pendidikan', icon: '📚', color: '#C9CBCF' },
  { id: 'salary', name: 'Gaji', icon: '💰', color: '#2ECC71' },
  { id: 'freelance', name: 'Freelance', icon: '💻', color: '#3498DB' },
  { id: 'investment', name: 'Investasi', icon: '📈', color: '#E74C3C' },
  { id: 'gift', name: 'Hadiah', icon: '🎁', color: '#E91E63' },
  { id: 'other', name: 'Lainnya', icon: '📌', color: '#95A5A6' }
];

const KEYWORD_MAP = {
  food: ['makan', 'kopi', 'starbucks', 'kenangan', 'janji jiwa', 'nasi', 'ayam', 'bakso', 'mie', 'sate', 'gopay food', 'grabfood', 'shopeefood', 'warteg', 'kantin', 'resto', 'cafe', 'minuman', 'snack', 'roti', 'indomie', 'pizza', 'burger', 'sushi', 'mcd', 'kfc'],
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

export function suggestCategory(description) {
  if (!description) return 'other';
  const lowerDesc = description.toLowerCase();
  for (const [catId, keywords] of Object.entries(KEYWORD_MAP)) {
    for (const keyword of keywords) {
      if (lowerDesc.includes(keyword)) {
        return catId;
      }
    }
  }
  return 'other';
}

export function getCategoryById(id) {
  return CATEGORIES.find(c => c.id === id) || CATEGORIES.find(c => c.id === 'other');
}

export function getCategoryColor(id) {
  return getCategoryById(id).color;
}

export function getCategoryIcon(id) {
  return getCategoryById(id).icon;
}

export function getIncomeCategories() {
  return CATEGORIES.filter(c => ['salary', 'freelance', 'investment', 'gift', 'other'].includes(c.id));
}

export function getExpenseCategories() {
  return CATEGORIES.filter(c => ['food', 'transport', 'shopping', 'bills', 'entertainment', 'health', 'education', 'other'].includes(c.id));
}
