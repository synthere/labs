/**
 * @vitest-environment jsdom
 */

/**
 * Preservation Property Tests
 *
 * These tests capture the CURRENT behavior of non-bug-related functionality.
 * They should PASS on the unfixed code and continue to PASS after the fix,
 * proving no regressions were introduced.
 *
 * Validates: Requirements 3.1, 3.2, 3.3, 3.4
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import * as fc from 'fast-check';

// ── Mocks ────────────────────────────────────────────────────────────

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockRefresh = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, refresh: mockRefresh }),
}));

vi.mock('@/lib/i18n/language-context', () => ({
  useLanguage: () => ({
    language: 'en',
    t: (key: string) => {
      const map: Record<string, string> = {
        'common.delete': 'Delete',
        'common.deleting': 'Deleting…',
        'common.saving': 'Saving…',
        'common.loading': 'Loading…',
        'dashboard.org.ethicalBoundaries': 'Ethical Boundaries',
        'dashboard.org.ethicalPh': 'Enter ethical boundaries…',
        'dashboard.org.saveSettings': 'Save Settings',
        'dashboard.org.settingsSaved': 'Settings saved',
        'dashboard.org.saveFailedPrefix': 'Save failed: ',
        'dashboard.org.discordSectionTitle': 'Discord',
        'dashboard.org.discordSectionHint': 'Bind Discord channels',
        'dashboard.org.discordInviteBot': 'Invite Bot',
        'dashboard.org.discordGenerateCode': 'Generate Code',
        'dashboard.org.discordCodeExpires': 'Expires:',
        'dashboard.org.discordNoBindings': 'No bindings',
        'dashboard.org.discordUnbind': 'Unbind',
        'dashboard.org.discordUnbound': 'Unbound',
        'dashboard.org.discordBindCodeGenerated': 'Code generated',
      };
      return map[key] ?? key;
    },
  }),
}));

const mockMaybeSingle = vi.fn();
const mockEq = vi.fn();
const mockSelect = vi.fn();
const mockFrom = vi.fn();

function setupSupabaseMockChain(orgName: string = 'Test Org') {
  mockMaybeSingle.mockResolvedValue({
    data: { name: orgName, ethical_boundaries: '' },
    error: null,
  });
  mockEq.mockReturnValue({ maybeSingle: mockMaybeSingle });
  mockSelect.mockReturnValue({ eq: mockEq });
  mockFrom.mockReturnValue({ select: mockSelect });
}

vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: (...args: unknown[]) => mockFrom(...args) },
}));

const mockUpdateSettings = vi.fn().mockResolvedValue(undefined);
vi.mock('@/application/organization/update-organization-settings', () => ({
  updateOrganizationSettingsUseCase: (...args: unknown[]) => mockUpdateSettings(...args),
}));

// ── Import component AFTER mocks ─────────────────────────────────────
import { OrganizationSettingsSection } from '../organization-settings-section';

// ── Helpers ──────────────────────────────────────────────────────────

let originalConfirm: typeof window.confirm;

beforeEach(() => {
  vi.clearAllMocks();
  setupSupabaseMockChain();

  originalConfirm = window.confirm;

  // Default: mock fetch for channels endpoint (returns empty)
  global.fetch = vi.fn().mockImplementation((url: string) => {
    if (typeof url === 'string' && url.includes('/channels')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ installations: [] }),
      });
    }
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({}),
    });
  });
});

afterEach(() => {
  window.confirm = originalConfirm;
  vi.restoreAllMocks();
});

// ── Arbitrary generators ─────────────────────────────────────────────

/** Non-empty printable org name (avoids control chars that break DOM) */
const arbOrgName = fc.string({ minLength: 1, maxLength: 50 })
  .filter((s) => s.trim().length > 0 && !/[\x00-\x1f]/.test(s));

/** Non-empty error message */
const arbErrorMessage = fc.string({ minLength: 1, maxLength: 100 })
  .filter((s) => s.trim().length > 0 && !/[\x00-\x1f]/.test(s));

// ── Tests ────────────────────────────────────────────────────────────

