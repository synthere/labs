import { describe, expect, it } from 'vitest';

import { parseCompiledTasks } from './execution-plan-schema';

describe('parseCompiledTasks - tool_creation_pipeline normalization', () => {
  it('passes through tool_creation_pipeline task with valid pipelineStage', () => {
    const tasks = parseCompiledTasks([
      {
        taskKey: 'ship_tool_build',
        taskType: 'execution',
        executorKind: 'tool_creation_pipeline',
        title: 'Ship MCP tool - build',
        goal: 'Implement the MCP wrapper',
        priority: 'high',
        inputJson: { pipelineStage: 'build', strategicPlanId: 'plan-1' },
        dependencies: ['ship_tool_design'],
      },
    ]);

    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({
      taskKey: 'ship_tool_build',
      executorKind: 'tool_creation_pipeline',
      inputJson: { pipelineStage: 'build', strategicPlanId: 'plan-1' },
      dependencies: ['ship_tool_design'],
    });
  });

  it('lowercases and trims valid pipelineStage', () => {
    const tasks = parseCompiledTasks([
      {
        taskKey: 'ship_tool',
        taskType: 'execution',
        executorKind: 'tool_creation_pipeline',
        title: 'Ship MCP tool',
        goal: 'Implement',
        priority: 'high',
        inputJson: { pipelineStage: '  DESIGN ' },
      },
    ]);

    expect(tasks).toHaveLength(1);
    expect(tasks[0].inputJson).toMatchObject({ pipelineStage: 'design' });
  });

  it('expands tool_creation_pipeline task into design/build/verify/release when pipelineStage is missing', () => {
    const tasks = parseCompiledTasks([
      {
        taskKey: 'ship_tool',
        taskType: 'execution',
        executorKind: 'tool_creation_pipeline',
        title: 'Ship MCP tool',
        goal: 'Deliver plugin surface',
        priority: 'high',
        inputJson: { strategicPlanId: 'plan-1' },
        dependencies: ['charter_alignment_review'],
      },
    ]);

    expect(tasks).toHaveLength(4);
    expect(tasks.map((t) => t.taskKey)).toEqual([
      'ship_tool_design',
      'ship_tool_build',
      'ship_tool_verify',
      'ship_tool_release',
    ]);
    expect(tasks.map((t) => (t.inputJson as Record<string, unknown>).pipelineStage)).toEqual([
      'design',
      'build',
      'verify',
      'release',
    ]);
    expect(tasks[0].dependencies).toEqual(['charter_alignment_review']);
    expect(tasks[1].dependencies).toEqual(['ship_tool_design']);
    expect(tasks[2].dependencies).toEqual(['ship_tool_build']);
    expect(tasks[3].dependencies).toEqual(['ship_tool_verify']);
    expect(tasks.every((t) => t.executorKind === 'tool_creation_pipeline')).toBe(true);
  });

  it('expands when pipelineStage is an unknown value', () => {
    const tasks = parseCompiledTasks([
      {
        taskKey: 'ship_tool',
        taskType: 'execution',
        executorKind: 'tool_creation_pipeline',
        title: 'Ship MCP tool',
        goal: 'Deliver plugin surface',
        priority: 'medium',
        inputJson: { pipelineStage: 'kickoff' },
      },
    ]);

    expect(tasks).toHaveLength(4);
    expect(tasks.map((t) => (t.inputJson as Record<string, unknown>).pipelineStage)).toEqual([
      'design',
      'build',
      'verify',
      'release',
    ]);
  });

  it('leaves non tool_creation_pipeline tasks untouched', () => {
    const tasks = parseCompiledTasks([
      {
        taskKey: 'content_task',
        taskType: 'execution',
        executorKind: 'content_pipeline_run',
        title: 'Content publishing',
        goal: 'Publish article',
        priority: 'medium',
        inputJson: {},
      },
    ]);

    expect(tasks).toHaveLength(1);
    expect(tasks[0].executorKind).toBe('content_pipeline_run');
  });
});
