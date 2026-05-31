import 'server-only';

import { ProductListingRepository } from '@/infrastructure/db/supabase/repositories/product-listing-repository';
import { loadFounderContext } from '@/lib/app-shell/load-founder-context';
import type { ProductMarketInitialPayload } from './product-market-types';

export async function loadProductMarketInitial(): Promise<ProductMarketInitialPayload> {
  const { supabase, userId, organizations } = await loadFounderContext({ includeOrganizations: true });
  const repository = new ProductListingRepository(async () => supabase);

  const listings = await repository.listPublished({ limit: 100 });
  const founderListings = userId ? await repository.listByFounder(userId) : [];

  return {
    listings,
    founderListings,
    organizations,
  };
}
