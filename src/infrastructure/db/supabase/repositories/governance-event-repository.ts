import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { GovernanceEvent } from '@/types/governance-event';
import type { SupabaseClient } from '@supabase/supabase-js';

type SupabaseClientFactory = () => Promise<SupabaseClient> | SupabaseClient;

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

function mapGovernanceEventRow(row: Record<string, unknown>): GovernanceEvent {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    sourceType: (row.source_type as string | null) ?? 'system',
    sourceId: (row.source_id as string | null) ?? undefined,
    severity: row.severity as GovernanceEvent['severity'],
    status: row.status as GovernanceEvent['status'],
    eventType: row.event_type as string,
    title: row.title as string,
    reason: (row.reason as string | null) ?? '',
    suggestedAction: (row.suggested_action as string | null) ?? '',
    detailsJson: asObject(row.details_json),
    requiresHumanAttention: Boolean(row.requires_human_attention),
    createdByUserId: (row.created_by_user_id as string | null) ?? undefined,
    resolvedByUserId: (row.resolved_by_user_id as string | null) ?? undefined,
    resolvedAt: (row.resolved_at as string | null) ?? undefined,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export class GovernanceEventRepository {
  constructor(
    private readonly clientFactory: SupabaseClientFactory = async () => getWorkflowDbClientOrServer(),
  ) {}

  private async getClient(): Promise<SupabaseClient> {
    return await this.clientFactory();
  }

  async listByOrganization(organizationId: string, limit = 20): Promise<GovernanceEvent[]> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('governance_events')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      throw new Error(`Failed to fetch governance events: ${error.message}`);
    }

    return ((data ?? []) as Array<Record<string, unknown>>).map(mapGovernanceEventRow);
  }

  async listAiHeadHumanReminders(limit = 20): Promise<GovernanceEvent[]> {
    const supabase = await this.getClient();
    const eligibleStatuses: GovernanceEvent['status'][] = [
      'open',
      'internal_reviewing',
      'acknowledged',
      'escalated_to_founder',
    ];

    const { data, error } = await supabase
      .from('governance_events')
      .select('*')
      .eq('event_type', 'ai_head.human_reminder')
      .in('status', eligibleStatuses)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      throw new Error(`Failed to fetch ai head reminders: ${error.message}`);
    }

    return ((data ?? []) as Array<Record<string, unknown>>).map(mapGovernanceEventRow);
  }

  async createEvent(input: {
    organizationId: string;
    sourceType: string;
    sourceId?: string | null;
    severity: GovernanceEvent['severity'];
    eventType: string;
    title: string;
    reason: string;
    suggestedAction?: string;
    detailsJson?: Record<string, unknown>;
    requiresHumanAttention?: boolean;
    createdByUserId?: string | null;
  }): Promise<GovernanceEvent> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('governance_events')
      .insert({
        organization_id: input.organizationId,
        source_type: input.sourceType,
        source_id: input.sourceId ?? null,
        severity: input.severity,
        status: (input.requiresHumanAttention ?? true)
          ? 'escalated_to_founder'
          : 'internal_reviewing',
        event_type: input.eventType,
        title: input.title,
        reason: input.reason,
        suggested_action: input.suggestedAction ?? '',
        details_json: input.detailsJson ?? {},
        requires_human_attention: input.requiresHumanAttention ?? true,
        created_by_user_id: input.createdByUserId ?? null,
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to create governance event: ${error?.message ?? 'insert failed'}`);
    }

    return mapGovernanceEventRow(data as Record<string, unknown>);
  }

  async resolveEvent(input: {
    eventId: string;
    resolvedByUserId: string;
    status?: Extract<
      GovernanceEvent['status'],
      'internal_resolved' | 'escalated_to_founder' | 'resolved' | 'dismissed'
    >;
    resolutionNote?: string;
  }): Promise<GovernanceEvent> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data: currentRow, error: currentError } = await supabase
      .from('governance_events')
      .select('details_json')
      .eq('id', input.eventId)
      .single();

    if (currentError || !currentRow) {
      throw new Error(`Failed to load governance event before resolve: ${currentError?.message ?? 'not found'}`);
    }

    const resolutionDetails = input.resolutionNote
      ? { ...asObject((currentRow as Record<string, unknown>).details_json), resolutionNote: input.resolutionNote }
      : asObject((currentRow as Record<string, unknown>).details_json);

    const { data, error } = await supabase
      .from('governance_events')
      .update({
        status: input.status ?? 'resolved',
        resolved_by_user_id: input.resolvedByUserId,
        resolved_at: now,
        updated_at: now,
        details_json: resolutionDetails,
      })
      .eq('id', input.eventId)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to resolve governance event: ${error?.message ?? 'update failed'}`);
    }

    return mapGovernanceEventRow(data as Record<string, unknown>);
  }
}

