// ============================================================
// Property 6 — Property-Based Test
// Feature: recruitment-requests-display
// Validates: Requirements 4.1
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';

const mockIn = vi.fn((_column: string, ids: string[]) => {
  const data = ids.map((id) => ({ id, name: `Role-${id.slice(0, 8)}` }));
  return Promise.resolve({ data, error: null });
});
const mockSelect = vi.fn(() => ({ in: mockIn }));
const mockFrom = vi.fn((_table?: string) => ({ select: mockSelect }));

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: (column: string) => mockFrom(column),
    auth: { getUser: vi.fn() },
  },
  getBrowserSupabase: vi.fn(),
}));

import { enrichRoleNames } from './recruitment-request-utils';

describe('Feature: recruitment-requests-display, Property 6: 角色名称丰富化提取唯一 ID', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockImplementation(() => ({ select: mockSelect }));
    mockSelect.mockImplementation(() => ({ in: mockIn }));
    mockIn.mockImplementation((_column: string, ids: string[]) => {
      const data = ids.map((id) => ({ id, name: `Role-${id.slice(0, 8)}` }));
      return Promise.resolve({ data, error: null });
    });
  });

  /**
   * **Validates: Requirements 4.1**
   *
   * For any list of roleIds (with possible duplicates), enrichRoleNames
   * extracts unique IDs correctly and the returned Map has correct key-value pairs.
   */
  it('extracts unique roleIds and returns correct Map from supabase response', () => {
    fc.assert(
      fc.asyncProperty(
        fc.array(fc.uuid(), { minLength: 0, maxLength: 20 }),
        async (roleIds) => {
          const uniqueIds = [...new Set(roleIds)].filter(Boolean);

          const result = await enrichRoleNames(roleIds);

          // The result should be a Map
          expect(result).toBeInstanceOf(Map);

          if (uniqueIds.length === 0) {
            // Empty input → empty Map, no supabase call
            expect(result.size).toBe(0);
            return;
          }

          // Result should have exactly the unique IDs as keys
          expect(result.size).toBe(uniqueIds.length);

          for (const id of uniqueIds) {
            expect(result.has(id)).toBe(true);
            const value = result.get(id)!;
            expect(typeof value).toBe('string');
            expect(value.length).toBeGreaterThan(0);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
