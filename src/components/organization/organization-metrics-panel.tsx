'use client';

import React from 'react';
import {
  RadialBarChart,
  RadialBar,
  ResponsiveContainer,
  PolarAngleAxis,
} from 'recharts';
import type { OrganizationDashboardMetrics } from '@/types/organization-metrics';

export interface OrganizationMetricsLabels {
  empty: string;
  activityScore: string;
  taskDiversityIndex: string;
  governanceClosureRate: string;
  autoRecoveryRate?: string;
  escalationRate?: string;
  executionFidelityRate?: string;
  replanTriggerCount?: string;
  meanRecoveryTimeMs?: string;
}

interface OrganizationMetricsPanelProps {
  metrics: OrganizationDashboardMetrics | null | undefined;
  labels: OrganizationMetricsLabels;
  compact?: boolean;
}

export function formatScore(value: number): string {
  return value.toFixed(1);
}

export function formatRatio(value: number): string {
  const pct = (value * 100).toFixed(1);
  return pct + '%';
}

/** Align with dashboard accent language (sky / emerald / amber) for dark UI. */
const RING_COLORS = ['#7dd3fc', '#6ee7b7', '#fcd34d'];
const RING_TRACK_FILL = 'rgba(255,255,255,0.07)';

interface GaugeRingProps {
  label: string;
  valueText: string;
  value: number;
  color: string;
}

function GaugeRing({ label, valueText, value, color }: GaugeRingProps) {
  const data = [{ value: Math.max(0, Math.min(100, value)), fill: color }];
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative h-[110px] w-[110px]">
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart
            cx="50%"
            cy="50%"
            innerRadius="72%"
            outerRadius="100%"
            startAngle={90}
            endAngle={-270}
            barSize={10}
            data={data}
          >
            <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
            <RadialBar
              background={{ fill: RING_TRACK_FILL }}
              dataKey="value"
              cornerRadius={5}
              animationDuration={800}
            />
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="text-lg font-semibold text-nb-text">{valueText}</span>
        </div>
      </div>
      <span className="text-xs text-nb-text-muted">{label}</span>
    </div>
  );
}

export function OrganizationMetricsPanel({ metrics, labels }: OrganizationMetricsPanelProps) {
  if (!metrics) {
    return <p className="text-sm text-nb-text-muted">{labels.empty}</p>;
  }

  const gauges = [
    { label: labels.activityScore, valueText: formatScore(metrics.activityScore), value: metrics.activityScore, color: RING_COLORS[0] },
    { label: labels.taskDiversityIndex, valueText: formatRatio(metrics.taskDiversityIndex), value: metrics.taskDiversityIndex * 100, color: RING_COLORS[1] },
    { label: labels.governanceClosureRate, valueText: formatRatio(metrics.governanceClosureRate), value: metrics.governanceClosureRate * 100, color: RING_COLORS[2] },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-center gap-6" role="img" aria-label="Metrics gauges">
        {gauges.map((g) => (
          <GaugeRing key={g.label} {...g} />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs text-nb-text-muted md:grid-cols-5">
        <div>
          <span>{labels.autoRecoveryRate ?? 'Auto Recovery'}</span>
          <div className="text-sm text-nb-text">{formatRatio(metrics.autoRecoveryRate)}</div>
        </div>
        <div>
          <span>{labels.escalationRate ?? 'Escalation Rate'}</span>
          <div className="text-sm text-nb-text">{formatRatio(metrics.escalationRate)}</div>
        </div>
        <div>
          <span>{labels.executionFidelityRate ?? 'Execution Fidelity'}</span>
          <div className="text-sm text-nb-text">{formatRatio(metrics.executionFidelityRate)}</div>
        </div>
        <div>
          <span>{labels.replanTriggerCount ?? 'Replan Triggers(30d)'}</span>
          <div className="text-sm text-nb-text">{metrics.replanTriggerCount}</div>
        </div>
        <div>
          <span>{labels.meanRecoveryTimeMs ?? 'Mean Recovery(ms)'}</span>
          <div className="text-sm text-nb-text">{Math.round(metrics.meanRecoveryTimeMs)}</div>
        </div>
      </div>
    </div>
  );
}
