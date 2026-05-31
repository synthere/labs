/**
 * @file route.ts
 * @brief POST-only bridge: browser local mode executes SQLite / storage on the server.
 * Gated by DATA_PROVIDER=local|sqlite and a valid syntherelabs_local_session cookie.
 */

import { NextResponse } from 'next/server';

import { executeSqliteRpc } from '@/infrastructure/db/sqlite/rpc-handlers';
import { getSqliteDatabase } from '@/infrastructure/db/sqlite/database';
import { executeLocalTablePlan } from '@/infrastructure/db/sqlite/postgrest-shim';
import { createLocalStorageShim } from '@/infrastructure/db/sqlite/storage-shim';
import type { LocalTablePlan } from '@/infrastructure/db/sqlite/local-table-plan';
import { getLocalAuthUserFromCookies } from '@/lib/auth/local-mode/auth-service';
import { isLocalSqlitePersistence } from '@/lib/data-provider';

export const runtime = 'nodejs';

const storageShim = createLocalStorageShim();

type PersistenceBody =
  | { kind: 'table'; plan: LocalTablePlan }
  | { kind: 'rpc'; fn: string; params?: Record<string, unknown> }
  | {
      kind: 'storage';
      op: 'upload' | 'download' | 'remove';
      bucket: string;
      path?: string;
      paths?: string[];
      bodyBase64?: string;
      options?: { contentType?: string; upsert?: boolean };
    };

export async function POST(req: Request): Promise<NextResponse> {
  if (!isLocalSqlitePersistence()) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const user = await getLocalAuthUserFromCookies();
  if (!user) {
    return NextResponse.json(
      { data: null, error: { message: 'Unauthorized', code: '401' } },
      { status: 401 },
    );
  }

  let body: PersistenceBody;
  try {
    body = (await req.json()) as PersistenceBody;
  } catch {
    return NextResponse.json({ error: { message: 'Invalid JSON body' } }, { status: 400 });
  }

  if (!body || typeof body !== 'object' || !('kind' in body)) {
    return NextResponse.json({ error: { message: 'Missing kind' } }, { status: 400 });
  }

  try {
    if (body.kind === 'table') {
      const result = await executeLocalTablePlan(body.plan);
      return NextResponse.json(result);
    }
    if (body.kind === 'rpc') {
      const db = getSqliteDatabase();
      const result = executeSqliteRpc(db, body.fn, body.params);
      return NextResponse.json(result);
    }
    if (body.kind === 'storage') {
      const bucketApi = storageShim.from(body.bucket);
      if (body.op === 'upload') {
        if (!body.path || body.bodyBase64 === undefined) {
          return NextResponse.json(
            { data: null, error: { message: 'upload requires path and bodyBase64' } },
            { status: 400 },
          );
        }
        const buf = Buffer.from(body.bodyBase64, 'base64');
        const out = await bucketApi.upload(body.path, buf, body.options);
        return NextResponse.json(out);
      }
      if (body.op === 'download') {
        if (!body.path) {
          return NextResponse.json(
            { data: null, error: { message: 'download requires path' } },
            { status: 400 },
          );
        }
        const out = await bucketApi.download(body.path);
        if (out.error || !out.data) {
          return NextResponse.json({
            data: null,
            error: out.error ?? { message: 'Download failed' },
          });
        }
        const ab = await out.data.arrayBuffer();
        const bodyBase64 = Buffer.from(ab).toString('base64');
        return NextResponse.json({ data: { bodyBase64 }, error: null });
      }
      if (body.op === 'remove') {
        const paths = body.paths ?? (body.path ? [body.path] : []);
        const out = await bucketApi.remove(paths);
        return NextResponse.json(out);
      }
      return NextResponse.json({ data: null, error: { message: 'Unknown storage op' } }, { status: 400 });
    }
    return NextResponse.json({ error: { message: 'Unknown kind' } }, { status: 400 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ data: null, error: { message: msg } }, { status: 500 });
  }
}
