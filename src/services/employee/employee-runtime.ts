/**
 * @file employee-runtime.ts
 * @brief Resolve AI adapter and merged system prompts from DB (employee + org).
 */

import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import { createAdapter, type AIAdapter, type ModelProvider } from '@/services/ai/ai-adapter';
import { generateSystemPrompt } from '@/services/organization/role-management';

export interface OrganizationPromptFields {
  ethicalBoundaries: string;
}

/**
 * Load organization fields used in merged prompts.
 */
export async function fetchOrganizationPromptFields(
  orgId: string,
): Promise<OrganizationPromptFields> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('organizations')
    .select('ethical_boundaries')
    .eq('id', orgId)
    .single();

  if (error || !data) {
    return {
      ethicalBoundaries: '',
    };
  }

  const row = data as Record<string, unknown>;
  return {
    ethicalBoundaries: String(row.ethical_boundaries ?? ''),
  };
}

/**
 * Create an AI adapter for a platform-built employee using model_config.modelProvider.
 */
export async function getAdapterForEmployee(employeeId: string): Promise<AIAdapter> {
  if (!employeeId || employeeId.trim() === '') {
    throw new Error('employeeId is required');
  }

  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('ai_employees')
    .select('model_config')
    .eq('id', employeeId)
    .single();

  if (error || !data) {
    throw new Error(`Failed to load employee adapter config: ${error?.message ?? 'not found'}`);
  }

  const cfg = (data as Record<string, unknown>).model_config as Record<string, unknown> | null;
  const provider = (cfg?.modelProvider as ModelProvider | undefined) ?? 'gpt';
  return createAdapter(provider);
}

/**
 * Build merged system prompt: role responsibility + org ethics + optional Guardian block.
 */
export async function buildMergedSystemPrompt(params: {
  employeeId: string;
  organizationId: string;
  stepRoleLabel: string;
  stepInstruction: string;
}): Promise<string> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data: emp, error: empErr } = await supabase
    .from('ai_employees')
    .select('model_config')
    .eq('id', params.employeeId)
    .single();

  if (empErr || !emp) {
    throw new Error(`Failed to load employee for prompt: ${empErr?.message ?? 'not found'}`);
  }

  const cfg = (emp as Record<string, unknown>).model_config as Record<string, unknown> | null;
  const customPrompt = (cfg?.systemPrompt as string | undefined) ?? '';

  const org = await fetchOrganizationPromptFields(params.organizationId);

  const base =
    customPrompt.trim() !== ''
      ? customPrompt
      : generateSystemPrompt('');

  const guardianBlock =
    org.ethicalBoundaries.trim() !== ''
      ? `\n\n[Guardian / 伦理边界]\n${org.ethicalBoundaries}`
      : '';

  return [
    base,
    `\n\n[当前步骤: ${params.stepRoleLabel}]`,
    params.stepInstruction,
    guardianBlock,
  ]
    .filter((s) => s.trim() !== '')
    .join('\n');
}
