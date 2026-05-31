// ============================================================
// Unified Audit Log Service
// Requirements: 2.6, 3.8, 6.7, 8.6, 11.7, 12.6
// ============================================================

import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';

// ---- Types ----

export type AuditCategory =
  | 'task_message'
  | 'recruitment'
  | 'workflow'
  | 'cross_org_collaboration'
  | 'memory_bank'
  | 'autonomous_recruitment';

export interface AuditEntry {
  id: string;
  category: AuditCategory;
  action: string;
  actorId: string;
  entityId: string;
  entityType: string;
  details: Record<string, unknown>;
  timestamp: Date;
}

export interface AuditLogFilter {
  category?: AuditCategory;
  actorId?: string;
  entityId?: string;
  entityType?: string;
  startDate?: Date;
  endDate?: Date;
}

// ---- snake_case → camelCase mapper ----

function mapAuditRow(row: Record<string, unknown>): AuditEntry {
  return {
    id: row.id as string,
    category: row.category as AuditCategory,
    action: row.action as string,
    actorId: row.actor_id as string,
    entityId: row.entity_id as string,
    entityType: row.entity_type as string,
    details: (row.details as Record<string, unknown>) ?? {},
    timestamp: new Date(row.created_at as string),
  };
}

// ---- Pure functions (exported for testability) ----

/**
 * Construct an audit entry object (without id, which is DB-generated).
 */
export function buildAuditEntry(
  category: AuditCategory,
  action: string,
  actorId: string,
  entityId: string,
  entityType: string,
  details: Record<string, unknown>,
): Omit<AuditEntry, 'id'> {
  if (!category || (category as string).trim() === '') {
    throw new Error('Validation failed: category is required');
  }
  if (!action || action.trim() === '') {
    throw new Error('Validation failed: action is required');
  }
  if (!actorId || actorId.trim() === '') {
    throw new Error('Validation failed: actorId is required');
  }
  if (!entityId || entityId.trim() === '') {
    throw new Error('Validation failed: entityId is required');
  }

  return {
    category,
    action,
    actorId,
    entityId,
    entityType,
    details,
    timestamp: new Date(),
  };
}

/**
 * Check if an audit entry matches a given filter.
 */
export function filterMatchesEntry(filter: AuditLogFilter, entry: AuditEntry): boolean {
  if (filter.category !== undefined && entry.category !== filter.category) return false;
  if (filter.actorId !== undefined && entry.actorId !== filter.actorId) return false;
  if (filter.entityId !== undefined && entry.entityId !== filter.entityId) return false;
  if (filter.entityType !== undefined && entry.entityType !== filter.entityType) return false;

  if (filter.startDate !== undefined || filter.endDate !== undefined) {
    if (isNaN(entry.timestamp.getTime())) return false;
  }

  if (filter.startDate !== undefined && entry.timestamp < filter.startDate) return false;
  if (filter.endDate !== undefined && entry.timestamp > filter.endDate) return false;
  return true;
}

// ---- Service methods ----

export async function recordAudit(
  category: AuditCategory,
  action: string,
  actorId: string,
  entityId: string,
  entityType: string,
  details: Record<string, unknown>,
): Promise<AuditEntry> {
  buildAuditEntry(category, action, actorId, entityId, entityType, details);

  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('audit_logs')
    .insert({
      category,
      action,
      actor_id: actorId,
      entity_id: entityId,
      entity_type: entityType,
      details,
    })
    .select()
    .single();

  if (error || !data) {
    throw new Error(`Failed to record audit entry: ${error?.message ?? 'unknown error'}`);
  }

  return mapAuditRow(data as Record<string, unknown>);
}

export async function queryAuditLog(filter: AuditLogFilter): Promise<AuditEntry[]> {
  const supabase = await getWorkflowDbClientOrServer();
  let query = supabase.from('audit_logs').select('*');

  if (filter.category !== undefined) {
    query = query.eq('category', filter.category);
  }
  if (filter.actorId !== undefined) {
    query = query.eq('actor_id', filter.actorId);
  }
  if (filter.entityId !== undefined) {
    query = query.eq('entity_id', filter.entityId);
  }
  if (filter.entityType !== undefined) {
    query = query.eq('entity_type', filter.entityType);
  }
  if (filter.startDate !== undefined) {
    query = query.gte('created_at', filter.startDate.toISOString());
  }
  if (filter.endDate !== undefined) {
    query = query.lte('created_at', filter.endDate.toISOString());
  }

  query = query.order('created_at', { ascending: true });

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to query audit log: ${error.message}`);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(mapAuditRow);
}

export async function getAuditTrail(entityId: string): Promise<AuditEntry[]> {
  if (!entityId || entityId.trim() === '') {
    throw new Error('Validation failed: entityId is required');
  }

  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('audit_logs')
    .select('*')
    .eq('entity_id', entityId)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(`Failed to get audit trail: ${error.message}`);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(mapAuditRow);
}
