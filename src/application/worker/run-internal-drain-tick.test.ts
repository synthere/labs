import { beforeEach, describe, expect, it, vi } from 'vitest';

const processAiHeadRemindersUseCase = vi.hoisted(() => vi.fn());
const drainStrategicPlanJobsUseCase = vi.hoisted(() => vi.fn());
const drainOrchestrationGraphJobsUseCase = vi.hoisted(() => vi.fn());
const drainTaskRunJobsUseCase = vi.hoisted(() => vi.fn());
const drainOrchestrationGraphTasksUseCase = vi.hoisted(() => vi.fn());
const drainOrganizationMetricsJobsUseCase = vi.hoisted(() => vi.fn());

vi.mock('@/application/ai-head/process-ai-head-reminders', () => ({
  processAiHeadRemindersUseCase,
}));
vi.mock('@/application/planning/drain-strategic-plan-jobs', () => ({
  drainStrategicPlanJobsUseCase,
}));
vi.mock('@/application/execution/drain-orchestration-graph-jobs', () => ({
  drainOrchestrationGraphJobsUseCase,
}));
vi.mock('@/application/execution/drain-task-run-jobs', () => ({
  drainTaskRunJobsUseCase,
}));
vi.mock('@/application/execution/drain-orchestration-graph-tasks', () => ({
  drainOrchestrationGraphTasksUseCase,
}));
vi.mock('@/application/metrics/drain-organization-metrics-jobs', () => ({
  drainOrganizationMetricsJobsUseCase,
}));

import { runInternalDrainTick } from './run-internal-drain-tick';

describe('runInternalDrainTick', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    processAiHeadRemindersUseCase.mockResolvedValue(undefined);
    drainStrategicPlanJobsUseCase.mockResolvedValue({ ok: true });
    drainOrchestrationGraphJobsUseCase.mockResolvedValue({ ok: true });
    drainTaskRunJobsUseCase.mockResolvedValue({ ok: true });
    drainOrchestrationGraphTasksUseCase.mockResolvedValue({ ok: true });
    drainOrganizationMetricsJobsUseCase.mockResolvedValue({ ok: true });
  });

  it('invokes steps in order with normalized limit', async () => {
    const order: string[] = [];
    processAiHeadRemindersUseCase.mockImplementation(async () => {
      order.push('a');
    });
    drainStrategicPlanJobsUseCase.mockImplementation(async () => {
      order.push('b');
    });
    drainOrchestrationGraphJobsUseCase.mockImplementation(async () => {
      order.push('c');
    });
    drainTaskRunJobsUseCase.mockImplementation(async () => {
      order.push('d');
    });
    drainOrchestrationGraphTasksUseCase.mockImplementation(async () => {
      order.push('e');
    });
    drainOrganizationMetricsJobsUseCase.mockImplementation(async () => {
      order.push('f');
    });

    const result = await runInternalDrainTick(7);

    expect(order).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(processAiHeadRemindersUseCase).toHaveBeenCalledWith({ limit: 7 });
    expect(drainStrategicPlanJobsUseCase).toHaveBeenCalledWith(7);
    expect(drainOrchestrationGraphJobsUseCase).toHaveBeenCalledWith(7);
    expect(drainTaskRunJobsUseCase).toHaveBeenCalledWith(7);
    expect(drainOrchestrationGraphTasksUseCase).toHaveBeenCalledWith(7);
    expect(drainOrganizationMetricsJobsUseCase).toHaveBeenCalledWith(7);
    expect(result.errors).toHaveLength(0);
    expect(result.limit).toBe(7);
  });

  it('continues after a step throws and records errors', async () => {
    processAiHeadRemindersUseCase.mockRejectedValue(new Error('boom-head'));
    drainStrategicPlanJobsUseCase.mockRejectedValue(new Error('boom-plan'));
    drainTaskRunJobsUseCase.mockResolvedValue(undefined);
    drainOrchestrationGraphTasksUseCase.mockResolvedValue(undefined);
    drainOrganizationMetricsJobsUseCase.mockResolvedValue(undefined);

    const result = await runInternalDrainTick(5);

    expect(processAiHeadRemindersUseCase).toHaveBeenCalled();
    expect(drainStrategicPlanJobsUseCase).toHaveBeenCalled();
    expect(drainOrchestrationGraphJobsUseCase).toHaveBeenCalled();
    expect(drainTaskRunJobsUseCase).toHaveBeenCalled();
    expect(drainOrchestrationGraphTasksUseCase).toHaveBeenCalled();
    expect(drainOrganizationMetricsJobsUseCase).toHaveBeenCalled();
    expect(result.errors).toHaveLength(2);
    expect(result.errors[0]?.step).toBe('processAiHeadReminders');
    expect(result.errors[0]?.message).toBe('boom-head');
    expect(result.errors[1]?.step).toBe('drainStrategicPlanJobs');
    expect(result.errors[1]?.message).toBe('boom-plan');
  });
});
