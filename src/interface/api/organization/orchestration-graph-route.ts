import { NextResponse } from 'next/server';
import { generateOrchestrationGraphUseCase } from '@/application/execution/generate-orchestration-graph';
import { requireFounderAccess } from '@/interface/api/organization/founder-access';
import { OrchestrationGraphJobRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-job-repository';
import { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';

type RouteContext = { params: Promise<{ organizationId: string }> };

export async function GET(req: Request, context: RouteContext) {
  const { organizationId } = await context.params;
  const access = await requireFounderAccess(organizationId);
  if (access instanceof NextResponse) {
    return access;
  }

  const url = new URL(req.url);
  const graphId = url.searchParams.get('graphId')?.trim() || null;

  try {
    const repo = new OrchestrationGraphRepository();
    const [orchestrationGraph, versions, pendingJob] = await Promise.all([
      graphId ? repo.getGraphById(graphId) : repo.getLatestGraph(access.organizationId),
      repo.listGraphVersions(access.organizationId),
      new OrchestrationGraphJobRepository().findActiveJobForOrganization(access.organizationId),
    ]);
    return NextResponse.json({
      orchestrationGraph,
      versions: versions.map((g) => ({
        id: g.id,
        graphVersion: g.graphVersion,
        status: g.status,
        summary: g.summary,
        createdAt: g.createdAt,
      })),
      pendingJob: pendingJob
        ? { id: pendingJob.id, status: pendingJob.status, attemptCount: pendingJob.attemptCount, maxAttempts: pendingJob.maxAttempts, queuedAt: pendingJob.queuedAt, startedAt: pendingJob.startedAt ?? null }
        : null,
    });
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

  let payload: unknown = {};
  try {
    payload = await req.json();
  } catch {
    payload = {};
  }
  const body = (payload ?? {}) as Record<string, unknown>;
  const explicitSync = body.async === false || (typeof body.mode === 'string' && body.mode.trim().toLowerCase() === 'sync');
  const forceEnqueue = body.force === true;

  try {
    if (!explicitSync) {
      const jobRepository = new OrchestrationGraphJobRepository();
      const { job, created } = await jobRepository.enqueueOrchestrationGraphJob({
        organizationId: access.organizationId,
        requestedByUserId: access.userId,
        force: forceEnqueue,
      });
      return NextResponse.json(
        {
          ok: true,
          job: { id: job.id, status: job.status },
          deduped: !created,
        },
        { status: 202 },
      );
    }

    const orchestrationGraph = await generateOrchestrationGraphUseCase({
      organizationId: access.organizationId,
      generatedByEmployeeId: null,
    });
    return NextResponse.json({ orchestrationGraph });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const status = message.includes('approved strategic plan') ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
