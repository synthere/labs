import { describe, expect, it, vi } from 'vitest';
import { listPublicProductListingsUseCase } from './list-public-product-listings';

describe('listPublicProductListingsUseCase', () => {
  it('trims query inputs before forwarding to repository', async () => {
    const repository = {
      listPublished: vi.fn().mockResolvedValue([]),
    };

    await listPublicProductListingsUseCase({
      q: '  agent ops  ',
      tag: '  analytics ',
      launchStatus: 'beta',
      limit: 10,
      repository: repository as never,
    });

    expect(repository.listPublished).toHaveBeenCalledWith({
      q: 'agent ops',
      tag: 'analytics',
      launchStatus: 'beta',
      limit: 10,
    });
  });
});
