export type ExecutionFailureCode =
  | 'assignment_missing'
  | 'model_error'
  | 'policy_blocked'
  | 'external_timeout'
  | 'validation_failed'
  | 'unknown';

function containsAny(text: string, terms: string[]): boolean {
  return terms.some((term) => text.includes(term));
}

export function classifyExecutionFailureCode(errorMessage: string): ExecutionFailureCode {
  const msg = errorMessage.trim().toLowerCase();
  if (!msg) {
    return 'unknown';
  }
  if (containsAny(msg, ['no autonomous assignee', 'missing capability', 'assignee'])) {
    return 'assignment_missing';
  }
  if (containsAny(msg, ['policy_blocked', 'budget cap', 'risk threshold', 'dispatch gate'])) {
    return 'policy_blocked';
  }
  if (containsAny(msg, ['validation failed', 'invalid', 'missing or invalid'])) {
    return 'validation_failed';
  }
  if (containsAny(msg, ['timeout', 'timed out', 'gateway timeout'])) {
    return 'external_timeout';
  }
  if (
    containsAny(msg, [
      'openai',
      'anthropic',
      'gemini',
      'deepseek',
      'adapter',
      'model',
      'llm',
      'api error',
      'api not configured',
    ])
  ) {
    return 'model_error';
  }
  return 'unknown';
}

