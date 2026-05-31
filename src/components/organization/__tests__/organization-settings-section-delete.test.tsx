/**
 * @vitest-environment jsdom
 */

/**
 * Bug Condition Exploration Tests
 *
 * These tests encode the EXPECTED (correct) behavior for the delete organization flow.
 * On unfixed code they are EXPECTED TO FAIL — failure confirms the bugs exist.
 * After the fix is applied, these same tests should PASS.
 *
 * Validates: Requirements 1.1, 1.2, 2.1, 2.2
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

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

function setupSupabaseMockChain() {
  mockMaybeSingle.mockResolvedValue({
    data: { name: 'Test Org', ethical_boundaries: '' },
    error: null,
  });
  mockEq.mockReturnValue({ maybeSingle: mockMaybeSingle });
  mockSelect.mockReturnValue({ eq: mockEq });
  mockFrom.mockReturnValue({ select: mockSelect });
}

vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: (...args: unknown[]) => mockFrom(...args) },
}));

vi.mock('@/application/organization/update-organization-settings', () => ({
  updateOrganizationSettingsUseCase: vi.fn().mockResolvedValue(undefined),
}));

// ── Import component AFTER mocks ─────────────────────────────────────
import { OrganizationSettingsSection } from '../organization-settings-section';

// ── Helpers ──────────────────────────────────────────────────────────

let originalConfirm: typeof window.confirm;

beforeEach(() => {
  vi.clearAllMocks();
  setupSupabaseMockChain();

  // Spy on window.confirm
  originalConfirm = window.confirm;
  window.confirm = vi.fn().mockReturnValue(true);

  // Mock fetch for channels endpoint (returns empty) and delete endpoint
  global.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    if (typeof url === 'string' && url.includes('/channels')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ installations: [] }),
      });
    }
    if (init?.method === 'DELETE') {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({}),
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

// ── Tests ────────────────────────────────────────────────────────────

describe('Bug Condition Exploration: OrganizationSettingsSection delete', () => {
  /**
   * Scenario 1 — Confirm dialog bug
   *
   * Expected behavior: clicking delete should render an in-app dialog (role="dialog").
   * Bug behavior: the component calls window.confirm() instead, so no dialog element appears.
   *
   * This test SHOULD FAIL on unfixed code (no role="dialog" in DOM).
   */
  it('should show an in-app confirmation dialog (role="dialog") when delete is clicked', async () => {
    await act(async () => {
      render(<OrganizationSettingsSection organizationId="org-123" />);
    });

    // Wait for org data to load
    await waitFor(() => {
      expect(mockFrom).toHaveBeenCalledWith('organizations');
    });

    // Find and click the delete button
    const deleteButton = screen.getByRole('button', { name: 'Delete' });
    await act(async () => {
      fireEvent.click(deleteButton);
    });

    // EXPECTED: an in-app dialog should appear in the DOM
    // BUG: window.confirm is used instead, so no dialog element exists
    const dialog = screen.queryByRole('dialog');
    expect(dialog).not.toBeNull();
  });

  /**
   * Scenario 2 — Navigation bug
   *
   * Expected behavior: after successful deletion, the user should be returned
   * to the organization overview route.
   */
  it('should return to the organization overview after successful deletion', async () => {
    await act(async () => {
      render(<OrganizationSettingsSection organizationId="org-123" />);
    });

    await waitFor(() => {
      expect(mockFrom).toHaveBeenCalledWith('organizations');
    });

    // Click delete — this now opens the ConfirmDialog
    const deleteButton = screen.getByRole('button', { name: 'Delete' });
    await act(async () => {
      fireEvent.click(deleteButton);
    });

    // Click the confirm button inside the ConfirmDialog to trigger actual deletion
    // The dialog has two buttons: Cancel and Delete (confirmLabel).
    // We need to find the confirm button inside the dialog.
    const dialog = screen.getByRole('dialog');
    const dialogButtons = dialog.querySelectorAll('button');
    // The confirm button is the last button in the dialog (after cancel)
    const confirmBtn = dialogButtons[dialogButtons.length - 1];
    await act(async () => {
      fireEvent.click(confirmBtn);
    });

    // Wait for the delete fetch to complete and navigation to happen
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/dashboard/organization');
      expect(mockRefresh).toHaveBeenCalled();
    });

    expect(mockPush).not.toHaveBeenCalled();
  });
});
