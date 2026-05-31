/**
 * @file postgrest-shim.ts
 * @brief Promise-based query builder compatible with common Supabase .from() usage (local SQLite).
 */

import { deserializeRow, executeSqliteRpc } from '@/infrastructure/db/sqlite/rpc-handlers';
import { getSqliteDatabase } from '@/infrastructure/db/sqlite/database';
import type { LocalTablePlan, LocalTablePlanFilter as Filter } from '@/infrastructure/db/sqlite/local-table-plan';
import { SqliteQueryBuilder } from '@/infrastructure/db/sqlite/sqlite-query-builder';

function quoteCol(name: string): string {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    throw new Error(`Invalid column name: ${name}`);
  }
  return `"${name}"`;
}

function serializeForInsert(col: string, val: unknown): unknown {
  if (val === null || val === undefined) {
    return null;
  }
  if (typeof val === 'boolean') {
    return val ? 1 : 0;
  }
  if (typeof val === 'object' && !(val instanceof Date) && !Buffer.isBuffer(val)) {
    return JSON.stringify(val);
  }
  if (val instanceof Date) {
    return val.toISOString();
  }
  return val;
}

function parseOrParts(expr: string): { sql: string; params: unknown[] } {
  const segments = expr.split(',').map((s) => s.trim()).filter(Boolean);
  const clauses: string[] = [];
  const params: unknown[] = [];
  for (const seg of segments) {
    const m = /^(\w+)\.(eq|neq|gt|gte|lt|lte)\.(.+)$/i.exec(seg);
    if (!m) {
      continue;
    }
    const col = m[1];
    const op = m[2].toLowerCase();
    const rawVal = m[3];
    const sqlOp =
      op === 'eq' ? '=' : op === 'neq' ? '!=' : op === 'gt' ? '>' : op === 'gte' ? '>=' : op === 'lt' ? '<' : '<=';
    clauses.push(`${quoteCol(col)} ${sqlOp} ?`);
    params.push(rawVal);
  }
  if (clauses.length === 0) {
    return { sql: '1=1', params: [] };
  }
  return { sql: `(${clauses.join(' OR ')})`, params };
}

function buildWhere(filters: Filter[]): { sql: string; params: unknown[] } {
  const parts: string[] = [];
  const params: unknown[] = [];
  for (const f of filters) {
    if (f.k === 'eq') {
      parts.push(`${quoteCol(f.col)} = ?`);
      params.push(f.val);
    } else if (f.k === 'neq') {
      parts.push(`${quoteCol(f.col)} != ?`);
      params.push(f.val);
    } else if (f.k === 'in') {
      if (f.vals.length === 0) {
        parts.push('0=1');
      } else {
        parts.push(`${quoteCol(f.col)} IN (${f.vals.map(() => '?').join(',')})`);
        params.push(...f.vals);
      }
    } else if (f.k === 'gte') {
      parts.push(`${quoteCol(f.col)} >= ?`);
      params.push(f.val);
    } else if (f.k === 'lte') {
      parts.push(`${quoteCol(f.col)} <= ?`);
      params.push(f.val);
    } else if (f.k === 'is') {
      if (f.val === null) {
        parts.push(`${quoteCol(f.col)} IS NULL`);
      } else {
        parts.push(`${quoteCol(f.col)} IS NOT NULL`);
      }
    } else if (f.k === 'or') {
      const o = parseOrParts(f.parts);
      parts.push(o.sql);
      params.push(...o.params);
    } else if (f.k === 'contains') {
      for (const tag of f.vals) {
        parts.push(`${quoteCol(f.col)} LIKE ?`);
        params.push(`%"${tag.replace(/"/g, '\\"')}"%`);
      }
    }
  }
  if (parts.length === 0) {
    return { sql: '', params: [] };
  }
  return { sql: ` WHERE ${parts.join(' AND ')}`, params };
}

function mapRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return rows.map((r) => deserializeRow(r));
}

