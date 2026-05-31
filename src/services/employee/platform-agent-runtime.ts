/**
 * @file platform-agent-runtime.ts
 * @brief 平台自建员工：单步 AgentRuntime，底层使用 AIAdapter（LLM/生图）
 */

import type { AIAdapter } from '@/services/ai/ai-adapter';
import { withRetry } from '@/services/ai/ai-adapter';
import { getAdapterForEmployee } from '@/services/employee/employee-runtime';
import type {
  EmployeeAgent,
  EmployeeAgentRunInput,
  EmployeeAgentRunResult,
} from '@/types/employee-agent';
import { isContentVisualBuildStep } from '@/types/workflow-phase';

export function createPlatformAgentRuntime(
  employeeId: string,
  adapterOverride?: AIAdapter,
): EmployeeAgent {
  return {
    async run(input: EmployeeAgentRunInput): Promise<EmployeeAgentRunResult> {
      if (input.employeeId !== employeeId) {
        throw new Error('employeeId mismatch in PlatformAgentRuntime');
      }

      const adapter = adapterOverride ?? (await getAdapterForEmployee(employeeId));

      if (isContentVisualBuildStep(input.stepKind, input.phaseDetail)) {
        const n = input.visualRepeatCount ?? 1;
        const images: string[] = [];
        for (let i = 0; i < n; i++) {
          const prompt = `${input.mergedPrompt}\n\n${input.userMessage} — 第 ${i + 1}/${n} 张`;
          const url = await withRetry(() => adapter.generateImage(prompt), 3, 200);
          images.push(url);
        }
        return { images };
      }

      const text = await withRetry(
        () => adapter.chat(input.mergedPrompt, input.userMessage),
        3,
        200,
      );
      return { text };
    },
  };
}
