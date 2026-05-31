/**
 * @file a2a-employee-connector.ts
 * @brief 市场代理员工：通过 A2A 协议（@a2a-js/sdk）连接远端 Agent
 */

import type { MessageSendParams, Task } from '@a2a-js/sdk';
import {
  ClientFactory,
  ClientFactoryOptions,
  DefaultAgentCardResolver,
  JsonRpcTransportFactory,
  RestTransportFactory,
} from '@a2a-js/sdk/client';
import type {
  EmployeeAgent,
  EmployeeAgentRunInput,
  EmployeeAgentRunResult,
} from '@/types/employee-agent';
import type { MarketAgentA2AConfig } from '@/services/employee/market-agent-connector-config';
import { isContentVisualBuildStep } from '@/types/workflow-phase';

const POLL_INTERVAL_MS = 1500;
const TASK_TIMEOUT_MS = 120_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createAuthFetch(
  apiKey: string | undefined,
  authHeader: string,
): typeof fetch {
  return (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    if (apiKey !== undefined && apiKey !== '') {
      if (authHeader.toLowerCase() === 'authorization') {
        headers.set('Authorization', `Bearer ${apiKey}`);
      } else {
        headers.set(authHeader, apiKey);
      }
    }
    return fetch(input, { ...init, headers });
  };
}

function createA2AClientFactory(config: MarketAgentA2AConfig): ClientFactory {
  const authFetch = createAuthFetch(config.apiKey, config.authHeader ?? 'Authorization');
  const transports = [
    new JsonRpcTransportFactory({ fetchImpl: authFetch }),
    new RestTransportFactory({ fetchImpl: authFetch }),
  ];
  const cardResolver = new DefaultAgentCardResolver({ fetchImpl: authFetch });
  return new ClientFactory(
    ClientFactoryOptions.createFrom(ClientFactoryOptions.default, {
      transports,
      cardResolver,
    }),
  );
}

function extractTextFromMessage(message: { parts?: { kind: string; text?: string }[] }): string {
  const parts = message.parts ?? [];
  const texts: string[] = [];
  for (const p of parts) {
    if (p.kind !== 'text') {
      continue;
    }
    const t = p.text;
    if (typeof t === 'string') {
      texts.push(t);
    }
  }
  return texts.join('\n');
}

function extractUrisFromParts(parts: { kind: string; file?: { uri?: string } }[]): string[] {
  const uris: string[] = [];
  for (const p of parts) {
    if (p.kind === 'file' && p.file && 'uri' in p.file && p.file.uri) {
      uris.push(p.file.uri);
    }
  }
  return uris;
}

function collectFromTask(task: Task): { text: string; imageUrls: string[] } {
  const textChunks: string[] = [];
  const imageUrls: string[] = [];

  if (task.artifacts) {
    for (const art of task.artifacts) {
      for (const p of art.parts) {
        if (p.kind === 'text' && 'text' in p) {
          textChunks.push(p.text);
        }
        if (p.kind === 'file' && 'file' in p && p.file && 'uri' in p.file && p.file.uri) {
          imageUrls.push(p.file.uri);
        }
      }
    }
  }

  const statusMsg = task.status?.message;
  if (statusMsg?.parts) {
    for (const p of statusMsg.parts) {
      if (p.kind === 'text' && 'text' in p) {
        textChunks.push(p.text);
      }
      if (p.kind === 'file' && 'file' in p && p.file && 'uri' in p.file && p.file.uri) {
        imageUrls.push(p.file.uri);
      }
    }
  }

  return { text: textChunks.join('\n'), imageUrls };
}

async function awaitTaskCompletion(
  client: { getTask: (params: { id: string; historyLength?: number }) => Promise<Task> },
  taskId: string,
): Promise<Task> {
  const deadline = Date.now() + TASK_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const task = await client.getTask({ id: taskId, historyLength: 32 });
    const state = task.status.state;
    if (
      state === 'completed' ||
      state === 'failed' ||
      state === 'canceled' ||
      state === 'rejected'
    ) {
      return task;
    }
    if (state === 'input-required' || state === 'auth-required') {
      throw new Error(`A2A task requires input or auth (state=${state})`);
    }
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error('A2A task timed out waiting for completion');
}

