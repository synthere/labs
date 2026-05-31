// ============================================================
// Property 15 — Property-Based Tests
// Feature: ai-content-studio
// Validates: Requirements 2.6, 3.8, 6.7, 8.6, 11.7, 12.6
// ============================================================

import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';

// ---- Mock createSupabaseServer to prevent Supabase client initialization ----

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: vi.fn() }),
}));

import {
  buildAuditEntry,
  filterMatchesEntry,
} from './audit-log';
import type { AuditCategory, AuditEntry, AuditLogFilter } from './audit-log';

import { isValidEvent } from '@/services/messaging/service-bus';
import type { ServiceEvent } from '@/services/messaging/service-bus';

// ---- Arbitraries ----

const AUDIT_CATEGORIES: AuditCategory[] = [
  'task_message',
  'recruitment',
  'workflow',
  'cross_org_collaboration',
  'memory_bank',
  'autonomous_recruitment',
];

const VALID_SERVICE_EVENTS: ServiceEvent[] = [
  'task_completed',
  'task_assigned',
  'workflow_advanced',
  'workflow_completed',
  'revenue_imported',
  'collaboration_started',
  'collaboration_ended',
  'memory_stored',
  'recruitment_completed',
];

const auditCategoryArb: fc.Arbitrary<AuditCategory> = fc.constantFrom(...AUDIT_CATEGORIES);

const nonEmptyStringArb = fc
  .string({ minLength: 1, maxLength: 50 })
  .filter((s) => s.trim().length > 0);

const detailsArb: fc.Arbitrary<Record<string, unknown>> = fc.dictionary(
  fc.string({ minLength: 1, maxLength: 10 }),
  fc.oneof(fc.string(), fc.integer(), fc.boolean()),
);

const dateArb = fc.date({
  min: new Date('2020-01-01T00:00:00Z'),
  max: new Date('2030-12-31T23:59:59Z'),
}).filter((d) => !isNaN(d.getTime()));

const uuidArb = fc.string({ minLength: 4, maxLength: 12 }).map((s) => `id-${s}`);

const auditEntryArb: fc.Arbitrary<AuditEntry> = fc
  .tuple(uuidArb, auditCategoryArb, nonEmptyStringArb, uuidArb, uuidArb, nonEmptyStringArb, detailsArb, dateArb)
  .map(([id, category, action, actorId, entityId, entityType, details, timestamp]) => ({
    id,
    category,
    action,
    actorId,
    entityId,
    entityType,
    details,
    timestamp,
  }));

// ---- Property 15 Tests ----

