import { NextResponse } from 'next/server';
import { updateProductListingUseCase } from '@/application/market/upsert-product-listing';
import type { ProductLaunchStatus, ProductListingStatus } from '@/types/product-listing';
import { createSupabaseServer } from '@/lib/supabase/server';
import { requireAuthenticatedPrincipal } from '@/interface/api/market/authenticated-principal';

const ALLOWED_LAUNCH_STATUS: ProductLaunchStatus[] = ['idea', 'beta', 'ga', 'sunset'];
const ALLOWED_STATUS: ProductListingStatus[] = ['draft', 'published', 'archived'];

async function assertFounderAccessForListing(
  userId: string,
  listingId: string,
): Promise<{ ok: boolean; organizationId?: string }> {
  const supabase = await createSupabaseServer();
  const { data, error } = await supabase
    .from('organization_product_listings')
    .select('organization_id, organizations!inner(founder_id)')
    .eq('id', listingId)
    .eq('organizations.founder_id', userId)
    .maybeSingle();

  if (error || !data) {
    return { ok: false };
  }
  return { ok: true, organizationId: (data as { organization_id?: string }).organization_id };
}

function parseStatus(value: unknown): ProductListingStatus | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value as ProductListingStatus;
  return ALLOWED_STATUS.includes(normalized) ? normalized : undefined;
}

function parseLaunchStatus(value: unknown): ProductLaunchStatus | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value as ProductLaunchStatus;
  return ALLOWED_LAUNCH_STATUS.includes(normalized) ? normalized : undefined;
}

function parseTags(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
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

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ listingId: string }> },
) {
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) {
    return access;
  }

  const { listingId } = await params;
  const normalizedId = listingId?.trim() ?? '';
  if (!normalizedId) {
    return NextResponse.json({ error: 'listingId is required' }, { status: 400 });
  }

  const founderAccess = await assertFounderAccessForListing(access.userId, normalizedId);
  if (!founderAccess.ok) {
    return NextResponse.json({ error: 'Product listing not found or access denied' }, { status: 403 });
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const body = (payload ?? {}) as Record<string, unknown>;
  const status = body.status === undefined ? undefined : parseStatus(body.status);
  if (body.status !== undefined && status === undefined) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  }
  const launchStatus = body.launchStatus === undefined ? undefined : parseLaunchStatus(body.launchStatus);
  if (body.launchStatus !== undefined && launchStatus === undefined) {
    return NextResponse.json({ error: 'Invalid launchStatus' }, { status: 400 });
  }

  try {
    const listing = await updateProductListingUseCase({
      listingId: normalizedId,
      title: typeof body.title === 'string' ? body.title : undefined,
      summary: typeof body.summary === 'string' ? body.summary : undefined,
      status,
      launchStatus,
      tags: parseTags(body.tags),
      externalUrl:
        body.externalUrl === null ? null : typeof body.externalUrl === 'string' ? body.externalUrl : undefined,
      metricsJson:
        body.metricsJson && typeof body.metricsJson === 'object' && !Array.isArray(body.metricsJson)
          ? (body.metricsJson as Record<string, unknown>)
          : undefined,
    });
    return NextResponse.json({ listing });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
