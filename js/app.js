// app.js — 湖南高考志愿分析 · 主控制器

import { loadData, $, $$, formatNumber, getLevelClass, getLevelLabel } from './utils.js';
import { analyzeResults } from './predictor.js';
import { createScoreTrendChart, createRankTrendChart, destroyChart, destroyAllCharts } from './charts.js';

// ===== 应用状态 =====
const state = {
  score: 0,
  primarySubject: null,
  secondarySubjects: [],
  batch: 'undergrad',
  allData: null,
  analysisResult: null,
  compareList: [],
  currentDetail: null
};

// ===== 全局函数暴露（供内联onclick使用） =====
window._openDetail = null;
window._toggleCompare = null;
window._removeCompare = null;

// ===== 初始化 =====
document.addEventListener('DOMContentLoaded', async () => {
  initEventListeners();
  loadSavedState();
  checkFormValid();
  showStep('input');

  try {
    state.allData = {
      schools: await loadData('schools.json'),
      majors: await loadData('majors.json'),
      scores_2023: await loadData('scores_2023.json'),
      scores_2024: await loadData('scores_2024.json'),
      scores_2025: await loadData('scores_2025.json'),
      ranking_2023_physics: await loadData('ranking_2023_physics.json'),
      ranking_2023_history: await loadData('ranking_2023_history.json'),
      ranking_2024_physics: await loadData('ranking_2024_physics.json'),
      ranking_2024_history: await loadData('ranking_2024_history.json'),
      ranking_2025_physics: await loadData('ranking_2025_physics.json'),
      ranking_2025_history: await loadData('ranking_2025_history.json')
    };
    console.log('数据加载完成');
  } catch (err) {
    console.error('数据加载失败:', err);
    alert('数据加载失败，请检查网络连接后刷新页面');
  }
});

// ===== 事件绑定 =====
function initEventListeners() {
  // 分数输入
  const scoreInput = $('#score-input');
  if (scoreInput) {
    scoreInput.addEventListener('input', onScoreInput);
  }

  // 首选科目
  $$('.subject-option[data-subject]').forEach(el => {
    el.addEventListener('click', () => onPrimarySubjectSelect(el.dataset.subject));
  });

  // 再选科目
  $$('.secondary-subject-option').forEach(el => {
    el.addEventListener('click', () => onSecondarySubjectToggle(el.dataset.subject));
  });

  // 批次
  $$('.batch-option').forEach(el => {
    el.addEventListener('click', () => onBatchSelect(el.dataset.batch));
  });

  // 分析按钮
  const btnAnalyze = $('#btn-analyze');
  if (btnAnalyze) btnAnalyze.addEventListener('click', onAnalyze);

  // 详情关闭
  const detailClose = $('#detail-close');
  if (detailClose) detailClose.addEventListener('click', closeDetail);
  const detailOverlay = $('#detail-overlay');
  if (detailOverlay) detailOverlay.addEventListener('click', closeDetail);

  // 返回按钮
  const btnBackToInput = $('#btn-back-to-input');
  if (btnBackToInput) btnBackToInput.addEventListener('click', () => {
    showStep('input');
    closeDetail();
  });
  const btnBackFromCompare = $('#btn-back-from-compare');
  if (btnBackFromCompare) btnBackFromCompare.addEventListener('click', () => showStep('results'));

  // 对比按钮
  const btnCompareGo = $('#btn-compare-go');
  if (btnCompareGo) btnCompareGo.addEventListener('click', showCompare);
  const btnCompareClear = $('#btn-compare-clear');
  if (btnCompareClear) btnCompareClear.addEventListener('click', clearCompare);
}

// ===== 步骤切换 =====
function showStep(stepName) {
  ['input', 'results', 'compare'].forEach(name => {
    const el = $(`#step-${name}`);
    if (el) el.style.display = name === stepName ? 'block' : 'none';
  });
  if (stepName !== 'results') closeDetail();
}

