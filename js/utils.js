// utils.js — 数据加载与工具函数

const dataCache = {};

/**
 * 加载JSON数据文件
 */
export async function loadData(filename) {
  if (dataCache[filename]) return dataCache[filename];
  const response = await fetch(`data/${filename}`);
  if (!response.ok) throw new Error(`加载数据失败: ${filename} (${response.status})`);
  const data = await response.json();
  dataCache[filename] = data;
  return data;
}

/**
 * 预加载所有核心数据
 */
export async function preloadAllData() {
  const files = [
    'schools.json', 'majors.json',
    'scores_2023.json', 'scores_2024.json', 'scores_2025.json',
    'ranking_2023_physics.json', 'ranking_2023_history.json',
    'ranking_2024_physics.json', 'ranking_2024_history.json',
    'ranking_2025_physics.json', 'ranking_2025_history.json'
  ];
  return Promise.all(files.map(f => loadData(f)));
}

/**
 * 格式化数字（加千分位）
 */
export function formatNumber(n) {
  if (n == null || isNaN(n)) return '-';
  return n.toLocaleString('zh-CN');
}

/**
 * 院校层级标签CSS类名
 */
export function getLevelClass(level) {
  const map = { '985': 'tag-985', '211': 'tag-211', '双一流': 'tag-shuangyiliu', '普通': 'tag-normal', '民办': 'tag-minban' };
  return map[level] || 'tag-normal';
}

/**
 * 院校层级中文名
 */
export function getLevelLabel(level) {
  return level || '普通本科';
}

/**
 * 防抖
 */
export function debounce(fn, delay = 300) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

/**
 * DOM选择器
 */
export function $(selector, parent = document) {
  return parent.querySelector(selector);
}

export function $$(selector, parent = document) {
  return Array.from(parent.querySelectorAll(selector));
}
