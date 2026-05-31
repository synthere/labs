import { describe, expect, it, vi } from 'vitest';
import { createProductListingUseCase, updateProductListingUseCase } from './upsert-product-listing';

describe('product listing upsert use cases', () => {
  it('normalizes tags and defaults when creating listing', async () => {
    const repository = {
      create: vi.fn().mockResolvedValue({ id: 'listing-1' }),
    };

    await createProductListingUseCase({
      organizationId: 'org-1',
      title: 'Product A',
      tags: 'alpha, beta，gamma',
      createdByUserId: 'user-1',
      repository: repository as never,
    });

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'draft',
        launchStatus: 'idea',
        tags: ['alpha', 'beta', 'gamma'],
      }),
    );
  });

  it('passes trimmed patch fields to repository update', async () => {
    const repository = {
      updateById: vi.fn().mockResolvedValue({ id: 'listing-1' }),
    };

    await updateProductListingUseCase({
      listingId: 'listing-1',
      title: '  Product B  ',
      tags: ['  x ', 'y'],
      repository: repository as never,
    });

    expect(repository.updateById).toHaveBeenCalledWith(
      'listing-1',
      expect.objectContaining({
        title: 'Product B',
        tags: ['x', 'y'],
      }),
    );
  });
});
