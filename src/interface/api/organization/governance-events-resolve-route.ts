import { NextResponse } from 'next/server';
import { resolveGovernanceEventUseCase } from '@/application/governance/resolve-governance-event';
import { requireFounderAccess } from '@/interface/api/organization/founder-access';
import type { GovernanceEvent } from '@/types/governance-event';

type RouteContext = { params: Promise<{ organizationId: string; eventId: string }> };

function normalizeStatus(
  value: unknown,
): Extract<GovernanceEvent['status'], 'escalated_to_founder' | 'resolved' | 'dismissed'> {
  if (value === 'dismissed') return 'dismissed';
  if (value === 'escalated_to_founder') return 'escalated_to_founder';
  return 'resolved';
}

export async function POST(req: Request, context: RouteContext) {
  const { organizationId, eventId } = await context.params;
  const access = await requireFounderAccess(organizationId);
  if (access instanceof NextResponse) {
    return access;
  }

  let payload: unknown = {};
  try {
    payload = await req.json();
  } catch {
    payload = {};
  }

  const body = (payload ?? {}) as Record<string, unknown>;

  try {
    const event = await resolveGovernanceEventUseCase({
      eventId,
      resolvedByUserId: access.userId,
      status: normalizeStatus(body.status),
      resolutionNote: typeof body.resolutionNote === 'string' ? body.resolutionNote : undefined,
    });
    return NextResponse.json({ event });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
