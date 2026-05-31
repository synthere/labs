import { describe, expect, it, vi } from 'vitest';

import { createOrganizationUseCase } from '@/application/organization/create-organization';

describe('createOrganizationUseCase', () => {
  it('throws when name is empty', async () => {
    const supabase = {
      from: vi.fn(),
    } as never;

    await expect(
      createOrganizationUseCase({ supabase, founderId: 'u1', name: '   ' }),
    ).rejects.toThrow(/name is required/);
  });

  it('throws when startupCredits is negative', async () => {
    const supabase = {
      from: vi.fn(),
    } as never;

    await expect(
      createOrganizationUseCase({ supabase, founderId: 'u1', name: 'Acme', startupCredits: -1 }),
    ).rejects.toThrow(/startupCredits must be a non-negative number/);
  });

  it('inserts and maps row', async () => {
    const single = vi.fn().mockResolvedValue({
      data: {
        id: 'org-1',
        name: 'Acme',
        status: 'active',
        content_focus: '',
        style_guidelines: '',
        ethical_boundaries: '',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      error: null,
    });
    const from = vi.fn().mockReturnValue({
      insert: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({ single }),
      }),
    });
    const supabase = { from } as never;

    const row = await createOrganizationUseCase({
      supabase,
      founderId: 'u1',
      name: 'Acme',
      startupCredits: 100,
    });

    expect(from).toHaveBeenCalledWith('organizations');
    expect(row.id).toBe('org-1');
    expect(row.name).toBe('Acme');
  });
});
