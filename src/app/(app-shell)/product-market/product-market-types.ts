import type { FounderOrganizationRow } from '@/application/organization/founder-organization-row';
import type { ProductListing } from '@/types/product-listing';

export type ProductMarketInitialPayload = {
  listings: ProductListing[];
  founderListings: ProductListing[];
  organizations: FounderOrganizationRow[];
};