function runSelect(
  db: import('better-sqlite3').Database,
  plan: LocalTablePlan,
): {
  data: unknown;
  error: { message: string; code?: string } | null;
  count?: number | null;
} {
  const { sql: whereSql, params: whereParams } = buildWhere(plan.filters);
  const orderSql =
    plan.orders.length > 0
      ? ` ORDER BY ${plan.orders.map((o) => `${quoteCol(o.col)} ${o.ascending ? 'ASC' : 'DESC'}`).join(', ')}`
      : '';
  const limitSql = plan.limitN != null ? ` LIMIT ${Number(plan.limitN)}` : '';

  if (plan.countHead) {
    const sql = `SELECT COUNT(*) as c FROM "${plan.table}"${whereSql}`;
    const row = db.prepare(sql).get(...whereParams) as { c: number } | undefined;
    const c = row ? Number(row.c) : 0;
    return { data: null, error: null, count: c };
  }

  const cols = plan.selectCols === '*' ? '*' : plan.selectCols.split(',').map((c) => quoteCol(c.trim())).join(', ');
  const sql = `SELECT ${cols} FROM "${plan.table}"${whereSql}${orderSql}${limitSql}`;
  const rows = db.prepare(sql).all(...whereParams) as Record<string, unknown>[];
  const mapped = mapRows(rows);

  if (plan.resultMode === 'single') {
    if (mapped.length !== 1) {
      return {
        data: null,
        error: {
          code: 'PGRST116',
          message: 'JSON object requested, multiple (or no) rows returned',
        },
      };
    }
    return { data: mapped[0], error: null };
  }
  if (plan.resultMode === 'maybe') {
    if (mapped.length > 1) {
      return {
        data: null,
        error: {
          code: 'PGRST116',
          message: 'JSON object requested, multiple (or no) rows returned',
        },
      };
    }
    return { data: mapped[0] ?? null, error: null };
  }
  return { data: mapped, error: null };
}

function runInsert(
  db: import('better-sqlite3').Database,
  plan: LocalTablePlan,
): {
  data: unknown;
  error: { message: string; code?: string } | null;
} {
  const table = plan.table;
  const rows = plan.insertRows.map((r) => {
    const copy = { ...r };
    if (
      table !== 'organization_metrics_snapshots' &&
      (!('id' in copy) || copy.id === undefined || copy.id === null)
    ) {
      copy.id = crypto.randomUUID();
    }
    return copy;
  });

  try {
    const run = db.transaction(() => {
      for (const rec of rows) {
        const cols = Object.keys(rec);
        const placeholders = cols.map(() => '?').join(', ');
        const sql = `INSERT INTO "${table}" (${cols.map((c) => quoteCol(c)).join(', ')}) VALUES (${placeholders})`;
        const values = cols.map((c) => serializeForInsert(c, rec[c]));
        db.prepare(sql).run(...values);
      }
    });
    run();

    const wantRow = plan.returningCols != null || plan.resultMode === 'single' || plan.resultMode === 'maybe';
    if (!wantRow) {
      return { data: null, error: null };
    }

    const last = rows[rows.length - 1];
    const pk = last.id;
    const full = pk
      ? (db.prepare(`SELECT * FROM "${table}" WHERE id = ?`).get(pk) as Record<string, unknown>)
      : null;
    if (!full) {
      return { data: null, error: { message: 'Insert succeeded but row not found' } };
    }
    const mapped = deserializeRow(full);
    if (plan.resultMode === 'single') {
      return { data: mapped, error: null };
    }
    if (plan.resultMode === 'maybe') {
      return { data: mapped, error: null };
    }
    return { data: mapped, error: null };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { data: null, error: { message: msg } };
  }
}

function runUpdate(
  db: import('better-sqlite3').Database,
  plan: LocalTablePlan,
): {
  data: unknown;
  error: { message: string; code?: string } | null;
} {
  if (!plan.updatePayload) {
    return { data: null, error: { message: 'No update payload' } };
  }
  const { sql: whereSql, params: whereParams } = buildWhere(plan.filters);
  const setCols = Object.keys(plan.updatePayload);
  const setSql = setCols.map((c) => `${quoteCol(c)} = ?`).join(', ');
  const setVals = setCols.map((c) => serializeForInsert(c, plan.updatePayload![c]));
  const sql = `UPDATE "${plan.table}" SET ${setSql}${whereSql}`;
  db.prepare(sql).run(...setVals, ...whereParams);

  const wantReturn =
    plan.returningCols != null || plan.resultMode === 'single' || plan.resultMode === 'maybe';
  if (wantReturn) {
    const w = buildWhere(plan.filters);
    const sel = `SELECT * FROM "${plan.table}"${w.sql}${plan.limitN != null ? ` LIMIT ${plan.limitN}` : ''}`;
    const out = db.prepare(sel).all(...w.params) as Record<string, unknown>[];
    const mapped = mapRows(out);
    if (plan.resultMode === 'single') {
      if (mapped.length !== 1) {
        return {
          data: null,
          error: { code: 'PGRST116', message: 'Update returned unexpected row count' },
        };
      }
      return { data: mapped[0], error: null };
    }
    if (plan.resultMode === 'maybe') {
      if (mapped.length > 1) {
        return {
          data: null,
          error: { code: 'PGRST116', message: 'Update returned unexpected row count' },
        };
      }
      return { data: mapped[0] ?? null, error: null };
    }
    return { data: mapped[0] ?? mapped, error: null };
  }
  return { data: null, error: null };
}

