import type { ApplicationEventPublisher } from '@/application/shared/event-publisher';
import { OutboxEventPublisher } from '@/infrastructure/messaging/outbox/outbox-event-publisher';
import { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import { TaskRunJobRepository } from '@/infrastructure/db/supabase/repositories/task-run-job-repository';
import { MarketAgentRunRepository } from '@/infrastructure/db/supabase/repositories/market-agent-run-repository';
import { createPlatformAgentRuntime } from '@/services/employee/platform-agent-runtime';
import { resolveMarketAgentOwnerUserIdForEmployee } from '@/application/market/resolve-market-agent-owner-user';
import { classifyExecutionFailureCode } from '@/application/execution/failure-taxonomy';
import { buildMergedSystemPrompt } from '@/services/employee/employee-runtime';
import { createSupabaseServer } from '@/lib/supabase/server';
import { runWithWorkflowDbClientAsync } from '@/lib/supabase/workflow-db-context';
import type { ExecutionTaskResultEnvelope } from '@/types/orchestration-graph';
import { CONTENT_PHASE_DETAIL } from '@/types/workflow-phase';
import { randomUUID } from 'node:crypto';

export type ProcessTaskRunJobDeps = {
  repository?: TaskRunJobRepository;
  eventPublisher?: ApplicationEventPublisher;
  assumeClaimed?: boolean;
};

type LatestTaskAssignee = {
  assigneeId: string;
  sourceType: string;
};

function buildExecutionResultEnvelope(input: {
  resultType: ExecutionTaskResultEnvelope['resultType'];
  executionTaskId: string;
  taskRunJobId: string;
  completedBy: string;
  traceId?: string;
}): ExecutionTaskResultEnvelope {
  return {
    resultType: input.resultType,
    artifactRef: `execution_task:${input.executionTaskId}:task_run_job:${input.taskRunJobId}`,
    executionTraceId: input.traceId ?? randomUUID(),
    completedBy: input.completedBy,
    completedAt: new Date().toISOString(),
  };
}

async function fetchLatestTaskAssignee(
  scopeClient: Awaited<ReturnType<typeof createSupabaseServer>>,
  executionTaskId: string,
): Promise<LatestTaskAssignee | null> {
  const { data: assignmentRows, error: assignmentError } = await scopeClient
    .from('task_assignments')
    .select('assignee_id, assignee_type')
    .eq('task_id', executionTaskId)
    .eq('assignee_type', 'ai_employee')
    .order('created_at', { ascending: false })
    .limit(1);
  if (assignmentError || !assignmentRows || (assignmentRows as unknown[]).length === 0) {
    return null;
  }
  const assigneeId = ((assignmentRows as Record<string, unknown>[])[0].assignee_id as string | null)?.trim();
  if (!assigneeId) {
    return null;
  }
  const { data: employeeRow, error: employeeError } = await scopeClient
    .from('ai_employees')
    .select('source_type')
    .eq('id', assigneeId)
    .maybeSingle();
  if (employeeError || !employeeRow) {
    return null;
  }
  const sourceType = ((employeeRow as Record<string, unknown>).source_type as string | null)?.trim() ?? '';
  if (!sourceType) {
    return null;
  }
  return { assigneeId, sourceType };
}

async function tryRunPlatformBuiltAssignee(input: {
  executionTaskId: string;
  organizationId: string;
  taskRunJobId: string;
  assigneeId: string;
  taskInputJson: Record<string, unknown>;
}): Promise<{ outputJson: Record<string, unknown>; envelope: ExecutionTaskResultEnvelope }> {
  const runtime = createPlatformAgentRuntime(input.assigneeId);
  const mergedPrompt = await buildMergedSystemPrompt({
    employeeId: input.assigneeId,
    organizationId: input.organizationId,
    stepRoleLabel: '内容执行AI',
    stepInstruction: '你是内容执行AI，负责完成分配给你的内容生产任务。',
  });
  const result = await runtime.run({
    executionTaskId: input.executionTaskId,
    organizationId: input.organizationId,
    employeeId: input.assigneeId,
    stepKind: 'build',
    phaseDetail: CONTENT_PHASE_DETAIL.buildArticle,
    mergedPrompt,
    userMessage: JSON.stringify(input.taskInputJson),
  });
  const envelope = buildExecutionResultEnvelope({
    resultType: 'platform_agent_output',
    executionTaskId: input.executionTaskId,
    taskRunJobId: input.taskRunJobId,
    completedBy: `ai_employee:${input.assigneeId}`,
    traceId: result.nervesTraceId,
  });
  return {
    envelope,
    outputJson: {
      ...envelope,
      executionContractVersion: 'v1',
      text: result.text ?? '',
      images: result.images ?? [],
    },
  };
}

export async function processTaskRunJobUseCase(
  jobId: string,
  deps?: ProcessTaskRunJobDeps,
): Promise<
  | { ok: true; status: 200; body: { ok: true; job: NonNullable<Awaited<ReturnType<TaskRunJobRepository['findById']>>> } }
  | { ok: false; status: number; body: { error: string; job?: Awaited<ReturnType<TaskRunJobRepository['findById']>> } }
> {
  const normalizedJobId = jobId.trim();
  if (!normalizedJobId) {
    return { ok: false, status: 400, body: { error: 'jobId is required' } };
  }

  const scopeClient = await createSupabaseServer();
  return runWithWorkflowDbClientAsync(scopeClient, () => processTaskRunJobUseCaseScoped(normalizedJobId, deps));
}

async function processTaskRunJobUseCaseScoped(
  normalizedJobId: string,
  deps?: ProcessTaskRunJobDeps,
): Promise<
  | { ok: true; status: 200; body: { ok: true; job: NonNullable<Awaited<ReturnType<TaskRunJobRepository['findById']>>> } }
  | { ok: false; status: number; body: { error: string; job?: Awaited<ReturnType<TaskRunJobRepository['findById']>> } }
> {
  const repository = deps?.repository ?? new TaskRunJobRepository();
  const eventPublisher = deps?.eventPublisher ?? new OutboxEventPublisher();
  const taskRepository = new OrchestrationGraphRepository();
  const scopeClient = await createSupabaseServer();

  try {
    const existing = await repository.findById(normalizedJobId);
    if (!existing) {
      return { ok: false, status: 404, body: { error: 'Task run job not found' } };
    }
    if (existing.status === 'running' && !deps?.assumeClaimed) {
      return { ok: false, status: 409, body: { error: 'Task run job is already running', job: existing } };
    }
    if (existing.status === 'succeeded') {
      return { ok: true, status: 200, body: { ok: true, job: existing } };
    }

    const running = deps?.assumeClaimed ? existing : await repository.markRunning(existing.id);

    // 尝试将 job 分发给 market agent
    const marketRunId = await tryEnqueueMarketAgentRun(running.executionTaskId, running.id);

    if (marketRunId) {
      const envelope = buildExecutionResultEnvelope({
        resultType: 'market_agent_enqueued',
        executionTaskId: running.executionTaskId,
        taskRunJobId: running.id,
        completedBy: 'market_agent_queue',
      });
      // market agent run 已创建，task 进入 queued 状态等待 agent poll
      await taskRepository.markTaskQueued(running.executionTaskId, {
        taskRunJobId: running.id,
        marketAgentRunId: marketRunId,
        queuedAt: new Date().toISOString(),
      });

      const completedJob = await repository.markSucceeded(running.id, {
        success: true,
        executionTaskId: running.executionTaskId,
        status: 'completed',
        resultType: envelope.resultType,
        artifactRef: envelope.artifactRef,
        executionTraceId: envelope.executionTraceId,
        completedBy: envelope.completedBy,
        outputJson: { ...envelope, marketAgentRunId: marketRunId },
      });

      await eventPublisher.publish({
        name: 'task.run.completed',
        payload: {
          aggregateType: 'task-run-job',
          jobId: completedJob.id,
          executionTaskId: completedJob.executionTaskId,
          organizationId: completedJob.organizationId,
          status: completedJob.status,
        },
      });

      return { ok: true, status: 200, body: { ok: true, job: completedJob } };
    }

    const latestAssignee = await fetchLatestTaskAssignee(scopeClient, running.executionTaskId);
    const { data: taskRow } = await scopeClient
      .from('execution_tasks')
      .select('input_json')
      .eq('id', running.executionTaskId)
      .maybeSingle();
    const taskInputJson = ((taskRow as Record<string, unknown> | null)?.input_json ??
      {}) as Record<string, unknown>;

    const platformRunResult =
      latestAssignee && latestAssignee.sourceType === 'platform-built'
        ? await tryRunPlatformBuiltAssignee({
            executionTaskId: running.executionTaskId,
            organizationId: running.organizationId,
            taskRunJobId: running.id,
            assigneeId: latestAssignee.assigneeId,
            taskInputJson,
          })
        : null;

    const fallbackEnvelope = buildExecutionResultEnvelope({
      resultType: 'runtime_fallback_artifact',
      executionTaskId: running.executionTaskId,
      taskRunJobId: running.id,
      completedBy: latestAssignee?.assigneeId
        ? `ai_employee:${latestAssignee.assigneeId}`
        : 'execution_runtime',
    });
    const finalOutputJson =
      platformRunResult?.outputJson ??
      {
        ...fallbackEnvelope,
        executionContractVersion: 'v1',
        note: 'Task completed by runtime fallback artifact due to missing platform output path.',
        inputDigest: JSON.stringify(taskInputJson).slice(0, 500),
      };

    await taskRepository.updateTaskStatus({
      taskId: running.executionTaskId,
      status: 'completed',
      outputJson: finalOutputJson,
    });

    const completedJob = await repository.markSucceeded(running.id, {
      success: true,
      executionTaskId: running.executionTaskId,
      status: 'completed',
      resultType: platformRunResult?.envelope.resultType ?? fallbackEnvelope.resultType,
      artifactRef: platformRunResult?.envelope.artifactRef ?? fallbackEnvelope.artifactRef,
      executionTraceId:
        platformRunResult?.envelope.executionTraceId ??
        fallbackEnvelope.executionTraceId,
      completedBy: platformRunResult?.envelope.completedBy ?? fallbackEnvelope.completedBy,
      outputJson: finalOutputJson,
    });

    await eventPublisher.publish({
      name: 'task.run.completed',
      payload: {
        aggregateType: 'task-run-job',
        jobId: completedJob.id,
        executionTaskId: completedJob.executionTaskId,
        organizationId: completedJob.organizationId,
        status: completedJob.status,
      },
    });

    return { ok: true, status: 200, body: { ok: true, job: completedJob } };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const failureCode = classifyExecutionFailureCode(message);
    const currentJob = await repository.findById(normalizedJobId).catch(() => null);
    const failureEnvelope = {
      success: false,
      executionTaskId: currentJob?.executionTaskId ?? 'unknown',
      status: 'failed' as const,
      resultType: 'runtime_fallback_artifact' as const,
      artifactRef: `execution_task:${currentJob?.executionTaskId ?? 'unknown'}:task_run_job:${normalizedJobId}`,
      executionTraceId: randomUUID(),
      completedBy: 'execution_runtime',
      error: message,
      outputJson: {
        failureCode,
        failedAt: new Date().toISOString(),
      },
    };
    try {
      const failedJob = await repository.markFailed(
        normalizedJobId,
        `[${failureCode}] ${message}`,
        failureEnvelope,
      );
      await eventPublisher.publish({
        name: 'task.run.failed',
        payload: {
          aggregateType: 'task-run-job',
          jobId: failedJob.id,
          executionTaskId: failedJob.executionTaskId,
          organizationId: failedJob.organizationId,
          status: failedJob.status,
          error: failedJob.lastError ?? message,
          failureCode,
        },
      });
      return { ok: false, status: 500, body: { error: message, job: failedJob } };
    } catch {
      return { ok: false, status: 500, body: { error: message } };
    }
  }
}

/**
 * 尝试为 execution task 创建 market_agent_run。
 * 查找 task 的 assignee，若是 market-agent 则创建 run 并返回 runId，否则返回 null。
 */
async function tryEnqueueMarketAgentRun(
  executionTaskId: string,
  originTaskRunJobId: string,
): Promise<string | null> {
  try {
    const scopeClient = await createSupabaseServer();

    // 获取 task 的 executor_kind 和 orchestration_graph_id
    const { data: taskRow, error: taskErr } = await scopeClient
      .from('execution_tasks')
      .select('executor_kind, orchestration_graph_id, input_json')
      .eq('id', executionTaskId)
      .maybeSingle();

    if (taskErr || !taskRow) {
      return null;
    }

    const executorKind = (taskRow as Record<string, unknown>).executor_kind as string;
    if (executorKind !== 'content_pipeline_run') {
      return null;
    }

    // 获取组织 ID
    const graphId = (taskRow as Record<string, unknown>).orchestration_graph_id as string;
    const { data: graphRow, error: graphErr } = await scopeClient
      .from('orchestration_graphs')
      .select('organization_id')
      .eq('id', graphId)
      .maybeSingle();

    if (graphErr || !graphRow) {
      return null;
    }

    const organizationId = (graphRow as Record<string, unknown>).organization_id as string;

    // 查最新的 task assignment，找 assignee
    const { data: assignmentRows, error: assignErr } = await scopeClient
      .from('task_assignments')
      .select('assignee_id, assignee_type')
      .eq('task_id', executionTaskId)
      .eq('assignee_type', 'ai_employee')
      .order('created_at', { ascending: false })
      .limit(1);

    if (assignErr || !assignmentRows || (assignmentRows as unknown[]).length === 0) {
      return null;
    }

    const assigneeId = ((assignmentRows as Record<string, unknown>[])[0].assignee_id as string | null)?.trim();
    if (!assigneeId) {
      return null;
    }

    // 确认 assignee 是 market-agent
    const { data: empRow, error: empErr } = await scopeClient
      .from('ai_employees')
      .select('source_type')
      .eq('id', assigneeId)
      .maybeSingle();

    if (empErr || !empRow) {
      return null;
    }

    const sourceType = (empRow as Record<string, unknown>).source_type as string;
    if (sourceType !== 'market-agent') {
      return null;
    }

    // 获取 market agent owner user id 和 profile id
    const ownerUserId = await resolveMarketAgentOwnerUserIdForEmployee(assigneeId);
    if (!ownerUserId) {
      return null;
    }

    // 从 staffing_contracts 获取 market_agent_profile_id
    const { data: contractRow } = await scopeClient
      .from('staffing_contracts')
      .select('market_agent_profile_id')
      .eq('ai_employee_id', assigneeId)
      .eq('contract_status', 'active')
      .limit(1)
      .maybeSingle();
    const marketAgentProfileId = (contractRow as { market_agent_profile_id?: string | null } | null)?.market_agent_profile_id ?? null;

    // 构建 system prompt
    const nervesTraceId = randomUUID();
    const nervesCreatedAt = new Date().toISOString();
    const mergedPrompt = await buildMergedSystemPrompt({
      employeeId: assigneeId,
      organizationId,
      stepRoleLabel: '内容执行AI',
      stepInstruction: '你是内容执行AI，负责完成分配给你的内容生产任务。',
    });

    const runRepo = new MarketAgentRunRepository();
    const run = await runRepo.createPendingRun({
      ownerUserId,
      marketAgentProfileId,
      employeeId: assigneeId,
      executionTaskId,
      originTaskRunJobId,
      stepKind: 'build',
      phaseDetail: CONTENT_PHASE_DETAIL.buildArticle,
      input: {
        executionTaskId,
        organizationId,
        employeeId: assigneeId,
        stepKind: 'build',
        phaseDetail: CONTENT_PHASE_DETAIL.buildArticle,
        mergedPrompt,
        userMessage: JSON.stringify((taskRow as Record<string, unknown>).input_json ?? {}),
        nervesContractVersion: 'v1',
        nervesTraceId,
        nervesCorrelationId: executionTaskId,
        nervesCreatedAt,
      },
    });

    return run.id;
  } catch {
    return null;
  }
}
