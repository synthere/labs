import { NextResponse } from 'next/server';
import { getOrganizationCharterUseCase } from '@/application/charter/get-organization-charter';
import { upsertOrganizationCharterUseCase } from '@/application/charter/upsert-organization-charter';
import {
  generateStrategicPlanUseCase,
  normalizeStrategicPlanOutputLocale,
} from '@/application/planning/generate-strategic-plan';
import { requireFounderAccess } from '@/interface/api/organization/founder-access';
import type { CharterPolicyDocument } from '@/types/organization-charter';

type RouteContext = { params: Promise<{ organizationId: string }> };

function normalizePolicyInput(value: unknown): CharterPolicyDocument {
  if (value == null) {
    return {};
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return {};
    }
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as CharterPolicyDocument;
      }
    } catch {
      // Fall back to notes text.
    }
    return { notes: trimmed };
  }
  if (typeof value === 'object' && !Array.isArray(value)) {
    return value as CharterPolicyDocument;
  }
  if (Array.isArray(value)) {
    return { items: value };
  }
  return { value };
}

export async function GET(_req: Request, context: RouteContext) {
  const { organizationId } = await context.params;
  const access = await requireFounderAccess(organizationId);
  if (access instanceof NextResponse) {
    return access;
  }

  try {
    const charter = await getOrganizationCharterUseCase({ organizationId: access.organizationId });
    return NextResponse.json({ charter });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(req: Request, context: RouteContext) {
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

  try {
    const charter = await upsertOrganizationCharterUseCase({
      organizationId: access.organizationId,
      actorUserId: access.userId,
      vision: typeof body.vision === 'string' ? body.vision : '',
      mission: typeof body.mission === 'string' ? body.mission : '',
      domain: typeof body.domain === 'string' ? body.domain : '',
      constraintsJson: normalizePolicyInput(body.constraints),
      budgetPolicyJson: normalizePolicyInput(body.budgetPolicy),
      successMetricsJson: normalizePolicyInput(body.successMetrics),
      governancePolicyJson: normalizePolicyInput(body.governancePolicy),
    });

    const generateStrategicPlan = body.generateStrategicPlan !== false;
    const outputLocale = normalizeStrategicPlanOutputLocale(
      body.outputLocale ?? body.locale,
    );
    const planningHorizon =
      typeof body.planningHorizon === 'string' ? body.planningHorizon : undefined;
    const regenerateFromRejectedPlanId =
      typeof body.regenerateFromRejectedPlanId === 'string' &&
      body.regenerateFromRejectedPlanId.trim() !== ''
        ? body.regenerateFromRejectedPlanId.trim()
        : undefined;
    let strategicPlan = null;
    let artifactError: string | null = null;

    if (generateStrategicPlan) {
      try {
        strategicPlan = await generateStrategicPlanUseCase({
          organizationId: access.organizationId,
          generatedByEmployeeId: null,
          outputLocale,
          planningHorizon,
          regenerateFromRejectedPlanId,
        });
      } catch (error) {
        artifactError = error instanceof Error ? error.message : String(error);
      }
    }

    return NextResponse.json({
      charter,
      strategicPlan,
      generatedStrategicPlan: generateStrategicPlan && !artifactError,
      artifactError,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
