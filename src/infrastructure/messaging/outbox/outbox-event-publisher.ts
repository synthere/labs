import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ApplicationEvent,
  ApplicationEventPublisher,
} from '@/application/shared/event-publisher';

type SupabaseClientFactory = () => Promise<SupabaseClient>;

function pickString(
  obj: Record<string, unknown>,
  keys: string[],
): string | null {
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === 'string' && value.trim() !== '') {
      return value;
    }
  }
  return null;
}

export class OutboxEventPublisher implements ApplicationEventPublisher {
  constructor(
    private readonly clientFactory: SupabaseClientFactory = async () => getWorkflowDbClientOrServer(),
  ) {}

  private async getClient(): Promise<SupabaseClient> {
    return this.clientFactory();
  }

  async publish<TPayload extends Record<string, unknown>>(
    event: ApplicationEvent<TPayload>,
  ): Promise<void> {
    const supabase = await this.getClient();
    const payload = event.payload as Record<string, unknown>;
    const organizationId = pickString(payload, ['organizationId', 'orgId']);
    const aggregateId = pickString(payload, ['jobId', 'executionTaskId']) ?? event.name;
    const aggregateType = pickString(payload, ['aggregateType']) ?? 'task';

    const { error } = await supabase.from('outbox_events').insert({
      organization_id: organizationId,
      aggregate_type: aggregateType,
      aggregate_id: aggregateId,
      event_name: event.name,
      payload,
      status: 'pending',
      attempt_count: 0,
      available_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    if (error) {
      throw new Error(`Failed to publish outbox event: ${error.message}`);
    }
  }
}