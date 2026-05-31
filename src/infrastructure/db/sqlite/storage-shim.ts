/**
 * @file storage-shim.ts
 * @brief Maps Supabase Storage upload/download/remove to local filesystem.
 */

import fs from 'node:fs';
import path from 'node:path';

import { getLocalStorageRoot } from '@/infrastructure/db/sqlite/local-persistence-paths';

function bucketRoot(bucket: string): string {
  const root = getLocalStorageRoot();
  return path.join(root, bucket);
}

function safePath(bucket: string, objectPath: string): string {
  const root = bucketRoot(bucket);
  const joined = path.normalize(path.join(root, objectPath));
  if (!joined.startsWith(path.normalize(root + path.sep)) && joined !== path.normalize(root)) {
    throw new Error('Invalid storage path');
  }
  return joined;
}

export function createLocalStorageShim() {
  return {
    from(bucket: string) {
      return {
        upload: async (
          objectPath: string,
          body: string | Blob | ArrayBuffer | Buffer,
          options?: { contentType?: string; upsert?: boolean },
        ): Promise<{ data: { path: string } | null; error: { message: string } | null }> => {
          void options;
          try {
            const dest = safePath(bucket, objectPath);
            fs.mkdirSync(path.dirname(dest), { recursive: true });
            let buf: Buffer;
            if (typeof body === 'string') {
              buf = Buffer.from(body, 'utf8');
            } else if (Buffer.isBuffer(body)) {
              buf = body;
            } else if (body instanceof ArrayBuffer) {
              buf = Buffer.from(body);
            } else {
              buf = Buffer.from(await (body as Blob).arrayBuffer());
            }
            fs.writeFileSync(dest, buf);
            return { data: { path: objectPath }, error: null };
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            return { data: null, error: { message: msg } };
          }
        },
        download: async (
          objectPath: string,
        ): Promise<{ data: Blob | null; error: { message: string } | null }> => {
          try {
            const src = safePath(bucket, objectPath);
            const buf = fs.readFileSync(src);
            return { data: new Blob([buf]), error: null };
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            return { data: null, error: { message: msg } };
          }
        },
        remove: async (
          paths: string[],
        ): Promise<{ data: unknown; error: { message: string } | null }> => {
          try {
            for (const p of paths) {
              const src = safePath(bucket, p);
              if (fs.existsSync(src)) {
                fs.unlinkSync(src);
              }
            }
            return { data: null, error: null };
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            return { data: null, error: { message: msg } };
          }
        },
      };
    },
  };
}
