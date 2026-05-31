// ============================================================
// Employee metrics ranking — unit tests
// ============================================================

import { describe, it, expect } from 'vitest';
import {
  MIN_SAMPLE_TASKS,
  RECRUITMENT_WEIGHT_REPUTATION,
  RECRUITMENT_WEIGHT_TAG_PROFICIENCY,
  RECRUITMENT_WEIGHT_COMPLETION_RATE,
  SQUAD_WEIGHT_TAG_MATCH,
  SQUAD_WEIGHT_PAIRWISE_CHEMISTRY,
  normalizeReputationScore,
  computeRecruitmentCompositeScore,
  isDataSufficient,
  computeSquadTagCoverageRatio,
  computeSquadCompositeScore,
} from './employee-metrics-ranking';

describe('employee-metrics-ranking', () => {
  it('recruitment weights sum to 1', () => {
    expect(
      RECRUITMENT_WEIGHT_REPUTATION +
        RECRUITMENT_WEIGHT_TAG_PROFICIENCY +
        RECRUITMENT_WEIGHT_COMPLETION_RATE,
    ).toBe(1);
  });

  it('squad weights sum to 1', () => {
    expect(SQUAD_WEIGHT_TAG_MATCH + SQUAD_WEIGHT_PAIRWISE_CHEMISTRY).toBe(1);
  });

  it('normalizeReputationScore clamps to [0, 1]', () => {
    expect(normalizeReputationScore(0)).toBe(0);
    expect(normalizeReputationScore(100)).toBe(1);
    expect(normalizeReputationScore(50)).toBe(0.5);
    expect(normalizeReputationScore(-1)).toBe(0);
    expect(normalizeReputationScore(200)).toBe(1);
  });

  it('computeRecruitmentCompositeScore applies weights', () => {
    const s = computeRecruitmentCompositeScore({
      reputationNormalized: 1,
      tagProficiencyNormalized: 0,
      completionRate: 0,
    });
    expect(s).toBe(RECRUITMENT_WEIGHT_REPUTATION);
  });

  it('isDataSufficient uses MIN_SAMPLE_TASKS', () => {
    expect(isDataSufficient(MIN_SAMPLE_TASKS - 1)).toBe(false);
    expect(isDataSufficient(MIN_SAMPLE_TASKS)).toBe(true);
  });

  it('computeSquadTagCoverageRatio counts coverage', () => {
    expect(
      computeSquadTagCoverageRatio(['a', 'b'], new Set(['a', 'c'])),
    ).toBe(0.5);
    expect(computeSquadTagCoverageRatio([], new Set())).toBe(1);
  });

  it('computeSquadCompositeScore applies weights', () => {
    const s = computeSquadCompositeScore({
      tagCoverageRatio: 1,
      pairwiseChemistryNormalized: 0,
    });
    expect(s).toBe(SQUAD_WEIGHT_TAG_MATCH);
  });
});
