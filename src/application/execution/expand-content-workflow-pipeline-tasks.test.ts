import { describe, expect, it } from 'vitest';
import { expandContentWorkflowPipelineTasks } from './expand-content-workflow-pipeline-tasks';

describe('expandContentWorkflowPipelineTasks', () => {
  it('inserts bind, topic/article/visual stages, then pipeline with linear dependencies', () => {
    const tasks = [
      {
        taskKey: 'a',
        taskType: 'execution' as const,
        executorKind: 'content_pipeline_run' as const,
        title: 'T',
        goal: 'G',
        priority: 'high',
        inputJson: { executionTaskId: 't1' },
        terminationConditionJson: {},
        ownerPolicyJson: {},
        dependencies: ['charter_alignment_review'],
        assignments: [],
      },
      {
        taskKey: 'b',
        taskType: 'planning' as const,
        executorKind: 'orchestration_graph_design' as const,
        title: 'Plan',
        goal: '',
        priority: 'medium',
        inputJson: {},
        terminationConditionJson: {},
        ownerPolicyJson: {},
        dependencies: [],
        assignments: [],
      },
    ];

    const out = expandContentWorkflowPipelineTasks(tasks);
    expect(out).toHaveLength(6);

    expect(out[0]).toMatchObject({
      taskKey: 'a__content_pipeline_bind',
      executorKind: 'content_pipeline_bind',
      dependencies: ['charter_alignment_review'],
    });
    expect(out[1]).toMatchObject({
      taskKey: 'a__stage_topic',
      executorKind: 'content_pipeline_stage',
      dependencies: ['a__content_pipeline_bind'],
    });
    expect(out[2]).toMatchObject({
      taskKey: 'a__stage_article',
      dependencies: ['a__stage_topic'],
    });
    expect(out[3]).toMatchObject({
      taskKey: 'a__stage_visual',
      dependencies: ['a__stage_article'],
    });
    expect(out[4]).toMatchObject({
      taskKey: 'a',
      executorKind: 'content_pipeline_run',
      dependencies: ['a__stage_visual'],
    });
    expect(out[5]).toBe(tasks[1]);
  });
});
