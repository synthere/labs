export type ProductListingStatus = 'draft' | 'published' | 'archived';

export type ProductLaunchStatus = 'idea' | 'beta' | 'ga' | 'sunset';

export interface ProductListing {
  id: string;
  organizationId: string;
  organizationName?: string;
  title: string;
  summary: string;
  status: ProductListingStatus;
  launchStatus: ProductLaunchStatus;
  tags: string[];
  externalUrl?: string;
  metricsJson: Record<string, unknown>;
  publishedAt?: string;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductListingFilters {
  q?: string;
  launchStatus?: ProductLaunchStatus;
  tag?: string;
  limit?: number;
}