function runDelete(
  db: import('better-sqlite3').Database,
  plan: LocalTablePlan,
): {
  data: unknown;
  error: { message: string; code?: string } | null;
} {
  const { sql: whereSql, params: whereParams } = buildWhere(plan.filters);
  const sql = `DELETE FROM "${plan.table}"${whereSql}`;
  db.prepare(sql).run(...whereParams);
  return { data: null, error: null };
}

function runUpsert(
  db: import('better-sqlite3').Database,
  plan: LocalTablePlan,
): {
  data: unknown;
  error: { message: string; code?: string } | null;
} {
  if (!plan.upsertPayload || !plan.upsertConflict) {
    return { data: null, error: { message: 'upsert requires onConflict' } };
  }
  const row = { ...plan.upsertPayload };
  if (
    plan.table !== 'organization_metrics_snapshots' &&
    (!('id' in row) || row.id === undefined || row.id === null)
  ) {
    row.id = crypto.randomUUID();
  }
  const conflictCols = plan.upsertConflict.split(',').map((c) => c.trim()).filter(Boolean);
  const cols = Object.keys(row);
  const placeholders = cols.map(() => '?').join(', ');
  const colList = cols.map((c) => quoteCol(c)).join(', ');
  const vals = cols.map((c) => serializeForInsert(c, row[c]));
  const conflictSql = conflictCols.map((c) => quoteCol(c)).join(', ');
  const updateCols = cols.filter((c) => !conflictCols.includes(c));
  const updateSql = updateCols.map((c) => `${quoteCol(c)} = excluded.${quoteCol(c)}`).join(', ');
  const sql = `INSERT INTO "${plan.table}" (${colList}) VALUES (${placeholders}) ON CONFLICT(${conflictSql}) DO UPDATE SET ${updateSql}`;
  try {
    db.prepare(sql).run(...vals);
    const whereParts = conflictCols.map((c) => `${quoteCol(c)} = ?`);
    const whereVals = conflictCols.map((c) => row[c]);
    const sel = `SELECT * FROM "${plan.table}" WHERE ${whereParts.join(' AND ')}`;
    const out = db.prepare(sel).get(...whereVals) as Record<string, unknown>;
    return { data: out ? deserializeRow(out) : null, error: null };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { data: null, error: { message: msg } };
  }
}

/**
 * Execute a serialized table plan against the local SQLite database (server-only).
 */
export function executeLocalTablePlan(
  plan: LocalTablePlan,
): Promise<{ data: unknown; error: { message: string; code?: string } | null; count?: number | null }> {
  return Promise.resolve().then(() => {
    try {
      const db = getSqliteDatabase();
      if (plan.op === 'pending') {
        return { data: null, error: { message: 'No operation (select/insert/update/delete) before await' } };
      }
      if (plan.op === 'select') {
        return runSelect(db, plan);
      }
      if (plan.op === 'insert') {
        return runInsert(db, plan);
      }
      if (plan.op === 'update') {
        return runUpdate(db, plan);
      }
      if (plan.op === 'delete') {
        return runDelete(db, plan);
      }
      if (plan.op === 'upsert') {
        return runUpsert(db, plan);
      }
      return { data: null, error: { message: 'Unsupported operation' } };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return { data: null, error: { message: msg } };
    }
  });
}

export class SqliteFromBuilder extends SqliteQueryBuilder {
  protected runExecute(): Promise<{
    data: unknown;
    error: { message: string; code?: string } | null;
    count?: number | null;
  }> {
    return executeLocalTablePlan(this.toPlan());
  }
}

export function sqliteFrom(table: string): SqliteFromBuilder {
  return new SqliteFromBuilder(table);
}

export function sqliteRpc(
  fn: string,
  params?: Record<string, unknown>,
): Promise<{ data: unknown; error: { message: string } | null }> {
  return Promise.resolve().then(() => {
    try {
      const db = getSqliteDatabase();
      return executeSqliteRpc(db, fn, params);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return { data: null, error: { message: msg } };
    }
  });
}
