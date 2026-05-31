import { vi } from 'vitest';

/** Vitest runs in Node; `server-only` would throw when SQLite/server modules load indirectly. */
vi.mock('server-only', () => ({}));
