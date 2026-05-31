'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Workflow } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
import type { OrchestrationGraphSnapshot, OrchestrationGraphStatus, OrchestrationTaskNode } from '@/types/orchestration-graph';

type PendingJob = {
  id: string;
  status: 'queued' | 'running';
  attemptCount: number;
  maxAttempts: number;
  queuedAt: string;
  startedAt: string | null;
};

type GraphVersionSummary = {
  id: string;
  graphVersion: number;
  status: OrchestrationGraphStatus;
  summary: string;
  createdAt: string;
};
type Props = {
    organizationId: string;
};
function taskVariant(status: OrchestrationTaskNode['status']): 'default' | 'success' | 'warning' | 'error' | 'muted' {
    switch (status) {
        case 'completed':
            return 'success';
        case 'queued':
        case 'running':
            return 'warning';
        case 'failed':
            return 'error';
        case 'blocked':
            return 'muted';
        default:
            return 'default';
    }
}
// ── Dependency Graph ────────────────────────────────────────────────────────

const NODE_W = 160;
const NODE_H = 48;
const H_GAP = 40;
const V_GAP = 24;

function statusColor(status: OrchestrationTaskNode['status']): string {
  switch (status) {
    case 'completed': return '#22c55e';
    case 'running':
    case 'queued':   return '#f59e0b';
    case 'failed':   return '#ef4444';
    case 'blocked':  return '#6b7280';
    default:         return '#3b82f6';
  }
}

