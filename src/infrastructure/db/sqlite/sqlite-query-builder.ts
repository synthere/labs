/**
 * @file sqlite-query-builder.ts
 * @brief Chainable .from() builder shared by server SQLite shim and browser persistence proxy.
 */

import type {
  LocalTablePlan,
  LocalTablePlanFilter,
  LocalTablePlanOrderSpec,
  LocalTablePlanOp,
  LocalTablePlanResultMode,
} from '@/infrastructure/db/sqlite/local-table-plan';

const TABLE_RE = /^[a-z_][a-z0-9_]*$/;

function assertTable(table: string): void {
  if (!TABLE_RE.test(table)) {
    throw new Error(`Invalid table name: ${table}`);
  }
}

export abstract class SqliteQueryBuilder {
  protected readonly table: string;
  protected filters: LocalTablePlanFilter[] = [];
  protected orders: LocalTablePlanOrderSpec[] = [];
  protected limitN: number | null = null;
  protected op: LocalTablePlanOp = 'pending';
  protected selectCols = '*';
  protected countHead = false;
  protected insertRows: Record<string, unknown>[] = [];
  protected updatePayload: Record<string, unknown> | null = null;
  protected upsertPayload: Record<string, unknown> | null = null;
  protected upsertConflict: string | null = null;
  protected resultMode: LocalTablePlanResultMode = 'array';
  /** After insert/update: .select('*').single() */
  protected returningCols: string | null = null;

  constructor(table: string) {
    assertTable(table);
    this.table = table;
  }

  select(columns?: string, opts?: { count?: string; head?: boolean }): this {
    if (this.op === 'insert' || this.op === 'update' || this.op === 'upsert') {
      this.returningCols = columns?.trim() ? columns.trim() : '*';
      return this;
    }
    this.op = 'select';
    this.selectCols = columns?.trim() ? columns.trim() : '*';
    if (opts?.count === 'exact' && opts?.head) {
      this.countHead = true;
    }
    return this;
  }

  insert(row: Record<string, unknown> | Record<string, unknown>[]): this {
    this.op = 'insert';
    this.insertRows = Array.isArray(row) ? row : [row];
    return this;
  }

  update(payload: Record<string, unknown>): this {
    this.op = 'update';
    this.updatePayload = payload;
    return this;
  }

  delete(): this {
    this.op = 'delete';
    return this;
  }

  upsert(row: Record<string, unknown>, opts?: { onConflict?: string }): this {
    this.op = 'upsert';
    this.upsertPayload = row;
    this.upsertConflict = opts?.onConflict ?? null;
    return this;
  }

  eq(col: string, val: unknown): this {
    this.filters.push({ k: 'eq', col, val });
    return this;
  }

  neq(col: string, val: unknown): this {
    this.filters.push({ k: 'neq', col, val });
    return this;
  }

  in(col: string, vals: unknown[]): this {
    this.filters.push({ k: 'in', col, vals });
    return this;
  }

  gte(col: string, val: unknown): this {
    this.filters.push({ k: 'gte', col, val });
    return this;
  }

  lte(col: string, val: unknown): this {
    this.filters.push({ k: 'lte', col, val });
    return this;
  }

  is(col: string, val: null | boolean): this {
    this.filters.push({ k: 'is', col, val });
    return this;
  }

  or(expr: string): this {
    this.filters.push({ k: 'or', parts: expr });
    return this;
  }

  contains(col: string, vals: unknown[]): this {
    this.filters.push({
      k: 'contains',
      col,
      vals: vals.map((v) => String(v)),
    });
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }): this {
    this.orders.push({ col, ascending: opts?.ascending !== false });
    return this;
  }

  limit(n: number): this {
    this.limitN = n;
    return this;
  }

  single(): this {
    this.resultMode = 'single';
    return this;
  }

  maybeSingle(): this {
    this.resultMode = 'maybe';
    return this;
  }

  toPlan(): LocalTablePlan {
    return {
      table: this.table,
      op: this.op,
      filters: this.filters,
      orders: this.orders,
      limitN: this.limitN,
      selectCols: this.selectCols,
      countHead: this.countHead,
      insertRows: this.insertRows,
      updatePayload: this.updatePayload,
      upsertPayload: this.upsertPayload,
      upsertConflict: this.upsertConflict,
      resultMode: this.resultMode,
      returningCols: this.returningCols,
    };
  }

  protected abstract runExecute(): Promise<{
    data: unknown;
    error: { message: string; code?: string } | null;
    count?: number | null;
  }>;

  then<TResult1 = { data: unknown; error: unknown; count?: number | null }, TResult2 = never>(
    onfulfilled?: ((value: { data: unknown; error: unknown; count?: number | null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.runExecute().then(onfulfilled as never, onrejected as never);
  }

  catch(onrejected: (reason: unknown) => unknown): Promise<unknown> {
    return this.runExecute().catch(onrejected);
  }
}
