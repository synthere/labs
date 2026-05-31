/**
 * @file employee-agent.ts
 * @brief EmployeeAgent 抽象 — 平台内 AgentRuntime 与 A2A 外部 Agent 的统一执行面
 */

import type { PhaseKind } from '@/types/workflow-phase';

export type EmployeeStepKind = PhaseKind;

export interface TentacleRunInput {
  executionTaskId: string;
  organizationId: string;
  employeeId: string;
  /** 与 WorkflowStepKind / market_agent_runs.step_kind 一致 */
  stepKind: PhaseKind;
  /** 开放字符串，允许空；与 market_agent_runs.phase_detail 一致 */
  phaseDetail: string;
  mergedPrompt: string;
  userMessage: string;
  /** 视觉步骤：并行生成配图次数（与 workflow config.imageCount.min 对齐） */
  visualRepeatCount?: number;
  nervesContractVersion?: 'v1';
  nervesTraceId?: string;
  nervesCorrelationId?: string;
  nervesCreatedAt?: string;
}

export interface TentacleRunResult {
  text?: string;
  images?: string[];
  nervesCompletedAt?: string;
  nervesTraceId?: string;
}

export interface EmployeeTentacle {
  run(input: TentacleRunInput): Promise<TentacleRunResult>;
}

export type EmployeeAgentRunInput = TentacleRunInput;
export type EmployeeAgentRunResult = TentacleRunResult;
export type EmployeeAgent = EmployeeTentacle;
