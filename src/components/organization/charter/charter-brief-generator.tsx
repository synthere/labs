'use client';

import { useState } from 'react';
import { Alert, Button } from '@/components/ui';

export type CharterBriefGeneratedFields = {
  vision: string;
  mission: string;
  domain: string;
  constraints: string;
  budgetPolicy: string;
  successMetrics: string;
  governancePolicy: string;
};

type Props = {
  onGenerated: (fields: CharterBriefGeneratedFields) => void;
  defaultOpen?: boolean;
  /** When false the Hide/Show toggle is removed and the panel stays open. Use this
   *  in flows where collapsing the brief would leave the user with nothing to act on
   *  (e.g. onboarding, where the review form is gated behind generation). */
  collapsible?: boolean;
};

export function CharterBriefGenerator({
  onGenerated,
  defaultOpen = true,
  collapsible = true,
}: Props) {
  const [open, setOpen] = useState(collapsible ? defaultOpen : true);
  const [brief, setBrief] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const charCount = brief.trim().length;
  const canGenerate = charCount >= 10 && charCount <= 2000 && !generating;

  async function handleGenerate() {
    setError(null);
    setSuccess(null);
    setGenerating(true);
    try {
      const response = await fetch('/api/organizations/charter-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ brief: brief.trim() }),
      });
      const json = (await response.json()) as {
        fields?: CharterBriefGeneratedFields;
        outputLanguage?: 'en' | 'zh';
        provider?: string;
        model?: string;
        error?: string;
      };
      if (!response.ok || !json.fields) {
        throw new Error(json.error ?? `Draft failed (${response.status})`);
      }
      onGenerated(json.fields);
      const langLabel = json.outputLanguage === 'zh' ? 'Chinese' : 'English';
      const modelLabel = [json.provider, json.model].filter(Boolean).join(' / ');
      setSuccess(
        `Filled 7 fields from your brief (${langLabel}${modelLabel ? ` · ${modelLabel}` : ''}). Review below before saving.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="rounded-[var(--radius-md)] border border-solid border-white/[0.06] bg-nb-surface/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 items-center rounded-full bg-nb-accent/10 px-2 text-[11px] font-semibold uppercase tracking-wider text-nb-accent">
            AI draft
          </span>
          <h3 className="text-sm font-semibold text-nb-text">Start from a brief</h3>
        </div>
        {collapsible && (
          <button
            type="button"
            className="text-xs text-nb-text-muted underline-offset-2 hover:text-nb-text hover:underline"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
      {open && (
        <>
          <p className="mt-1 text-xs text-nb-text-muted">
            Describe your organization in 2–3 sentences. The planner LLM will fill all 7 charter fields. You can edit the result below before saving.
          </p>
          <div className="mt-3 space-y-2">
            <textarea
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              rows={3}
              maxLength={2000}
              className="block w-full rounded-[var(--radius-md)] border border-solid border-white/[0.09] bg-nb-surface px-3 py-2 text-sm text-nb-text placeholder:text-nb-text-muted focus:border-transparent focus:outline-none focus:ring-2 focus:ring-nb-accent"
              placeholder="e.g. A two-person autonomous content studio publishing AI-frontier deep-dives for Chinese practitioners, one article + one summary image per weekday, budget ≤500 credits/month."
              disabled={generating}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-nb-text-muted">
                {charCount}/2000 · Output language follows your brief (中文 brief → 中文 draft)
              </span>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleGenerate}
                disabled={!canGenerate}
                loading={generating}
              >
                {generating ? 'Generating…' : 'Generate draft'}
              </Button>
            </div>
          </div>
          {error && (
            <div className="mt-3">
              <Alert variant="error">{error}</Alert>
            </div>
          )}
          {success && !error && (
            <div className="mt-3">
              <Alert variant="success">{success}</Alert>
            </div>
          )}
        </>
      )}
    </div>
  );
}