// ===== 输入处理 =====
function onScoreInput(e) {
  const val = parseInt(e.target.value, 10);
  const field = e.target;
  field.classList.remove('error', 'success');
  const errEl = $('#score-error');
  if (e.target.value === '') {
    state.score = 0;
    if (errEl) errEl.textContent = '';
  } else if (isNaN(val) || val < 0 || val > 750) {
    field.classList.add('error');
    if (errEl) errEl.textContent = '请输入0-750之间的分数';
    state.score = 0;
  } else {
    field.classList.add('success');
    if (errEl) errEl.textContent = '';
    state.score = val;
  }
  saveState();
  checkFormValid();
}

function onPrimarySubjectSelect(subject) {
  state.primarySubject = subject;
  // 只选中首选科目组内的选项（通过 data-primary 属性区分）
  $$('.subject-option[data-primary]').forEach(el => {
    el.classList.toggle('selected', el.dataset.subject === subject);
  });
  saveState();
  checkFormValid();
}

function onSecondarySubjectToggle(subject) {
  const idx = state.secondarySubjects.indexOf(subject);
  if (idx >= 0) {
    state.secondarySubjects.splice(idx, 1);
  } else if (state.secondarySubjects.length < 2) {
    state.secondarySubjects.push(subject);
  }
  $$('.secondary-subject-option').forEach(el => {
    el.classList.toggle('selected', state.secondarySubjects.includes(el.dataset.subject));
  });
  saveState();
}

function onBatchSelect(batch) {
  state.batch = batch;
  $$('.batch-option').forEach(el => {
    el.classList.toggle('selected', el.dataset.batch === batch);
  });
  saveState();
}

function checkFormValid() {
  const valid = state.score > 0 && state.score <= 750 && state.primarySubject !== null;
  const btn = $('#btn-analyze');
  if (btn) btn.disabled = !valid;
}

// ===== 分析执行 =====
function onAnalyze() {
  if (!state.allData) {
    alert('数据尚未加载完成，请稍候');
    return;
  }

  showStep('results');
  closeDetail();

  // 显示加载状态
  const loadingEl = $('#results-loading');
  const contentEl = $('#results-content');
  if (loadingEl) loadingEl.style.display = 'block';
  if (contentEl) contentEl.style.display = 'none';

  // 使用setTimeout让loading渲染
  setTimeout(() => {
    try {
      const result = analyzeResults({
        score: state.score,
        primarySubject: state.primarySubject,
        batch: state.batch
      }, state.allData);

      state.analysisResult = result;
      renderResults(result);

      if (loadingEl) loadingEl.style.display = 'none';
      if (contentEl) contentEl.style.display = 'block';

      $('#step-results').scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      console.error('分析失败:', err);
      alert('分析过程中出现错误：' + err.message);
      showStep('input');
    }
  }, 100);
}

// ===== 渲染结果 =====
function renderResults(result) {
  // 位次显示
  const rankNum = $('#rank-display-number');
  if (rankNum) rankNum.textContent = formatNumber(result.studentRank);
  const rankScore = $('#rank-display-score');
  if (rankScore) rankScore.textContent = result.studentScore;
  const rankSubject = $('#rank-display-subject');
  if (rankSubject) rankSubject.textContent = result.primarySubject === 'physics' ? '物理类' : '历史类';

  // 渲染三栏
  renderColumn('rush', result.rushSchools);
  renderColumn('safe', result.safeSchools);
  renderColumn('guarantee', result.guaranteeSchools);
}

