import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type {
  ProductLaunchStatus,
  ProductListing,
  ProductListingFilters,
  ProductListingStatus,
} from '@/types/product-listing';
import type { SupabaseClient } from '@supabase/supabase-js';

type SupabaseClientFactory = () => Promise<SupabaseClient> | SupabaseClient;
const LISTING_COLUMNS =
  'id,organization_id,title,summary,status,launch_status,tags,external_url,metrics_json,published_at,created_by_user_id,created_at,updated_at';

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function mapProductListingRow(row: Record<string, unknown>): ProductListing {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    organizationName: undefined,
    title: (row.title as string) ?? '',
    summary: (row.summary as string) ?? '',
    status: row.status as ProductListingStatus,
    launchStatus: row.launch_status as ProductLaunchStatus,
    tags: asStringArray(row.tags),
    externalUrl: (row.external_url as string | null) ?? undefined,
    metricsJson: asObject(row.metrics_json),
    publishedAt: (row.published_at as string | null) ?? undefined,
    createdByUserId: row.created_by_user_id as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

async function loadOrganizationNameMap(
  supabase: SupabaseClient,
  organizationIds: string[],
): Promise<Map<string, string>> {
  const uniqueIds = Array.from(new Set(organizationIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return new Map<string, string>();
  }

  const { data, error } = await supabase
    .from('organizations')
    .select('id,name')
    .in('id', uniqueIds);
  if (error) {
    throw new Error(`Failed to load organizations for listings: ${error.message}`);
  }

  const map = new Map<string, string>();
  for (const row of (data ?? []) as Array<{ id?: string; name?: string }>) {
    if (row.id && row.name) {
      map.set(row.id, row.name);
    }
  }
  return map;
}

function attachOrganizationName(
  listing: ProductListing,
  organizationNameMap: Map<string, string>,
): ProductListing {
  return {
    ...listing,
    organizationName: organizationNameMap.get(listing.organizationId),
  };
}

export class ProductListingRepository {
  constructor(
    private readonly clientFactory: SupabaseClientFactory = async () => getWorkflowDbClientOrServer(),
  ) {}

  private async getClient(): Promise<SupabaseClient> {
    return await this.clientFactory();
  }

  async listPublished(filters?: ProductListingFilters): Promise<ProductListing[]> {
    const supabase = await this.getClient();
    const limit = Math.min(Math.max(filters?.limit ?? 50, 1), 100);
    let query = supabase
      .from('organization_product_listings')
      .select(LISTING_COLUMNS)
      .eq('status', 'published')
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(limit);

    if (filters?.q) {
      query = query.or(`title.ilike.%${filters.q}%,summary.ilike.%${filters.q}%`);
    }
    if (filters?.launchStatus) {
      query = query.eq('launch_status', filters.launchStatus);
    }
    if (filters?.tag) {
      query = query.contains('tags', [filters.tag]);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`Failed to list published product listings: ${error.message}`);
    }
    const listings = ((data ?? []) as Record<string, unknown>[]).map(mapProductListingRow);
    const organizationNameMap = await loadOrganizationNameMap(
      supabase,
      listings.map((item) => item.organizationId),
    );
    return listings.map((item) => attachOrganizationName(item, organizationNameMap));
  }

  async listByFounder(userId: string): Promise<ProductListing[]> {
    const supabase = await this.getClient();
    const { data: organizations, error: organizationError } = await supabase
      .from('organizations')
      .select('id,name')
      .eq('founder_id', userId);
    if (organizationError) {
      throw new Error(`Failed to list founder organizations: ${organizationError.message}`);
    }
    const organizationRows = (organizations ?? []) as Array<{ id?: string; name?: string }>;
    const organizationIds = organizationRows
      .map((item) => item.id ?? '')
      .filter((item) => item.length > 0);
    if (organizationIds.length === 0) {
      return [];
    }
    const organizationNameMap = new Map<string, string>();
    for (const row of organizationRows) {
      if (row.id && row.name) {
        organizationNameMap.set(row.id, row.name);
      }
    }

    const { data, error } = await supabase
      .from('organization_product_listings')
      .select(LISTING_COLUMNS)
      .in('organization_id', organizationIds)
      .order('updated_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to list founder product listings: ${error.message}`);
    }
    const listings = ((data ?? []) as Record<string, unknown>[]).map(mapProductListingRow);
    return listings.map((item) => attachOrganizationName(item, organizationNameMap));
  }

  async create(input: {
    organizationId: string;
    title: string;
    summary: string;
    status: ProductListingStatus;
    launchStatus: ProductLaunchStatus;
    tags: string[];
    externalUrl?: string;
    metricsJson?: Record<string, unknown>;
    createdByUserId: string;
  }): Promise<ProductListing> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const isPublished = input.status === 'published';
    const { data, error } = await supabase
      .from('organization_product_listings')
      .insert({
        organization_id: input.organizationId,
        title: input.title,
        summary: input.summary,
        status: input.status,
        launch_status: input.launchStatus,
        tags: input.tags,
        external_url: input.externalUrl ?? null,
        metrics_json: input.metricsJson ?? {},
        published_at: isPublished ? now : null,
        created_by_user_id: input.createdByUserId,
        updated_at: now,
      })
      .select(LISTING_COLUMNS)
      .single();

    if (error || !data) {
      throw new Error(`Failed to create product listing: ${error?.message ?? 'insert failed'}`);
    }
    const listing = mapProductListingRow(data as Record<string, unknown>);
    const organizationNameMap = await loadOrganizationNameMap(supabase, [listing.organizationId]);
    return attachOrganizationName(listing, organizationNameMap);
  }

  async updateById(
    id: string,
    patch: Partial<{
      title: string;
      summary: string;
      status: ProductListingStatus;
      launchStatus: ProductLaunchStatus;
      tags: string[];
      externalUrl: string | null;
      metricsJson: Record<string, unknown>;
    }>,
  ): Promise<ProductListing> {
    const supabase = await this.getClient();
    const updatePayload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.title !== undefined) updatePayload.title = patch.title;
    if (patch.summary !== undefined) updatePayload.summary = patch.summary;
    if (patch.status !== undefined) {
      updatePayload.status = patch.status;
      if (patch.status === 'published') {
        updatePayload.published_at = new Date().toISOString();
      }
    }
    if (patch.launchStatus !== undefined) updatePayload.launch_status = patch.launchStatus;
    if (patch.tags !== undefined) updatePayload.tags = patch.tags;
    if (patch.externalUrl !== undefined) updatePayload.external_url = patch.externalUrl;
    if (patch.metricsJson !== undefined) updatePayload.metrics_json = patch.metricsJson;

    const { data, error } = await supabase
      .from('organization_product_listings')
      .update(updatePayload)
      .eq('id', id)
      .select(LISTING_COLUMNS)
      .single();

    if (error || !data) {
      throw new Error(`Failed to update product listing: ${error?.message ?? 'update failed'}`);
    }
    const listing = mapProductListingRow(data as Record<string, unknown>);
    const organizationNameMap = await loadOrganizationNameMap(supabase, [listing.organizationId]);
    return attachOrganizationName(listing, organizationNameMap);
  }
}
