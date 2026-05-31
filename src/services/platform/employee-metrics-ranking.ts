// ============================================================
// Employee metrics: recruitment / squad ranking weights
// Requirements: 10 (doc ref), 13 (doc ref)
// Spec: .kiro/specs/ai-content-studio/ai-employee-metrics.md
// ============================================================

/** 比率类指标可靠展示前，执行方任务数下限（与快照表 data_sufficient 对齐） */
export const MIN_SAMPLE_TASKS = 5;

/** 招聘综合分：声誉归一化权重 */
export const RECRUITMENT_WEIGHT_REPUTATION = 0.4;

/** 招聘综合分：标签熟练度归一化权重 */
export const RECRUITMENT_WEIGHT_TAG_PROFICIENCY = 0.35;

/** 招聘综合分：任务完成率权重 */
export const RECRUITMENT_WEIGHT_COMPLETION_RATE = 0.25;

/** Squad：价值流标签覆盖度 */
export const SQUAD_WEIGHT_TAG_MATCH = 0.7;

/** Squad：历史默契 / 同队成功率（实现二期可接入） */
export const SQUAD_WEIGHT_PAIRWISE_CHEMISTRY = 0.3;

/** 声誉分默认满量程（用于归一化） */
export const REPUTATION_SCORE_MAX = 100;

/**
 * 将声誉分压到 [0, 1]。
 */
export function normalizeReputationScore(
  score: number,
  maxScore: number = REPUTATION_SCORE_MAX,
): number {
  if (maxScore <= 0) {
    return 0;
  }
  const n = score / maxScore;
  if (n < 0) {
    return 0;
  }
  if (n > 1) {
    return 1;
  }
  return n;
}

export interface RecruitmentCompositeInput {
  reputationNormalized: number;
  tagProficiencyNormalized: number;
  completionRate: number;
}

/**
 * 招聘综合分（数据充足时使用；不足时可退化为仅声誉，见规格文档）。
 */
export function computeRecruitmentCompositeScore(
  input: RecruitmentCompositeInput,
): number {
  return (
    RECRUITMENT_WEIGHT_REPUTATION * input.reputationNormalized +
    RECRUITMENT_WEIGHT_TAG_PROFICIENCY * input.tagProficiencyNormalized +
    RECRUITMENT_WEIGHT_COMPLETION_RATE * input.completionRate
  );
}

/**
 * 是否满足最小样本量（可写入快照 data_sufficient）。
 */
export function isDataSufficient(tasksAssigned: number): boolean {
  return tasksAssigned >= MIN_SAMPLE_TASKS;
}

/**
 * 价值流所需标签被 Squad 并集覆盖的比例，范围 [0, 1]。
 */
export function computeSquadTagCoverageRatio(
  requiredTags: readonly string[],
  squadTagsUnion: ReadonlySet<string>,
): number {
  if (requiredTags.length === 0) {
    return 1;
  }
  let hit = 0;
  for (const t of requiredTags) {
    if (squadTagsUnion.has(t)) {
      hit += 1;
    }
  }
  return hit / requiredTags.length;
}

export interface SquadCompositeInput {
  tagCoverageRatio: number;
  pairwiseChemistryNormalized: number;
}

/**
 * Squad 匹配辅助分（标签覆盖 + 默契）；pairwise 缺数据时可传 0。
 */
export function computeSquadCompositeScore(input: SquadCompositeInput): number {
  return (
    SQUAD_WEIGHT_TAG_MATCH * input.tagCoverageRatio +
    SQUAD_WEIGHT_PAIRWISE_CHEMISTRY * input.pairwiseChemistryNormalized
  );
}
