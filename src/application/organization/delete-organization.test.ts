import { describe, expect, it, vi } from 'vitest';

import { deleteOrganizationUseCase } from '@/application/organization/delete-organization';

describe('deleteOrganizationUseCase', () => {
  it('throws when organizationId is empty', async () => {
    const supabase = {
      from: vi.fn(),
    } as never;

    await expect(
      deleteOrganizationUseCase({ supabase, organizationId: '   ', founderId: 'u1' }),
    ).rejects.toThrow(/organizationId is required/);
  });

  it('deletes founder-owned organization', async () => {
    const eqFounder = vi.fn().mockResolvedValue({
      error: null,
      count: 1,
    });
    const eqId = vi.fn().mockReturnValue({
      eq: eqFounder,
    });
    const from = vi.fn().mockReturnValue({
      delete: vi.fn().mockReturnValue({
        eq: eqId,
      }),
    });
    const supabase = { from } as never;

    await expect(
      deleteOrganizationUseCase({
        supabase,
        organizationId: 'org-1',
        founderId: 'u1',
      }),
    ).resolves.toBeUndefined();

    expect(from).toHaveBeenCalledWith('organizations');
  });
});