function parseJsonImageArray(text: string): string[] | null {
  try {
    const parsed = JSON.parse(text) as unknown;
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) {
      return parsed as string[];
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function createA2AEmployeeConnector(
  employeeId: string,
  config: MarketAgentA2AConfig,
): EmployeeAgent {
  return {
    async run(input: EmployeeAgentRunInput): Promise<EmployeeAgentRunResult> {
      if (input.employeeId !== employeeId) {
        throw new Error('employeeId mismatch in A2AEmployeeConnector');
      }

      const factory = createA2AClientFactory(config);
      const path = config.agentCardPath;
      const a2aBaseUrl = config.a2aBaseUrl;
      if (!a2aBaseUrl || a2aBaseUrl.trim() === '') {
        throw new Error('A2A employee connector requires a2aBaseUrl (or legacy apiEndpoint) in modelConfig');
      }
      const client = await factory.createFromUrl(
        a2aBaseUrl,
        path !== undefined && path !== '' ? path : undefined,
      );

      const userText = [
        `[nexora.stepKind]=${input.stepKind}`,
        `[nexora.phaseDetail]=${input.phaseDetail}`,
        `[nexora.executionTaskId]=${input.executionTaskId}`,
        `[nexora.organizationId]=${input.organizationId}`,
        '',
        '--- instructions (system merged) ---',
        input.mergedPrompt,
        '',
        '--- user message ---',
        input.userMessage,
        isContentVisualBuildStep(input.stepKind, input.phaseDetail) && input.visualRepeatCount
          ? `\n[nexora.visualRepeatCount]=${input.visualRepeatCount}`
          : '',
      ].join('\n');

      const sendParams: MessageSendParams = {
        configuration: {
          blocking: true,
        },
        message: {
          kind: 'message',
          messageId: crypto.randomUUID(),
          role: 'user',
          parts: [{ kind: 'text', text: userText }],
          metadata: {
            nexora: {
              stepKind: input.stepKind,
              phaseDetail: input.phaseDetail,
              executionTaskId: input.executionTaskId,
              organizationId: input.organizationId,
              employeeId: input.employeeId,
              visualRepeatCount: input.visualRepeatCount,
            },
          },
        },
        metadata: {
          nexora: {
            stepKind: input.stepKind,
            phaseDetail: input.phaseDetail,
            executionTaskId: input.executionTaskId,
          },
        },
      };

      const result = await client.sendMessage(sendParams);

      if (result.kind === 'message') {
        const text = extractTextFromMessage(result);
        if (isContentVisualBuildStep(input.stepKind, input.phaseDetail)) {
          const fromJson = parseJsonImageArray(text);
          if (fromJson !== null && fromJson.length > 0) {
            return { images: fromJson };
          }
          const uris = extractUrisFromParts(
            result.parts as { kind: string; file?: { uri?: string } }[],
          );
          if (uris.length > 0) {
            return { images: uris };
          }
        }
        return { text };
      }

      if (result.kind === 'task') {
        let task = result;
        if (task.status.state !== 'completed' && task.status.state !== 'failed') {
          task = await awaitTaskCompletion(client, task.id);
        }
        if (task.status.state === 'failed' || task.status.state === 'rejected') {
          throw new Error(`A2A task failed: ${task.status.state}`);
        }
        const { text, imageUrls } = collectFromTask(task);
        if (isContentVisualBuildStep(input.stepKind, input.phaseDetail)) {
          const fromJson = parseJsonImageArray(text);
          if (fromJson !== null && fromJson.length > 0) {
            return { images: fromJson };
          }
          if (imageUrls.length > 0) {
            return { images: imageUrls };
          }
        }
        return { text };
      }

      throw new Error('Unexpected A2A sendMessage result shape');
    },
  };
}
