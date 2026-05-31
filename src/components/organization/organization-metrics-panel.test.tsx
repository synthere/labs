/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { OrganizationMetricsPanel, formatScore, formatRatio } from './organization-metrics-panel';
import type { OrganizationDashboardMetrics } from '@/types/organization-metrics';

const labels = {
  empty: '暂无组织指标',
  activityScore: '活跃度评分',
  taskDiversityIndex: '任务多样性指数',
  governanceClosureRate: '治理闭环率',
};

const metrics: OrganizationDashboardMetrics = {
  orgId: 'org1',
  activityScore: 72.5,
  taskDiversityIndex: 0.45,
  governanceClosureRate: 0.8,
  autoRecoveryRate: 0.65,
  escalationRate: 0.12,
  executionFidelityRate: 0.9,
  replanTriggerCount: 2,
  meanRecoveryTimeMs: 1200,
};

describe('OrganizationMetricsPanel', () => {
  it('renders empty state when metrics are null', () => {
    const html = renderToStaticMarkup(
      <OrganizationMetricsPanel metrics={null} labels={labels} />,
    );
    expect(html).toContain('暂无组织指标');
  });

  it('renders empty state when metrics are undefined', () => {
    const html = renderToStaticMarkup(
      <OrganizationMetricsPanel metrics={undefined} labels={labels} />,
    );
    expect(html).toContain('暂无组织指标');
  });

  it('renders gauge container with aria-label', () => {
    render(<OrganizationMetricsPanel metrics={metrics} labels={labels} />);
    expect(screen.getByRole('img', { name: 'Metrics gauges' })).toBeDefined();
  });

  it('renders 3 gauge rings', () => {
    render(<OrganizationMetricsPanel metrics={metrics} labels={labels} />);
    const container = screen.getByRole('img', { name: 'Metrics gauges' });
    const rings = container.querySelectorAll('.recharts-responsive-container');
    expect(rings.length).toBe(3);
  });

  it('formats score as one-decimal and ratios as percentages', () => {
    // With progress bars removed, formatted values live inside recharts SVG
    // which jsdom can't render. Verify via pure function tests below.
    expect(formatScore(metrics.activityScore)).toBe('72.5');
    expect(formatRatio(metrics.taskDiversityIndex)).toBe('45.0%');
    expect(formatRatio(metrics.governanceClosureRate)).toBe('80.0%');
  });

  it('does not contain old metric text', () => {
    const { container } = render(
      <OrganizationMetricsPanel metrics={metrics} labels={labels} />,
    );
    const html = container.innerHTML;
    expect(html).not.toContain('reputation');
    expect(html).not.toContain('rating');
    expect(html).not.toContain('gate');
  });
});

describe('formatScore', () => {
  it('formats to one decimal', () => {
    expect(formatScore(72.5)).toBe('72.5');
    expect(formatScore(0)).toBe('0.0');
    expect(formatScore(100)).toBe('100.0');
  });
});

describe('formatRatio', () => {
  it('formats ratio as percentage', () => {
    expect(formatRatio(0.45)).toBe('45.0%');
    expect(formatRatio(0)).toBe('0.0%');
    expect(formatRatio(1)).toBe('100.0%');
  });
});