function renderColumn(level, schools) {
  const countEl = $(`#${level}-count`);
  if (countEl) countEl.textContent = `(${schools.length}所)`;

  const listEl = $(`#${level}-list`);
  if (!listEl) return;

  // 暴露全局函数
  window._openDetail = (schoolId) => {
    const result = state.analysisResult.results.find(r => r.school.id === schoolId);
    if (result) openDetail(result);
  };
  window._toggleCompare = (schoolId) => {
    const result = state.analysisResult.results.find(r => r.school.id === schoolId);
    if (result) toggleCompare(result);
  };

  if (schools.length === 0) {
    listEl.innerHTML = '<div style="text-align:center;color:var(--text-secondary);padding:24px;">暂无推荐院校</div>';
    return;
  }

  listEl.innerHTML = schools.map(s => {
    const inCompare = state.compareList.some(c => c.school.id === s.school.id);
    const probPercent = (s.probability * 100).toFixed(0);
    const probColor = level === 'rush' ? '#F59E0B' : level === 'safe' ? '#3B82F6' : '#10B981';

    return `
    <div class="card school-card ${level}" style="margin-bottom:12px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;">
        <div>
          <div class="school-name">${s.school.name}</div>
          <div class="school-location" style="margin-top:2px;">
            ${s.school.province} · ${s.school.city}
            <span class="tag ${getLevelClass(s.school.level)}" style="margin-left:4px;">${getLevelLabel(s.school.level)}</span>
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:22px;font-weight:700;color:${probColor};">${probPercent}%</div>
          <div style="font-size:11px;color:var(--text-secondary);">录取概率</div>
        </div>
      </div>

      <div style="display:flex;gap:24px;margin-top:14px;">
        <div class="stat-item">
          <div class="stat-value">${s.minScore2023 != null ? s.minScore2023 : '-'}</div>
          <div class="stat-label">2023最低分</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">${s.minScore2024 != null ? s.minScore2024 : '-'}</div>
          <div class="stat-label">2024最低分</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">${s.minScore2025 != null ? s.minScore2025 : '-'}</div>
          <div class="stat-label">2025最低分</div>
        </div>
      </div>
      <div style="display:flex;gap:24px;margin-top:8px;">
        <div class="stat-item">
          <div class="stat-value" style="color:var(--color-accent);">${s.predictedScore}</div>
          <div class="stat-label">2026预测分</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">${s.minRank2025 != null ? formatNumber(s.minRank2025) : '-'}</div>
          <div class="stat-label">2025最低位次</div>
        </div>
        <div class="stat-item" style="flex:1;"></div>
      </div>

      <div class="probability-bar" style="margin-top:12px;">
        <div class="probability-fill ${level}" style="width:${probPercent}%;"></div>
      </div>

      <div style="display:flex;gap:8px;margin-top:12px;">
        <button class="btn btn-sm btn-secondary" onclick="window._openDetail('${s.school.id}')">详情</button>
        <button class="btn btn-sm btn-secondary" onclick="window._toggleCompare('${s.school.id}')">
          ${inCompare ? '取消对比' : '对比'}
        </button>
      </div>
    </div>`;
  }).join('');
}

// ===== 详情面板 =====
function openDetail(schoolResult) {
  state.currentDetail = schoolResult;

  const nameEl = $('#detail-school-name');
  if (nameEl) nameEl.textContent = schoolResult.school.name;
  const predEl = $('#detail-predicted-score');
  if (predEl) predEl.textContent = schoolResult.predictedScore;
  const probEl = $('#detail-probability');
  if (probEl) probEl.textContent = (schoolResult.probability * 100).toFixed(0) + '%';

  // 渲染专业表
  renderMajorTable(schoolResult);

  // 打开面板
  const panel = $('#detail-panel');
  const overlay = $('#detail-overlay');
  if (panel) panel.classList.add('open');
  if (overlay) overlay.classList.add('open');
  document.body.style.overflow = 'hidden';

  // 延迟渲染图表
  setTimeout(() => {
    createScoreTrendChart('chart-score-trend', schoolResult);
    createRankTrendChart('chart-rank-trend', schoolResult);
  }, 150);
}

function renderMajorTable(schoolResult) {
  const s2025 = schoolResult.scores_2025;
  const tbody = $('#major-table-body');
  if (!tbody) return;

  if (!s2025 || !s2025.majors || s2025.majors.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary);padding:20px;">暂无专业数据</td></tr>';
    return;
  }

  tbody.innerHTML = s2025.majors.map(m => `
    <tr>
      <td><strong>${m.major_name}</strong></td>
      <td>${m.min_score}</td>
      <td>${formatNumber(m.min_rank)}</td>
      <td>${m.enrollment}</td>
      <td>${(m.subject_requirements || []).join('、') || '不限'}</td>
    </tr>
  `).join('');
}

