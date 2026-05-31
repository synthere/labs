// ============================================================
// Property 22 — Property-Based Tests
// Feature: ai-content-studio
// Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.6
// ============================================================

import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';

// ---- Mock createSupabaseServer to prevent Supabase client initialization ----

vi.mock('@/lib/supabase/workflow-db-context', () => ({
  getWorkflowDbClientOrServer: vi.fn().mockResolvedValue({ from: vi.fn() }),
}));

import {
  computeStability,
  computeFluency,
  computeCoverage,
  computeInterventionRate,
  generateAlerts,
} from './metrics-tracking';
import type { MetricCheck } from './metrics-tracking';

// ---- Arbitraries ----

const weeklyOutputArb = fc.integer({ min: 0, max: 50 });

const weeklyOutputsArb = fc.array(weeklyOutputArb, { minLength: 0, maxLength: 10 });

const revisionCountArb = fc.integer({ min: 0, max: 100 });

const revisionCountsArb = fc.array(revisionCountArb, { minLength: 0, maxLength: 20 });

const positiveNumberArb = fc.double({ min: 0, max: 1_000_000, noNaN: true, noDefaultInfinity: true });

const positiveIntArb = fc.integer({ min: 0, max: 10000 });

const weeksArb = fc.integer({ min: -5, max: 52 });

const uuidArb = fc.string({ minLength: 4, maxLength: 12 }).map((s) => `org-${s}`);

const metricNameArb = fc.constantFrom(
  'content_output_stability',
  'collaboration_fluency',
  'revenue_coverage',
  'human_intervention_frequency',
);

const metricCheckArb: fc.Arbitrary<MetricCheck> = fc
  .tuple(
    metricNameArb,
    fc.double({ min: 0, max: 1000, noNaN: true, noDefaultInfinity: true }),
    fc.double({ min: 0.01, max: 1000, noNaN: true, noDefaultInfinity: true }),
    uuidArb,
  )
  .map(([metricName, currentValue, threshold, organizationId]) => ({
    metricName,
    currentValue,
    threshold,
    organizationId,
  }));

// ---- Property 22 Tests ----

describe('Feature: ai-content-studio, Property 22: 指标计算与告警正确性', () => {
  /**
   * **Validates: Requirements 10.1**
   *
   * computeStability: meetsTarget is true iff weeklyOutputs has length >= 4
   * AND every value is >= 3.
   */
  it('computeStability: meetsTarget iff length >= 4 AND all values >= 3', () => {
    fc.assert(
      fc.property(weeklyOutputsArb, (weeklyOutputs) => {
        const result = computeStability(weeklyOutputs);

        const expectedMeetsTarget =
          weeklyOutputs.length >= 4 && weeklyOutputs.every((v) => v >= 3);

        expect(result.meetsTarget).toBe(expectedMeetsTarget);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 10.2**
   *
   * computeFluency: averageRevisions equals manual sum/length calculation,
   * and returns 0 for empty input.
   */
  it('computeFluency: averageRevisions equals manual sum/length', () => {
    fc.assert(
      fc.property(revisionCountsArb, (revisionCounts) => {
        const result = computeFluency(revisionCounts);

        if (revisionCounts.length === 0) {
          expect(result.averageRevisions).toBe(0);
        } else {
          const expectedAvg =
            revisionCounts.reduce((a, b) => a + b, 0) / revisionCounts.length;
          expect(result.averageRevisions).toBeCloseTo(expectedAvg, 10);
        }
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 10.3**
   *
   * computeCoverage: ratio equals externalRevenue / aiDividends,
   * meetsTarget iff ratio >= 0.1. Handles zero dividends edge case.
   */
  it('computeCoverage: ratio and meetsTarget are correct', () => {
    fc.assert(
      fc.property(positiveNumberArb, positiveNumberArb, (externalRevenue, aiDividends) => {
        const result = computeCoverage(externalRevenue, aiDividends);

        if (aiDividends === 0) {
          if (externalRevenue > 0) {
            expect(result.ratio).toBe(Infinity);
            expect(result.meetsTarget).toBe(true);
          } else {
            expect(result.ratio).toBe(0);
            expect(result.meetsTarget).toBe(false);
          }
        } else {
          const expectedRatio = externalRevenue / aiDividends;
          expect(result.ratio).toBeCloseTo(expectedRatio, 10);
          expect(result.meetsTarget).toBe(expectedRatio >= 0.1);
        }
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 10.4**
   *
   * computeInterventionRate: ratePerWeek equals interventions / weeks,
   * returns 0 when weeks <= 0.
   */
  it('computeInterventionRate: ratePerWeek equals interventions / weeks', () => {
    fc.assert(
      fc.property(positiveIntArb, weeksArb, (interventions, weeks) => {
        const result = computeInterventionRate(interventions, weeks);

        if (weeks <= 0) {
          expect(result.ratePerWeek).toBe(0);
        } else {
          const expectedRate = interventions / weeks;
          expect(result.ratePerWeek).toBeCloseTo(expectedRate, 10);
        }
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 10.6**
   *
   * generateAlerts: alerts are generated exactly for metrics where
   * currentValue < threshold.
   */
  it('generateAlerts: alerts generated exactly when currentValue < threshold', () => {
    fc.assert(
      fc.property(
        fc.array(metricCheckArb, { minLength: 0, maxLength: 20 }),
        (metrics) => {
          const alerts = generateAlerts(metrics);

          // Count how many metrics should trigger alerts
          const expectedAlertCount = metrics.filter(
            (m) => m.currentValue < m.threshold,
          ).length;
          expect(alerts.length).toBe(expectedAlertCount);

          // Every alert should correspond to a metric below threshold
          for (const alert of alerts) {
            const source = metrics.find(
              (m) =>
                m.metricName === alert.metricName &&
                m.organizationId === alert.organizationId &&
                m.currentValue === alert.currentValue &&
                m.threshold === alert.threshold,
            );
            expect(source).toBeDefined();
            expect(alert.currentValue).toBeLessThan(alert.threshold);
          }

          // Metrics at or above threshold should NOT have alerts
          const nonAlertMetrics = metrics.filter(
            (m) => m.currentValue >= m.threshold,
          );
          for (const m of nonAlertMetrics) {
            const found = alerts.find(
              (a) =>
                a.metricName === m.metricName &&
                a.organizationId === m.organizationId,
            );
            expect(found).toBeUndefined();
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 10.6**
   *
   * generateAlerts severity: 'critical' when currentValue < threshold * 0.5,
   * 'warning' otherwise.
   */
  it('generateAlerts: severity is critical when < 50% of threshold, warning otherwise', () => {
    fc.assert(
      fc.property(
        fc.array(metricCheckArb, { minLength: 1, maxLength: 20 }),
        (metrics) => {
          const alerts = generateAlerts(metrics);

          for (const alert of alerts) {
            const expectedSeverity =
              alert.currentValue < alert.threshold * 0.5 ? 'critical' : 'warning';
            expect(alert.severity).toBe(expectedSeverity);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