function DependencyGraph({
  tasks,
  selectedTaskId,
  onSelectTask,
}: {
  tasks: OrchestrationTaskNode[];
  selectedTaskId: string | null;
  onSelectTask: (id: string | null) => void;
}) {
  // Build a map id → task
  const byId = new Map(tasks.map((t) => [t.id, t]));

  // Topological sort → assign layers
  const layers: string[][] = [];
  const visited = new Set<string>();
  const layer = new Map<string, number>();

  function assignLayer(id: string): number {
    if (layer.has(id)) return layer.get(id)!;
    if (visited.has(id)) return 0;
    visited.add(id);
    const task = byId.get(id);
    if (!task || task.dependencies.length === 0) {
      layer.set(id, 0);
      return 0;
    }
    const depLayers = task.dependencies.map(assignLayer);
    const l = Math.max(...depLayers) + 1;
    layer.set(id, l);
    return l;
  }
  tasks.forEach((t) => assignLayer(t.id));

  // Group by layer
  const maxLayer = Math.max(0, ...Array.from(layer.values()));
  for (let i = 0; i <= maxLayer; i++) layers.push([]);
  tasks.forEach((t) => layers[layer.get(t.id) ?? 0].push(t.id));

  // Compute positions
  const maxRowLen = Math.max(...layers.map((l) => l.length), 1);
  const svgWidth = layers.length * (NODE_W + H_GAP) + H_GAP;
  const svgHeight = maxRowLen * (NODE_H + V_GAP) + V_GAP;

  const pos = new Map<string, { x: number; y: number }>();
  layers.forEach((col, ci) => {
    const x = ci * (NODE_W + H_GAP) + H_GAP;
    const totalH = col.length * (NODE_H + V_GAP) - V_GAP;
    const startY = (svgHeight - totalH) / 2;
    col.forEach((id, ri) => {
      pos.set(id, { x, y: startY + ri * (NODE_H + V_GAP) });
    });
  });

  // Highlighted set (selected + its deps + tasks that depend on it)
  const highlighted = new Set<string>();
  if (selectedTaskId) {
    highlighted.add(selectedTaskId);
    byId.get(selectedTaskId)?.dependencies.forEach((d) => highlighted.add(d));
    tasks.forEach((t) => { if (t.dependencies.includes(selectedTaskId)) highlighted.add(t.id); });
  }

  // Edges
  const edges: Array<{ from: string; to: string }> = [];
  tasks.forEach((t) => {
    t.dependencies.forEach((dep) => {
      if (pos.has(dep) && pos.has(t.id)) edges.push({ from: dep, to: t.id });
    });
  });

  return (
    <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-nb-border-subtle bg-nb-surface p-3">
      <p className="mb-2 text-xs text-nb-text-muted">Click a task to highlight its dependencies</p>
      <svg width={svgWidth} height={svgHeight} xmlns="http://www.w3.org/2000/svg">
        {/* Edges — bezier curve + dot at destination end */}
        {edges.map(({ from, to }) => {
          const p1 = pos.get(from)!;
          const p2 = pos.get(to)!;
          const x1 = p1.x + NODE_W;
          const y1 = p1.y + NODE_H / 2;
          const x2 = p2.x;
          const y2 = p2.y + NODE_H / 2;
          const mx = (x1 + x2) / 2;
          const isActive = selectedTaskId
            ? (highlighted.has(from) && highlighted.has(to))
            : false;
          const edgeColor = isActive ? '#3b82f6' : '#2c3a4e';
          return (
            <g key={`${from}-${to}`} opacity={selectedTaskId && !isActive ? 0.15 : 1}>
              <path
                d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`}
                fill="none"
                stroke={edgeColor}
                strokeWidth={isActive ? 1.5 : 1}
                strokeDasharray={isActive ? undefined : '4 3'}
              />
              {/* Dot at destination */}
              <circle cx={x2} cy={y2} r={3} fill={edgeColor} />
            </g>
          );
        })}

        {/* Nodes */}
        {tasks.map((task) => {
          const p = pos.get(task.id);
          if (!p) return null;
          const isSelected = selectedTaskId === task.id;
          const isHl = highlighted.has(task.id);
          const dimmed = selectedTaskId && !isHl;
          const color = statusColor(task.status);
          return (
            <g
              key={task.id}
              transform={`translate(${p.x},${p.y})`}
              style={{ cursor: 'pointer', opacity: dimmed ? 0.3 : 1 }}
              onClick={() => onSelectTask(isSelected ? null : task.id)}
            >
              <rect
                width={NODE_W}
                height={NODE_H}
                rx={6}
                fill="var(--color-nb-surface-elevated)"
                stroke={isSelected ? '#3b82f6' : isHl ? color : '#253143'}
                strokeWidth={isSelected ? 2 : isHl ? 1.5 : 1}
              />
              {/* Status bar on left */}
              <rect width={4} height={NODE_H} rx={3} fill={color} />
              <text
                x={10}
                y={18}
                fontSize={10}
                fill="#e6edf5"
                fontFamily="inherit"
              >
                <tspan x={10} dy={0}>{task.title.slice(0, 22)}{task.title.length > 22 ? '…' : ''}</tspan>
                {task.title.length > 22 && (
                  <tspan x={10} dy={14}>{task.title.slice(22, 44)}{task.title.length > 44 ? '…' : ''}</tspan>
                )}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ── Main Panel ───────────────────────────────────────────────────────────────

export function OrganizationOrchestrationGraphPanel({ organizationId }: Props) {
    const { t } = useLanguage();
    const locale = 'en-US';
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);
    const [message, setMessage] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);
    const [orchestrationGraph, setOrchestrationGraph] = useState<OrchestrationGraphSnapshot | null>(null);
    const [planStatusHint, setPlanStatusHint] = useState<string | null>(null);
    const [pendingJob, setPendingJob] = useState<PendingJob | null>(null);
    const [versions, setVersions] = useState<GraphVersionSummary[]>([]);
    const [selectedGraphId, setSelectedGraphId] = useState<string | null>(null);
    const fastPollRef = useRef<number | null>(null);

    const loadOrchestrationGraph = useCallback(async (silent = false, graphId?: string | null) => {
        if (!silent) {
            setLoading(true);
        }
        try {
            const url = new URL(`/api/organizations/${encodeURIComponent(organizationId)}/orchestration-graph`, window.location.origin);
            if (graphId) url.searchParams.set('graphId', graphId);
            const response = await fetch(url.toString(), {
                credentials: 'same-origin',
            });
            const json = (await response.json()) as {
                orchestrationGraph?: OrchestrationGraphSnapshot | null;
                versions?: GraphVersionSummary[];
                pendingJob?: PendingJob | null;
                error?: string;
            };
            if (!response.ok) {
                throw new Error(json.error ?? response.statusText);
            }
            const graph = json.orchestrationGraph ?? null;
            const job = json.pendingJob ?? null;
            setOrchestrationGraph(graph);
            setPendingJob(job);
            if (json.versions) {
                setVersions(json.versions);
                // 初次加载且未手动选择版本时，将选择器同步到当前图
                if (!graphId && graph) {
                    setSelectedGraphId(graph.graph.id);
                }
            }
            if (!graph) {
                try {
                    const planRes = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/strategic-plan`, {
                        credentials: 'same-origin',
                    });
                    const planJson = (await planRes.json()) as {
                        strategicPlan?: { status?: string } | null;
                    };
                    if (planRes.ok) {
                        setPlanStatusHint(planJson.strategicPlan?.status ?? null);
                    } else {
                        setPlanStatusHint(null);
                    }
                } catch {
                    setPlanStatusHint(null);
                }
            } else {
                setPlanStatusHint(null);
            }
            return job;
        } catch (error) {
            const text = error instanceof Error ? error.message : String(error);
            setMessage({ type: 'error', text });
            return null;
        } finally {
            if (!silent) {
                setLoading(false);
            }
        }
    }, [organizationId]);

    // 快速轮询：有 pending job 时每 5s 刷一次，完成后恢复慢轮询
    const startFastPoll = useCallback(() => {
        if (fastPollRef.current) return;
        fastPollRef.current = window.setInterval(async () => {
            if (document.visibilityState !== 'visible') return;
            // 快速轮询始终查最新图，不受用户选中版本影响
            const job = await loadOrchestrationGraph(true, null);
            if (!job) {
                if (fastPollRef.current) {
                    window.clearInterval(fastPollRef.current);
                    fastPollRef.current = null;
                }
                setMessage(null);
                // 新图生成完成，重置到最新版本
                setSelectedGraphId(null);
            }
        }, 5000);
    }, [loadOrchestrationGraph]);

    useEffect(() => {
        void loadOrchestrationGraph().then((job) => {
            if (job) startFastPoll();
        });
        // 慢轮询：30s，仅在无快速轮询时有效
        const slowId = window.setInterval(() => {
            if (document.visibilityState === 'visible' && !fastPollRef.current) {
                void loadOrchestrationGraph(true, null);
            }
        }, 30000);
        return () => {
            window.clearInterval(slowId);
            if (fastPollRef.current) {
                window.clearInterval(fastPollRef.current);
                fastPollRef.current = null;
            }
        };
    }, [loadOrchestrationGraph, startFastPoll]);
    useEffect(() => {
        function handleArtifactsRegenerated(event: Event) {
            const customEvent = event as CustomEvent<{
                organizationId?: string;
                orchestrationGraph?: OrchestrationGraphSnapshot | null;
            }>;
            if (customEvent.detail?.organizationId !== organizationId) {
                return;
            }
            if (customEvent.detail?.orchestrationGraph) {
                setOrchestrationGraph(customEvent.detail.orchestrationGraph);
                setLoading(false);
            }
            else {
                void loadOrchestrationGraph();
            }
            setMessage({ type: 'success', text: t('dashboard.orgWorkspace.orchestrationGraph.msgRefreshed') });
        }
        window.addEventListener('organization-artifacts-regenerated', handleArtifactsRegenerated as EventListener);
        return () => {
            window.removeEventListener('organization-artifacts-regenerated', handleArtifactsRegenerated as EventListener);
        };
    }, [organizationId, loadOrchestrationGraph, t]);
    async function handleGenerateGraph() {
        setGenerating(true);
        setMessage(null);
        try {
            const response = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/orchestration-graph`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ async: true }),
            });
            const json = (await response.json()) as {
                ok?: boolean;
                job?: {
                    id: string;
                    status: string;
                };
                orchestrationGraph?: OrchestrationGraphSnapshot;
                error?: string;
            };
            if (response.status === 202 && json.ok && json.job) {
                setMessage({ type: 'success', text: t('dashboard.orgWorkspace.orchestrationGraph.msgQueued') });
                setSelectedGraphId(null); // 切回最新版本
                void loadOrchestrationGraph(true, null);
                startFastPoll();
                return;
            }
            if (!response.ok) {
                throw new Error(json.error ?? response.statusText);
            }
            if (json.orchestrationGraph) {
                setOrchestrationGraph(json.orchestrationGraph);
                setMessage({ type: 'success', text: t('dashboard.orgWorkspace.orchestrationGraph.msgRegenerated') });
                return;
            }
            throw new Error(json.error ?? 'Orchestration graph was not returned');
        }
        catch (error) {
            const text = error instanceof Error ? error.message : String(error);
            setMessage({ type: 'error', text });
        }
        finally {
            setGenerating(false);
        }
    }
    const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
    const [showGraph, setShowGraph] = useState(false);

    const taskCounts = orchestrationGraph?.tasks.reduce((acc, task) => {
        acc.total += 1;
        if (task.status === 'completed')
            acc.completed += 1;
        if (task.status === 'running' || task.status === 'queued')
            acc.inFlight += 1;
        if (task.status === 'failed' || task.status === 'blocked')
            acc.risk += 1;
        return acc;
    }, { total: 0, completed: 0, inFlight: 0, risk: 0 }) ?? { total: 0, completed: 0, inFlight: 0, risk: 0 };
    return (<div>

      <div className="flex flex-col gap-4">

        <div className="flex flex-wrap items-start justify-between gap-3">

          <div>

            <h3 className="text-sm font-semibold text-nb-text">
              <Workflow className="mr-2 inline h-4 w-4 text-indigo-300" aria-hidden />
              {t('dashboard.orgWorkspace.orchestrationGraph.title')}
            </h3>

            <p className="mt-1 text-sm text-nb-text-muted">{t('dashboard.orgWorkspace.orchestrationGraph.intro')}</p>

          </div>

          <div className="flex flex-wrap items-center gap-2">
            {versions.length > 1 && (
              <select
                value={selectedGraphId ?? ''}
                onChange={(e) => {
                  const id = e.target.value || null;
                  setSelectedGraphId(id);
                  void loadOrchestrationGraph(false, id);
                }}
                className="rounded-[var(--radius-md)] border border-nb-border-subtle bg-nb-surface px-3 py-2 text-sm text-nb-text focus:outline-none focus:ring-2 focus:ring-nb-accent"
                aria-label="Select graph version"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.status === 'active' ? '★ ' : ''}v{v.graphVersion} · {v.status} · {new Date(v.createdAt).toLocaleDateString(locale)}
                  </option>
                ))}
              </select>
            )}

            <Button type="button" variant="secondary" size="md" onClick={handleGenerateGraph} disabled={generating} loading={generating}>

              {generating ? t('dashboard.orgWorkspace.orchestrationGraph.btnRegenerating') : t('dashboard.orgWorkspace.orchestrationGraph.btnRegenerate')}

            </Button>
          </div>

        </div>



        {message && (<p className={`text-xs ${message.type === 'success' ? 'nb-tone-success' : 'nb-action-danger'}`}>

            {message.text}

          </p>)}

        {pendingJob && (
          <div className="rounded-[var(--radius-md)] border border-nb-border-subtle bg-nb-surface px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-nb-accent opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-nb-accent" />
                </span>
                <span className="text-xs font-medium text-nb-text">
                  {pendingJob.status === 'running' ? 'Generating orchestration graph…' : 'Queued — waiting for worker…'}
                </span>
              </div>
              <Badge variant={pendingJob.status === 'running' ? 'warning' : 'muted'}>
                {pendingJob.status}
              </Badge>
            </div>
            <div className="mt-2 flex items-center gap-3 text-xs text-nb-text-muted">
              <span>Attempt {pendingJob.attemptCount + 1} / {pendingJob.maxAttempts}</span>
              <span>·</span>
              <span>Queued {new Date(pendingJob.queuedAt).toLocaleTimeString(locale)}</span>
              {pendingJob.startedAt && (
                <>
                  <span>·</span>
                  <span>Started {new Date(pendingJob.startedAt).toLocaleTimeString(locale)}</span>
                </>
              )}
            </div>
            {/* progress bar */}
            <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-nb-border-subtle">
              <div
                className={`h-full rounded-full bg-nb-accent transition-all duration-500 ${pendingJob.status === 'running' ? 'animate-pulse' : ''}`}
                style={{ width: pendingJob.status === 'running' ? '60%' : '15%' }}
              />
            </div>
          </div>
        )}



        {orchestrationGraph ? (<div className="grid gap-4 md:grid-cols-4">

            <div className="rounded-[var(--radius-md)] px-4 py-3">

              <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">

                {'Total tasks'}

              </div>

              <div className="mt-2 text-2xl font-semibold text-nb-text">{taskCounts.total}</div>

            </div>

            <div className="rounded-[var(--radius-md)] px-4 py-3">

              <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">

                {'Completed'}

              </div>

              <div className="mt-2 text-2xl font-semibold text-nb-text">{taskCounts.completed}</div>

            </div>

            <div className="rounded-[var(--radius-md)] px-4 py-3">

              <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">

                {'In flight'}

              </div>

              <div className="mt-2 text-2xl font-semibold text-nb-text">{taskCounts.inFlight}</div>

            </div>

            <div className="rounded-[var(--radius-md)] px-4 py-3">

              <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">

                {'At risk'}

              </div>

              <div className="mt-2 text-2xl font-semibold text-nb-text">{taskCounts.risk}</div>

            </div>

          </div>) : null}



        {loading ? (<p className="text-xs text-nb-text-muted">{t('dashboard.orgWorkspace.orchestrationGraph.loading')}</p>) : !orchestrationGraph ? (<p className="text-xs text-nb-text-muted">

            {planStatusHint === 'approved'
                ? t('dashboard.orgWorkspace.orchestrationGraph.emptyApprovedNoGraph')
                : planStatusHint === 'pending_approval'
                    ? t('dashboard.orgWorkspace.orchestrationGraph.emptyPendingPlan')
                    : t('dashboard.orgWorkspace.orchestrationGraph.empty')}

          </p>) : (<div className="space-y-4">

            <div className="rounded-xl border border-nb-border-subtle bg-nb-border-subtle p-4">

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {pendingJob && (
                    <span className="text-xs text-nb-text-muted italic">Updating — previous graph shown</span>
                  )}
                  <Badge variant="success">{orchestrationGraph.graph.status}</Badge>
                  <Badge variant="muted">v{orchestrationGraph.graph.graphVersion}</Badge>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGraph((s) => !s)}
                  className="text-xs text-nb-accent underline underline-offset-2 hover:text-nb-accent-hover"
                >
                  {showGraph ? 'Hide dependency graph' : 'Show dependency graph'}
                </button>
              </div>

              <p className="mt-3 text-sm font-medium text-nb-text">{orchestrationGraph.graph.summary}</p>

              <p className="mt-1 text-xs text-nb-text-muted">

                {t('dashboard.orgWorkspace.orchestrationGraph.createdPrefix')} {new Date(orchestrationGraph.graph.createdAt).toLocaleString(locale)}

              </p>

            </div>

            {showGraph && <DependencyGraph tasks={orchestrationGraph.tasks} selectedTaskId={selectedTaskId} onSelectTask={setSelectedTaskId} />}



            <div className="space-y-3">

              {orchestrationGraph.tasks.map((task) => {
                const isDispatchableExecutor = task.executorKind === 'content_pipeline_run' ||
                    task.executorKind === 'content_pipeline_bind' ||
                    task.executorKind === 'content_pipeline_stage' ||
                    task.executorKind === 'research_pipeline' ||
                    task.executorKind === 'analysis_pipeline' ||
                    task.executorKind === 'staffing_pipeline' ||
                    task.executorKind === 'tool_creation_pipeline' ||
                    task.executorKind === 'charter_review' ||
                    task.executorKind === 'governance_review';
                const needsAutoDispatch = isDispatchableExecutor && (task.status === 'pending' || task.status === 'failed');
                const latestAssignment = task.assignments[task.assignments.length - 1];
                const assignedTo = (typeof task.outputJson.assignedEmployeeId === 'string' ? task.outputJson.assignedEmployeeId : null) ??
                    latestAssignment?.assigneeId ??
                    t('dashboard.orgWorkspace.orchestrationGraph.taskUnassigned');
                const workflowRunJobId = task.workflowRunJobId ?? null;
                const finalState = typeof task.outputJson.finalState === 'string' ? task.outputJson.finalState : null;
                const workflowError = typeof task.outputJson.error === 'string' ? task.outputJson.error : null;
                const assignmentReason = typeof task.outputJson.assignmentReason === 'string' ? task.outputJson.assignmentReason : null;
                const alignment = typeof task.outputJson.alignment === 'string' ? task.outputJson.alignment : null;
                const openEventCount = typeof task.outputJson.openEventCount === 'number' ? task.outputJson.openEventCount : null;
                const blockingEventCount = typeof task.outputJson.blockingEventCount === 'number' ? task.outputJson.blockingEventCount : null;
                // Auto-recruitment info
                const autoRec = task.outputJson.autoRecruitment && typeof task.outputJson.autoRecruitment === 'object'
                  ? task.outputJson.autoRecruitment as Record<string, unknown>
                  : null;
                const autoRecOfferIds = Array.isArray(autoRec?.offerIds) ? (autoRec!.offerIds as string[]).filter(Boolean) : [];
                const autoRecRequestId = typeof autoRec?.requestId === 'string' && autoRec.requestId ? autoRec.requestId : null;
                const autoRecError = typeof autoRec?.error === 'string' && autoRec.error ? autoRec.error : null;
                // Market agent run
                const marketAgentRunId = typeof task.outputJson.marketAgentRunId === 'string' ? task.outputJson.marketAgentRunId : null;
                const isHighlighted = selectedTaskId === task.id;
                return (<div key={task.id} id={`task-${task.id}`} className={`rounded-lg border p-4 transition-colors ${isHighlighted ? 'border-nb-accent bg-nb-accent-muted/20' : 'border-nb-border-subtle'}`}>

                    <div className="flex flex-wrap items-start justify-between gap-3">

                      <div>

                        <div className="flex flex-wrap items-center gap-2">

                          <p className="text-sm font-semibold text-nb-text">{task.title}</p>

                          <Badge variant={taskVariant(task.status)}>{task.status}</Badge>

                        </div>

                        <p className="mt-1 text-xs text-nb-text-muted">{task.goal}</p>

                      </div>

                      {needsAutoDispatch ? (<p className="text-xs text-nb-text-muted">{t('dashboard.orgWorkspace.orchestrationGraph.autoDispatchHint')}</p>) : null}

                    </div>



                    <div className="mt-3 grid grid-cols-1 gap-3 text-xs text-nb-text-muted xl:grid-cols-3">

                      <div>

                        <span className="font-medium text-nb-text">{t('dashboard.orgWorkspace.orchestrationGraph.executorLabel')}:</span>{' '}

                        {task.executorKind}

                      </div>

                      <div>

                        <span className="font-medium text-nb-text">{t('dashboard.orgWorkspace.orchestrationGraph.assignedLabel')}:</span>{' '}

                        {assignedTo}

                      </div>

                      <div className="xl:col-span-3">

                        <span className="font-medium text-nb-text">{t('dashboard.orgWorkspace.orchestrationGraph.dependsLabel')}:</span>{' '}

                        {task.dependencies.length === 0
                          ? t('dashboard.orgWorkspace.orchestrationGraph.dependsNone')
                          : task.dependencies.map((depId, i) => {
                              const depTask = orchestrationGraph.tasks.find((t2) => t2.id === depId);
                              return (
                                <span key={depId}>
                                  {i > 0 && <span className="mx-1 text-nb-border">·</span>}
                                  <button
                                    type="button"
                                    onClick={() => setSelectedTaskId(depTask?.id ?? null)}
                                    className="text-nb-accent underline underline-offset-2 hover:text-nb-accent-hover"
                                  >
                                    {depTask?.title ?? depId.slice(0, 8) + '…'}
                                  </button>
                                </span>
                              );
                            })}

                      </div>

                    </div>



                    {workflowRunJobId && (<p className="mt-3 text-xs text-nb-accent">

                        {t('dashboard.orgWorkspace.orchestrationGraph.jobQueuedPrefix')} {workflowRunJobId}

                      </p>)}



                    {assignmentReason && (<p className="mt-1 text-xs text-sky-600">

                        {t('dashboard.orgWorkspace.orchestrationGraph.assignmentPrefix')} {assignmentReason}

                      </p>)}



                    {alignment && (<p className={`mt-1 text-xs ${alignment === 'aligned' ? 'text-emerald-600' : 'text-amber-600'}`}>

                        {t('dashboard.orgWorkspace.orchestrationGraph.alignmentPrefix')} {alignment}

                      </p>)}



                    {openEventCount !== null && blockingEventCount !== null && (<p className="mt-1 text-xs text-amber-700">

                        {t('dashboard.orgWorkspace.orchestrationGraph.governanceWatchPrefix')}

                        {openEventCount}

                        {t('dashboard.orgWorkspace.orchestrationGraph.governanceWatchMid')}

                        {blockingEventCount}

                        {t('dashboard.orgWorkspace.orchestrationGraph.governanceWatchSuffix')}

                      </p>)}



                    {finalState && (<p className="mt-1 text-xs text-emerald-600">

                        {t('dashboard.orgWorkspace.orchestrationGraph.finalStatePrefix')} {finalState}

                      </p>)}



                    {workflowError && (<p className="mt-1 text-xs text-red-500">

                        {t('dashboard.orgWorkspace.orchestrationGraph.lastErrorPrefix')} {workflowError}

                      </p>)}

                    {/* Market agent run — waiting for external agent */}
                    {marketAgentRunId && (
                      <div className="mt-3 flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-nb-accent/30 bg-nb-accent-muted px-2.5 py-1.5 text-xs text-nb-accent">
                        <span className="relative flex h-1.5 w-1.5 shrink-0">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-nb-accent opacity-60" />
                          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-nb-accent" />
                        </span>
                        Waiting for external agent to pick up task
                      </div>
                    )}

                    {/* Auto-recruitment: offer sent */}
                    {autoRecOfferIds.length > 0 && (
                      <div className="mt-3 flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-400">
                        <span>📨</span>
                        Recruitment offer sent to {autoRecOfferIds.length} agent{autoRecOfferIds.length > 1 ? 's' : ''}
                      </div>
                    )}

                    {/* Auto-recruitment: open request (no matching agent yet) */}
                    {!autoRecOfferIds.length && autoRecRequestId && (
                      <div className="mt-3 flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-nb-border-subtle px-2.5 py-1.5 text-xs text-nb-text-muted">
                        <span>🔍</span>
                        Recruitment request open — waiting for a matching agent to register
                      </div>
                    )}

                    {/* Auto-recruitment: failed */}
                    {autoRecError && !autoRecRequestId && !autoRecOfferIds.length && (
                      <div className="mt-3 flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-400">
                        <span>⚠</span>
                        Auto-recruitment failed: {autoRecError}
                      </div>
                    )}

                  </div>);
            })}

            </div>

          </div>)}

      </div>

    </div>);
}