function closeDetail() {
  const panel = $('#detail-panel');
  const overlay = $('#detail-overlay');
  if (panel) panel.classList.remove('open');
  if (overlay) overlay.classList.remove('open');
  document.body.style.overflow = '';
  destroyAllCharts();
}

// ===== 对比功能 =====
function toggleCompare(schoolResult) {
  const idx = state.compareList.findIndex(c => c.school.id === schoolResult.school.id);
  if (idx >= 0) {
    state.compareList.splice(idx, 1);
  } else if (state.compareList.length < 4) {
    state.compareList.push(schoolResult);
  }
  updateCompareBar();
  renderResults(state.analysisResult);
}

function updateCompareBar() {
  const bar = $('#compare-bar');
  const list = $('#compare-list');
  if (!bar || !list) return;

  if (state.compareList.length === 0) {
    bar.classList.remove('active');
    return;
  }

  bar.classList.add('active');

  window._removeCompare = (i) => {
    state.compareList.splice(i, 1);
    updateCompareBar();
    renderResults(state.analysisResult);
  };

  list.innerHTML = state.compareList.map((s, i) => `
    <span class="compare-chip">
      ${s.school.name}
      <span class="remove-chip" onclick="window._removeCompare(${i})">&times;</span>
    </span>
  `).join('');
}

function clearCompare() {
  state.compareList = [];
  updateCompareBar();
  if (state.analysisResult) renderResults(state.analysisResult);
}

function showCompare() {
  if (state.compareList.length < 2) return;
  showStep('compare');
  renderCompareTable();
}

function renderCompareTable() {
  const thead = $('#compare-thead');
  const tbody = $('#compare-table-body');

  if (!thead || !tbody) return;

  // 表头
  thead.innerHTML = `
    <tr>
      <th style="min-width:120px;">对比项</th>
      ${state.compareList.map(s => `<th>${s.school.name}</th>`).join('')}
    </tr>
  `;

  // 对比行
  const rows = [
    { label: '所在地', get: s => s.school.province + ' · ' + s.school.city },
    { label: '层次', get: s => getLevelLabel(s.school.level) },
    { label: '2025最低分', get: s => s.minScore2025 != null ? s.minScore2025 : '-' },
    { label: '2025最低位次', get: s => s.minRank2025 != null ? formatNumber(s.minRank2025) : '-' },
    { label: '2026预测分', get: s => s.predictedScore },
    { label: '2026预测位次', get: s => formatNumber(s.predictedRank) },
    { label: '录取概率', get: s => (s.probability * 100).toFixed(0) + '%' }
  ];

  tbody.innerHTML = rows.map(row => `
    <tr>
      <td>${row.label}</td>
      ${state.compareList.map(s => `<td>${row.get(s)}</td>`).join('')}
    </tr>
  `).join('');
}

// ===== 本地存储 =====
function saveState() {
  try {
    localStorage.setItem('gaokao_state', JSON.stringify({
      score: state.score,
      primarySubject: state.primarySubject,
      secondarySubjects: state.secondarySubjects,
      batch: state.batch
    }));
  } catch (e) { /* ignore */ }
}

function loadSavedState() {
  try {
    const saved = JSON.parse(localStorage.getItem('gaokao_state'));
    if (saved) {
      const scoreInput = $('#score-input');
      if (saved.score && scoreInput) {
        scoreInput.value = saved.score;
        state.score = saved.score;
      }
      if (saved.primarySubject) {
        onPrimarySubjectSelect(saved.primarySubject);
      }
      if (saved.secondarySubjects) {
        saved.secondarySubjects.forEach(s => onSecondarySubjectToggle(s));
      }
      if (saved.batch) {
        onBatchSelect(saved.batch);
      }
    }
  } catch (e) { /* ignore */ }
}
