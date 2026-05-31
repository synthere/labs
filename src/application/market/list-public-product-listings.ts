import { ProductListingRepository } from '@/infrastructure/db/supabase/repositories/product-listing-repository';
import type { ProductLaunchStatus, ProductListing } from '@/types/product-listing';

export async function listPublicProductListingsUseCase(input?: {
  q?: string;
  launchStatus?: ProductLaunchStatus;
  tag?: string;
  limit?: number;
  repository?: ProductListingRepository;
}): Promise<ProductListing[]> {
  const repository = input?.repository ?? new ProductListingRepository();
  return repository.listPublished({
    q: input?.q?.trim() || undefined,
    launchStatus: input?.launchStatus,
    tag: input?.tag?.trim() || undefined,
    limit: input?.limit,
  });
}
