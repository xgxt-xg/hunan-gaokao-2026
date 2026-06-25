// predictor.js — 位次预测与冲稳保分级算法

/**
 * 根据分数查询一分一段表获取位次
 */
export function scoreToRank(score, rankingData) {
  const segments = rankingData.segments;
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].score === score) return segments[i].cumulative_count;
  }
  for (let i = 0; i < segments.length - 1; i++) {
    const high = segments[i];
    const low = segments[i + 1];
    if (score < high.score && score > low.score) {
      const ratio = (high.score - score) / (high.score - low.score);
      return Math.round(high.cumulative_count + ratio * (low.cumulative_count - high.cumulative_count));
    }
  }
  if (score > segments[0].score) return segments[0].cumulative_count;
  return segments[segments.length - 1].cumulative_count;
}

/**
 * 根据位次反查分数
 */
export function rankToScore(rank, rankingData) {
  const segments = rankingData.segments;
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].cumulative_count >= rank) {
      if (i === 0) return segments[i].score;
      const low = segments[i];
      const high = segments[i - 1];
      const ratio = (rank - high.cumulative_count) / (low.cumulative_count - high.cumulative_count);
      return Math.round(high.score - ratio * (high.score - low.score));
    }
  }
  return segments[segments.length - 1].score;
}

/**
 * 预测2026年录取位次（三年加权平均）
 * 权重：2025年50%，2024年30%，2023年20%
 */
export function predictRank(rank2023, rank2024, rank2025) {
  return Math.round(rank2025 * 0.5 + rank2024 * 0.3 + rank2023 * 0.2);
}

/**
 * Sigmoid概率估算
 * @param {number} studentRank - 考生位次
 * @param {number} predictedRank - 预测录取位次
 * @param {number} k - 灵敏度参数（0.40 适配真实湖南排名分布）
 */
export function calcProbability(studentRank, predictedRank, k = 0.40) {
  const x = (studentRank - predictedRank) / predictedRank * (1 / k);
  return 1 / (1 + Math.exp(x));
}

/**
 * 确定冲稳保档位（放宽阈值，让更多院校可见）
 */
export function getProbabilityLevel(probability) {
  if (probability < 0.10) return 'none';   // 低于10%不展示
  if (probability < 0.50) return 'rush';
  if (probability < 0.80) return 'safe';
  return 'guarantee';
}

/**
 * 主分析函数
 */
export function analyzeResults(options, allData) {
  const { score, primarySubject, batch } = options;
  const {
    schools: schoolsData,
    scores_2023, scores_2024, scores_2025,
    ranking_2023_physics, ranking_2024_physics, ranking_2025_physics,
    ranking_2023_history, ranking_2024_history, ranking_2025_history
  } = allData;

  // 根据首选科目选择三年的一分一段表
  const rankingData2023 = primarySubject === 'physics' ? ranking_2023_physics : ranking_2023_history;
  const rankingData2024 = primarySubject === 'physics' ? ranking_2024_physics : ranking_2024_history;
  const rankingData2025 = primarySubject === 'physics' ? ranking_2025_physics : ranking_2025_history;

  if (!rankingData2025) throw new Error(`找不到${primarySubject}的一分一段表`);

  // 用2025年一分一段表做分数↔位次转换（最接近2026年）
  const studentRank = scoreToRank(score, rankingData2025);

  // 构建历年录取数据索引
  const scoresByYear = {
    2023: buildSchoolScoresIndex(scores_2023, primarySubject, batch),
    2024: buildSchoolScoresIndex(scores_2024, primarySubject, batch),
    2025: buildSchoolScoresIndex(scores_2025, primarySubject, batch)
  };

  // 分析每所学校
  const results = [];
  for (const school of schoolsData.schools) {
    const sid = school.id;
    const s2023 = scoresByYear[2023][sid];
    const s2024 = scoresByYear[2024][sid];
    const s2025 = scoresByYear[2025][sid];

    // 至少需要一年有数据
    if (!s2025 && !s2024 && !s2023) continue;

    // 每年取该校最低录取位次
    const r2023 = s2023 ? Math.min(...s2023.majors.map(m => m.min_rank)) : null;
    const r2024 = s2024 ? Math.min(...s2024.majors.map(m => m.min_rank)) : null;
    const r2025 = s2025 ? Math.min(...s2025.majors.map(m => m.min_rank)) : null;

    // 缺失年份用已有数据的平均值填充
    const ranks = [r2023, r2024, r2025].filter(r => r !== null);
    if (ranks.length === 0) continue;
    const avgRank = Math.round(ranks.reduce((a, b) => a + b, 0) / ranks.length);

    const predRank = predictRank(
      r2023 || avgRank,
      r2024 || avgRank,
      r2025 || avgRank
    );

    // 用2025年一分一段表反查预测分数
    const predScore = rankToScore(predRank, rankingData2025);
    const probability = calcProbability(studentRank, predRank);
    const level = getProbabilityLevel(probability);

    // 各年份最低分数（用于图表展示）
    const minScore2023 = s2023 ? Math.min(...s2023.majors.map(m => m.min_score)) : null;
    const minScore2024 = s2024 ? Math.min(...s2024.majors.map(m => m.min_score)) : null;
    const minScore2025 = s2025 ? Math.min(...s2025.majors.map(m => m.min_score)) : null;
    const minRank2025 = r2025;

    results.push({
      school,
      scores_2023: s2023,
      scores_2024: s2024,
      scores_2025: s2025,
      minScore2023, minScore2024, minScore2025, minRank2025,
      predictedRank: predRank,
      predictedScore: predScore,
      probability,
      level
    });
  }

  // 按概率降序排列
  results.sort((a, b) => b.probability - a.probability);

  return {
    studentRank,
    studentScore: score,
    primarySubject,
    results,
    rushSchools: results.filter(r => r.level === 'rush').slice(0, 8),
    safeSchools: results.filter(r => r.level === 'safe').slice(0, 8),
    guaranteeSchools: results.filter(r => r.level === 'guarantee').slice(0, 8)
  };
}

function buildSchoolScoresIndex(scoresData, subject, batch) {
  const index = {};
  if (!scoresData || !scoresData.schools) return index;
  for (const school of scoresData.schools) {
    for (const b of school.batches) {
      if (b.batch === batch && b.subject_group === subject) {
        index[school.school_id] = { majors: b.majors };
      }
    }
  }
  return index;
}
