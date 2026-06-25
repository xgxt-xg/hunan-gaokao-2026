// charts.js — Chart.js 图表封装

let chartInstances = {};

export function destroyChart(key) {
  if (chartInstances[key]) {
    chartInstances[key].destroy();
    delete chartInstances[key];
  }
}

export function destroyAllCharts() {
  Object.keys(chartInstances).forEach(key => {
    chartInstances[key].destroy();
  });
  chartInstances = {};
}

/**
 * 录取分数趋势折线图
 */
export function createScoreTrendChart(canvasId, schoolResult) {
  destroyChart(canvasId);

  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const years = ['2023', '2024', '2025', '2026(预测)'];
  const actualScores = [];
  const { scores_2023, scores_2024, scores_2025 } = schoolResult;

  const getMinScore = (sd) => {
    if (!sd || !sd.majors || sd.majors.length === 0) return null;
    return Math.min(...sd.majors.map(m => m.min_score));
  };

  actualScores.push(getMinScore(scores_2023));
  actualScores.push(getMinScore(scores_2024));
  actualScores.push(getMinScore(scores_2025));

  const allKnown = actualScores.filter(Boolean);
  const yMin = Math.min(...allKnown, schoolResult.predictedScore) - 20;
  const yMax = Math.max(...allKnown, schoolResult.predictedScore) + 10;

  const ctx = canvas.getContext('2d');
  chartInstances[canvasId] = new Chart(ctx, {
    type: 'line',
    data: {
      labels: years,
      datasets: [
        {
          label: '最低录取分',
          data: [...actualScores, null],
          borderColor: '#3B82F6',
          backgroundColor: 'rgba(59, 130, 246, 0.08)',
          fill: true,
          tension: 0.3,
          pointRadius: 5,
          pointBackgroundColor: '#3B82F6'
        },
        {
          label: '2026预测',
          data: [null, null, null, schoolResult.predictedScore],
          borderColor: '#F59E0B',
          borderDash: [6, 4],
          pointRadius: 6,
          pointBackgroundColor: '#F59E0B',
          pointBorderColor: '#F59E0B'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom' },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y} 分`
          }
        }
      },
      scales: {
        y: {
          min: yMin,
          max: yMax,
          ticks: { callback: (v) => v + '分' }
        }
      }
    }
  });
}

/**
 * 位次趋势柱状图
 */
export function createRankTrendChart(canvasId, schoolResult) {
  destroyChart(canvasId);

  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const years = ['2023', '2024', '2025', '2026(预测)'];
  const actualRanks = [];

  const getMinRank = (sd) => {
    if (!sd || !sd.majors || sd.majors.length === 0) return null;
    return Math.min(...sd.majors.map(m => m.min_rank));
  };

  actualRanks.push(getMinRank(schoolResult.scores_2023));
  actualRanks.push(getMinRank(schoolResult.scores_2024));
  actualRanks.push(getMinRank(schoolResult.scores_2025));

  const ctx = canvas.getContext('2d');
  chartInstances[canvasId] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: years,
      datasets: [
        {
          label: '最低录取位次',
          data: [...actualRanks, null],
          backgroundColor: '#3B82F6',
          borderRadius: 4
        },
        {
          label: '2026预测位次',
          data: [null, null, null, schoolResult.predictedRank],
          backgroundColor: '#F59E0B',
          borderRadius: 4
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom' },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const val = ctx.parsed.y;
              return `${ctx.dataset.label}: ${val >= 10000 ? (val / 10000).toFixed(1) + '万' : val}`;
            }
          }
        }
      },
      scales: {
        y: {
          reverse: true,
          ticks: {
            callback: (v) => v >= 10000 ? (v / 10000).toFixed(1) + '万' : v
          }
        }
      }
    }
  });
}