describe('Feature: ai-content-studio, Property 15: 操作审计持久化完整性', () => {
  /**
   * **Validates: Requirements 2.6, 3.8, 6.7, 8.6, 11.7, 12.6**
   *
   * buildAuditEntry always produces an entry with all required fields populated.
   */
  it('buildAuditEntry always produces an entry with all required fields populated', () => {
    fc.assert(
      fc.property(
        auditCategoryArb,
        nonEmptyStringArb,
        uuidArb,
        uuidArb,
        nonEmptyStringArb,
        detailsArb,
        (category, action, actorId, entityId, entityType, details) => {
          const entry = buildAuditEntry(category, action, actorId, entityId, entityType, details);
          expect(entry.category).toBe(category);
          expect(entry.action).toBe(action);
          expect(entry.actorId).toBe(actorId);
          expect(entry.entityId).toBe(entityId);
          expect(entry.entityType).toBe(entityType);
          expect(entry.details).toBe(details);
          expect(entry.timestamp).toBeInstanceOf(Date);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 2.6, 3.8, 6.7, 8.6, 11.7, 12.6**
   *
   * buildAuditEntry rejects entries with empty required fields.
   */
  it('buildAuditEntry rejects entries with empty required fields', () => {
    fc.assert(
      fc.property(
        auditCategoryArb,
        nonEmptyStringArb,
        uuidArb,
        uuidArb,
        nonEmptyStringArb,
        detailsArb,
        fc.constantFrom('category', 'action', 'actorId', 'entityId'),
        (category, action, actorId, entityId, entityType, details, emptyField) => {
          const args: [AuditCategory, string, string, string, string, Record<string, unknown>] = [
            category,
            action,
            actorId,
            entityId,
            entityType,
            details,
          ];

          // Replace the chosen field with an empty string
          const fieldIndex = { category: 0, action: 1, actorId: 2, entityId: 3 }[emptyField]!;
          (args as unknown[])[fieldIndex] = '';

          expect(() => buildAuditEntry(...args)).toThrow('Validation failed');
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 2.6, 3.8, 6.7, 8.6, 11.7, 12.6**
   *
   * filterMatchesEntry with empty filter matches any entry.
   */
  it('filterMatchesEntry with empty filter matches any entry', () => {
    fc.assert(
      fc.property(auditEntryArb, (entry) => {
        const emptyFilter: AuditLogFilter = {};
        expect(filterMatchesEntry(emptyFilter, entry)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 2.6, 3.8, 6.7, 8.6, 11.7, 12.6**
   *
   * filterMatchesEntry with exact category match returns true, mismatch returns false.
   */
  it('filterMatchesEntry with exact category match returns true, mismatch returns false', () => {
    fc.assert(
      fc.property(auditEntryArb, auditCategoryArb, (entry, filterCategory) => {
        const filter: AuditLogFilter = { category: filterCategory };
        const result = filterMatchesEntry(filter, entry);
        expect(result).toBe(entry.category === filterCategory);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 2.6, 3.8, 6.7, 8.6, 11.7, 12.6**
   *
   * filterMatchesEntry with date range correctly includes/excludes entries.
   */
  it('filterMatchesEntry with date range correctly includes/excludes entries', () => {
    fc.assert(
      fc.property(auditEntryArb, dateArb, dateArb, (entry, date1, date2) => {
        const startDate = date1 < date2 ? date1 : date2;
        const endDate = date1 < date2 ? date2 : date1;
        const filter: AuditLogFilter = { startDate, endDate };
        const result = filterMatchesEntry(filter, entry);
        const expected = entry.timestamp >= startDate && entry.timestamp <= endDate;
        expect(result).toBe(expected);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 2.6, 3.8, 6.7, 8.6, 11.7, 12.6**
   *
   * For any valid audit entry, filtering by its own fields always matches.
   */
  it('filtering by an entry\'s own fields always matches that entry', () => {
    fc.assert(
      fc.property(auditEntryArb, (entry) => {
        const filter: AuditLogFilter = {
          category: entry.category,
          actorId: entry.actorId,
          entityId: entry.entityId,
          entityType: entry.entityType,
          startDate: new Date(entry.timestamp.getTime() - 1),
          endDate: new Date(entry.timestamp.getTime() + 1),
        };
        expect(filterMatchesEntry(filter, entry)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 2.6, 3.8, 6.7, 8.6, 11.7, 12.6**
   *
   * All 6 audit categories can be used to build valid entries.
   */
  it('all 6 audit categories can be used to build valid entries', () => {
    fc.assert(
      fc.property(
        auditCategoryArb,
        nonEmptyStringArb,
        uuidArb,
        uuidArb,
        nonEmptyStringArb,
        detailsArb,
        (category, action, actorId, entityId, entityType, details) => {
          const entry = buildAuditEntry(category, action, actorId, entityId, entityType, details);
          expect(AUDIT_CATEGORIES).toContain(entry.category);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 2.6, 3.8, 6.7, 8.6, 11.7, 12.6**
   *
   * isValidEvent returns true for all valid service events, false for invalid strings.
   */
  it('isValidEvent returns true for valid events and false for invalid strings', () => {
    // Valid events
    fc.assert(
      fc.property(fc.constantFrom(...VALID_SERVICE_EVENTS), (event) => {
        expect(isValidEvent(event)).toBe(true);
      }),
      { numRuns: 100 },
    );

    // Invalid events
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 30 }).filter((s) => !VALID_SERVICE_EVENTS.includes(s as ServiceEvent)),
        (event) => {
          expect(isValidEvent(event)).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });
});
