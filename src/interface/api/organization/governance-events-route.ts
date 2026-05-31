import { NextResponse } from 'next/server';
import { createGovernanceEventUseCase } from '@/application/governance/create-governance-event';
import { listGovernanceEventsUseCase } from '@/application/governance/list-governance-events';
import { requireFounderAccess } from '@/interface/api/organization/founder-access';
import type { GovernanceEvent } from '@/types/governance-event';

type RouteContext = { params: Promise<{ organizationId: string }> };

function normalizeSeverity(value: unknown): GovernanceEvent['severity'] {
  return value === 'info' || value === 'warning' || value === 'high' || value === 'critical'
    ? value
    : 'warning';
}

function defaultHumanAttentionBySeverity(severity: GovernanceEvent['severity']): boolean {
  return severity === 'high' || severity === 'critical';
}

function parseLimit(raw: string | null): number {
  if (!raw) {
    return 20;
  }
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || n < 1) {
    return 20;
  }
  return Math.min(n, 100);
}

export async function GET(req: Request, context: RouteContext) {
  const { organizationId } = await context.params;
  const access = await requireFounderAccess(organizationId);
  if (access instanceof NextResponse) {
    return access;
  }

  const url = new URL(req.url);
  const limit = parseLimit(url.searchParams.get('limit'));

  try {
    const events = await listGovernanceEventsUseCase({
      organizationId: access.organizationId,
      limit,
    });
    return NextResponse.json({ events });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request, context: RouteContext) {
  const { organizationId } = await context.params;
  const access = await requireFounderAccess(organizationId);
  if (access instanceof NextResponse) {
    return access;
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const body = (payload ?? {}) as Record<string, unknown>;
  const severity = normalizeSeverity(body.severity);

  try {
    const event = await createGovernanceEventUseCase({
      organizationId: access.organizationId,
      sourceType: typeof body.sourceType === 'string' ? body.sourceType : 'manual',
      sourceId: typeof body.sourceId === 'string' ? body.sourceId : null,
      severity,
      eventType: typeof body.eventType === 'string' ? body.eventType : 'manual.governance_event',
      title: typeof body.title === 'string' ? body.title : 'Manual governance event',
      reason: typeof body.reason === 'string' ? body.reason : 'Raised manually from the organization dashboard.',
      suggestedAction: typeof body.suggestedAction === 'string' ? body.suggestedAction : '',
      detailsJson: typeof body.detailsJson === 'object' && body.detailsJson && !Array.isArray(body.detailsJson)
        ? (body.detailsJson as Record<string, unknown>)
        : {},
      requiresHumanAttention:
        typeof body.requiresHumanAttention === 'boolean'
          ? body.requiresHumanAttention
          : defaultHumanAttentionBySeverity(severity),
      createdByUserId: access.userId,
    });
    return NextResponse.json({ event });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
