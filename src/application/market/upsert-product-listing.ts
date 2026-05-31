import { ProductListingRepository } from '@/infrastructure/db/supabase/repositories/product-listing-repository';
import type { ProductLaunchStatus, ProductListing, ProductListingStatus } from '@/types/product-listing';

function normalizeTags(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(/[,，]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export async function createProductListingUseCase(input: {
  organizationId: string;
  title: string;
  summary?: string;
  status?: ProductListingStatus;
  launchStatus?: ProductLaunchStatus;
  tags?: unknown;
  externalUrl?: string;
  metricsJson?: Record<string, unknown>;
  createdByUserId: string;
  repository?: ProductListingRepository;
}): Promise<ProductListing> {
  const organizationId = input.organizationId.trim();
  const title = input.title.trim();
  const createdByUserId = input.createdByUserId.trim();
  if (!organizationId) {
    throw new Error('Validation failed: organizationId is required');
  }
  if (!title) {
    throw new Error('Validation failed: title is required');
  }
  if (!createdByUserId) {
    throw new Error('Validation failed: createdByUserId is required');
  }

  const repository = input.repository ?? new ProductListingRepository();
  return repository.create({
    organizationId,
    title,
    summary: input.summary?.trim() ?? '',
    status: input.status ?? 'draft',
    launchStatus: input.launchStatus ?? 'idea',
    tags: normalizeTags(input.tags),
    externalUrl: input.externalUrl?.trim() || undefined,
    metricsJson: input.metricsJson ?? {},
    createdByUserId,
  });
}

export async function updateProductListingUseCase(input: {
  listingId: string;
  title?: string;
  summary?: string;
  status?: ProductListingStatus;
  launchStatus?: ProductLaunchStatus;
  tags?: unknown;
  externalUrl?: string | null;
  metricsJson?: Record<string, unknown>;
  repository?: ProductListingRepository;
}): Promise<ProductListing> {
  const listingId = input.listingId.trim();
  if (!listingId) {
    throw new Error('Validation failed: listingId is required');
  }

  const repository = input.repository ?? new ProductListingRepository();
  return repository.updateById(listingId, {
    title: input.title?.trim(),
    summary: input.summary?.trim(),
    status: input.status,
    launchStatus: input.launchStatus,
    tags: input.tags !== undefined ? normalizeTags(input.tags) : undefined,
    externalUrl: input.externalUrl === null ? null : input.externalUrl?.trim(),
    metricsJson: input.metricsJson,
  });
}
