import type { OrchestrationGraphCreateInput } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';

/**
 * Deep-unification (appendix A): split each `content_pipeline_run` initiative task into
 * `content_pipeline_bind` → optional appendix A.2-style stages (`content_pipeline_stage`) →
 * `content_pipeline_run`. Stages are synchronous gates until runner work is split per phase.
 */
export type OrchestrationGraphCreateTask = OrchestrationGraphCreateInput['tasks'][number];

const BIND_SUFFIX = '__content_pipeline_bind';

const PIPELINE_STAGE_SUFFIXES = [
  { suffix: '__stage_topic', stage: 'topic' as const, label: 'Topic' },
  { suffix: '__stage_article', stage: 'article' as const, label: 'Article' },
  { suffix: '__stage_visual', stage: 'visual' as const, label: 'Visual' },
];

export function expandContentWorkflowPipelineTasks(
  tasks: OrchestrationGraphCreateTask[],
): OrchestrationGraphCreateTask[] {
  const expanded: OrchestrationGraphCreateTask[] = [];
  for (const task of tasks) {
    if (task.executorKind !== 'content_pipeline_run') {
      expanded.push(task);
      continue;
    }
    const baseDeps = task.dependencies ?? [];
    const bindTaskKey = `${task.taskKey}${BIND_SUFFIX}`;
    expanded.push({
      ...task,
      taskKey: bindTaskKey,
      executorKind: 'content_pipeline_bind',
      title: `Pipeline bind · ${task.title}`,
      goal: `Confirm task linkage before running the content pipeline: ${task.goal}`,
      dependencies: [...baseDeps],
    });

    let prevKey = bindTaskKey;
    for (const { suffix, stage, label } of PIPELINE_STAGE_SUFFIXES) {
      const stageKey = `${task.taskKey}${suffix}`;
      expanded.push({
        ...task,
        taskKey: stageKey,
        executorKind: 'content_pipeline_stage',
        title: `${label} · ${task.title}`,
        goal: `Stage ${stage} before automated pipeline execution: ${task.goal}`,
        inputJson: {
          ...(task.inputJson ?? {}),
          pipelineStage: stage,
        },
        dependencies: [prevKey],
      });
      prevKey = stageKey;
    }

    expanded.push({
      ...task,
      dependencies: [prevKey],
    });
  }
  return expanded;
}