describe('Preservation Properties: OrganizationSettingsSection', () => {
  /**
   * Property 3: Cancel deletion — fetch DELETE should NOT be called
   *
   * For any organization name, when the user cancels the delete confirmation
   * via the ConfirmDialog's Cancel button, the DELETE fetch must not be called
   * and the page state should remain unchanged.
   *
   * **Validates: Requirements 3.1**
   */
  it('Property 3: cancel deletion does not call fetch DELETE for any org name', async () => {
    await fc.assert(
      fc.asyncProperty(arbOrgName, async (orgName) => {
        vi.clearAllMocks();
        setupSupabaseMockChain(orgName);

        // Reset fetch mock for this iteration
        const fetchMock = vi.fn().mockImplementation((url: string) => {
          if (typeof url === 'string' && url.includes('/channels')) {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve({ installations: [] }),
            });
          }
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({}),
          });
        });
        global.fetch = fetchMock;

        const { unmount } = render(<OrganizationSettingsSection organizationId="org-test" />);

        // Wait for org data to load
        await waitFor(() => {
          expect(mockFrom).toHaveBeenCalledWith('organizations');
        });

        // Click the delete button in the Danger Zone to open ConfirmDialog
        const deleteButton = screen.getByRole('button', { name: 'Delete' });
        await act(async () => {
          fireEvent.click(deleteButton);
        });

        // ConfirmDialog should now be open — click the Cancel button inside it
        const dialog = screen.getByRole('dialog');
        const cancelButton = dialog.querySelector('button:first-of-type') as HTMLElement;
        expect(cancelButton).toBeTruthy();
        await act(async () => {
          fireEvent.click(cancelButton);
        });

        // Allow any pending promises to settle
        await act(async () => {
          await new Promise((r) => setTimeout(r, 50));
        });

        // Verify: fetch was NOT called with DELETE method
        const deleteCalls = fetchMock.mock.calls.filter(
          (call: unknown[]) => call[1] && (call[1] as RequestInit).method === 'DELETE'
        );
        expect(deleteCalls).toHaveLength(0);

        // Verify: no navigation occurred
        expect(mockPush).not.toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalled();

        unmount();
      }),
      { numRuns: 5 },
    );
  });

  /**
   * Property 3: API failure — error message displayed, no navigation
   *
   * For any error message returned by the delete API, the component should
   * display the error and NOT navigate away.
   *
   * **Validates: Requirements 3.2**
   */
  it('Property 3: API failure displays error message and does not navigate for any error', async () => {
    await fc.assert(
      fc.asyncProperty(arbErrorMessage, async (errorMsg) => {
        vi.clearAllMocks();
        setupSupabaseMockChain('Test Org');

        // Mock fetch: channels returns empty, DELETE returns error
        const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
          if (typeof url === 'string' && url.includes('/channels')) {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve({ installations: [] }),
            });
          }
          if (init?.method === 'DELETE') {
            return Promise.resolve({
              ok: false,
              statusText: 'Internal Server Error',
              json: () => Promise.resolve({ error: errorMsg }),
            });
          }
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({}),
          });
        });
        global.fetch = fetchMock;

        const { unmount } = render(<OrganizationSettingsSection organizationId="org-test" />);

        // Wait for org data to load
        await waitFor(() => {
          expect(mockFrom).toHaveBeenCalledWith('organizations');
        });

        // Click the delete button in the Danger Zone to open ConfirmDialog
        const deleteButton = screen.getByRole('button', { name: 'Delete' });
        await act(async () => {
          fireEvent.click(deleteButton);
        });

        // ConfirmDialog is now open — click the confirm button inside the dialog
        const dialog = screen.getByRole('dialog');
        const dialogButtons = dialog.querySelectorAll('button');
        const confirmBtn = dialogButtons[dialogButtons.length - 1] as HTMLElement;
        await act(async () => {
          fireEvent.click(confirmBtn);
        });

        // Wait for the error message to appear
        await waitFor(() => {
          const alertEl = screen.getByRole('status');
          expect(alertEl).toBeTruthy();
          expect(alertEl.textContent).toContain(errorMsg);
        });

        // Verify: no navigation occurred
        expect(mockPush).not.toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalled();

        unmount();
      }),
      { numRuns: 5 },
    );
  });

  /**
   * Property 4: Save settings calls updateOrganizationSettingsUseCase correctly
   *
   * For any organization, clicking save should invoke the use case with the
   * correct parameters.
   *
   * **Validates: Requirements 3.3**
   */
  it('Property 4: save settings calls updateOrganizationSettingsUseCase for any org', async () => {
    await fc.assert(
      fc.asyncProperty(arbOrgName, async (orgName) => {
        vi.clearAllMocks();
        setupSupabaseMockChain(orgName);
        mockUpdateSettings.mockResolvedValue(undefined);

        const fetchMock = vi.fn().mockImplementation((url: string) => {
          if (typeof url === 'string' && url.includes('/channels')) {
            return Promise.resolve({
              ok: true,
              json: () => Promise.resolve({ installations: [] }),
            });
          }
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({}),
          });
        });
        global.fetch = fetchMock;

        const { unmount } = render(<OrganizationSettingsSection organizationId="org-test" />);

        // Wait for org data to load
        await waitFor(() => {
          expect(mockFrom).toHaveBeenCalledWith('organizations');
        });

        // Click the save button
        const saveButton = screen.getByRole('button', { name: 'Save Settings' });
        await act(async () => {
          fireEvent.click(saveButton);
        });

        // Wait for the save to complete
        await waitFor(() => {
          expect(mockUpdateSettings).toHaveBeenCalledTimes(1);
        });

        // Verify the use case was called with correct shape
        const callArgs = mockUpdateSettings.mock.calls[0][0];
        expect(callArgs).toHaveProperty('organizationId', 'org-test');
        expect(callArgs).toHaveProperty('settings');
        expect(callArgs.settings).toHaveProperty('ethicalBoundaries');

        // Verify success message appears
        await waitFor(() => {
          const alertEl = screen.getByRole('status');
          expect(alertEl.textContent).toContain('Settings saved');
        });

        unmount();
      }),
      { numRuns: 5 },
    );
  });
});
