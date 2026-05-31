export function authorizeInternalWorker(request: Request): string | null {
  const expected = process.env.INTERNAL_WORKER_SECRET?.trim();
  if (!expected) {
    return 'INTERNAL_WORKER_SECRET is not configured';
  }

  const header = request.headers.get('authorization') ?? '';
  const prefix = 'Bearer ';
  if (!header.startsWith(prefix)) {
    return 'Missing Bearer token';
  }

  const token = header.slice(prefix.length).trim();
  if (token !== expected) {
    return 'Invalid worker token';
  }

  return null;
}