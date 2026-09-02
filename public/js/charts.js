import { getCategoryById } from './categories.js';
import { formatRupiah, getMonthName } from './formatter.js';

let pieChart = null;
let barChart = null;

function getTextColor() {
  return document.documentElement.classList.contains('dark') ? '#e2e8f0' : '#1e293b';
}

function getGridColor() {
  return document.documentElement.classList.contains('dark') ? '#334155' : '#e2e8f0';
}

export function initCharts() {
  const pieCtx = document.getElementById('pieChart');
  const barCtx = document.getElementById('barChart');
  if (!pieCtx || !barCtx) return;

  Chart.defaults.color = getTextColor();
  Chart.defaults.font.family = "'Inter', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

  pieChart = new Chart(pieCtx, {
    type: 'doughnut',
    data: { labels: [], datasets: [{ data: [], backgroundColor: [] }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'right' },
        tooltip: {
          callbacks: {
            label: function(context) {
              const label = context.label || '';
              const value = context.raw || 0;
              return `${label}: ${formatRupiah(value)}`;
            }
          }
        }
      }
    }
  });

  barChart = new Chart(barCtx, {
    type: 'bar',
    data: { labels: [], datasets: [] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: true,
          grid: { color: getGridColor() },
          ticks: {
            callback: function(value) {
              if (value === 0) return '0';
              return value >= 1000000 ? (value / 1000000) + 'jt' : (value / 1000) + 'rb';
            }
          }
        },
        x: { grid: { display: false } }
      },
      plugins: {
        tooltip: {
          callbacks: {
            label: function(context) {
              return `${context.dataset.label}: ${formatRupiah(context.raw)}`;
            }
          }
        }
      }
    }
  });

  // Watch for theme changes
  const observer = new MutationObserver(() => {
    const textColor = getTextColor();
    const gridColor = getGridColor();
    Chart.defaults.color = textColor;
    if (barChart) {
      barChart.options.scales.y.grid.color = gridColor;
      barChart.update();
    }
    if (pieChart) pieChart.update();
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
}

export function updatePieChart(categoryData) {
  if (!pieChart || !categoryData) return;
  const labels = [];
  const data = [];
  const backgroundColor = [];

  categoryData.forEach(item => {
    const cat = getCategoryById(item.category);
    labels.push(`${cat.icon} ${cat.name} (${item.percentage}%)`);
    data.push(item.total);
    backgroundColor.push(cat.color);
  });

  pieChart.data.labels = labels;
  pieChart.data.datasets[0].data = data;
  pieChart.data.datasets[0].backgroundColor = backgroundColor;
  pieChart.update();
}

export function updateBarChart(monthlyData) {
  if (!barChart || !monthlyData) return;
  const labels = [];
  const incomeData = [];
  const expenseData = [];

  monthlyData.forEach(item => {
    labels.push(`${getMonthName(item.month - 1)} ${item.year}`);
    incomeData.push(item.income);
    expenseData.push(item.expense);
  });

  barChart.data.labels = labels;
  barChart.data.datasets = [
    { label: 'Pemasukan', data: incomeData, backgroundColor: '#2ECC71', borderRadius: 4 },
    { label: 'Pengeluaran', data: expenseData, backgroundColor: '#E74C3C', borderRadius: 4 }
  ];
  barChart.update();
}

export function destroyCharts() {
  if (pieChart) pieChart.destroy();
  if (barChart) barChart.destroy();
}
