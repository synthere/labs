import { NextResponse } from 'next/server';
import { listPublicProductListingsUseCase } from '@/application/market/list-public-product-listings';
import { createProductListingUseCase } from '@/application/market/upsert-product-listing';
import type { ProductLaunchStatus, ProductListingStatus } from '@/types/product-listing';
import { createSupabaseServer } from '@/lib/supabase/server';
import { requireAuthenticatedPrincipal } from '@/interface/api/market/authenticated-principal';

const ALLOWED_LAUNCH_STATUS: ProductLaunchStatus[] = ['idea', 'beta', 'ga', 'sunset'];
const ALLOWED_STATUS: ProductListingStatus[] = ['draft', 'published', 'archived'];

async function assertFounderAccess(userId: string, organizationId: string): Promise<boolean> {
  const supabase = await createSupabaseServer();
  const { data, error } = await supabase
    .from('organizations')
    .select('id')
    .eq('id', organizationId)
    .eq('founder_id', userId)
    .maybeSingle();
  return !error && Boolean(data);
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string');
  }
  if (typeof value === 'string') {
    return value
      .split(/[,，]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export async function GET(req: Request) {
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) {
    return access;
  }

  const url = new URL(req.url);
  const q = url.searchParams.get('q') ?? '';
  const launchStatusRaw = url.searchParams.get('launch_status') ?? '';
  const launchStatus = ALLOWED_LAUNCH_STATUS.find((item) => item === launchStatusRaw);
  const tag = url.searchParams.get('tag') ?? '';
  const limitRaw = Number(url.searchParams.get('limit') ?? '');
  const limit = Number.isFinite(limitRaw) ? limitRaw : undefined;

  try {
    const listings = await listPublicProductListingsUseCase({
      q,
      launchStatus,
      tag,
      limit,
    });
    return NextResponse.json({ listings });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(req: Request) {
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) {
    return access;
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const body = (payload ?? {}) as Record<string, unknown>;
  const organizationId = typeof body.organizationId === 'string' ? body.organizationId.trim() : '';
  if (!organizationId) {
    return NextResponse.json({ error: 'organizationId is required' }, { status: 400 });
  }

  const founderAccess = await assertFounderAccess(access.userId, organizationId);
  if (!founderAccess) {
    return NextResponse.json({ error: 'Organization not found or access denied' }, { status: 403 });
  }

  const status =
    typeof body.status === 'string' && ALLOWED_STATUS.includes(body.status as ProductListingStatus)
      ? (body.status as ProductListingStatus)
      : 'draft';

  const launchStatus =
    typeof body.launchStatus === 'string' &&
    ALLOWED_LAUNCH_STATUS.includes(body.launchStatus as ProductLaunchStatus)
      ? (body.launchStatus as ProductLaunchStatus)
      : 'idea';

  try {
    const listing = await createProductListingUseCase({
      organizationId,
      title: typeof body.title === 'string' ? body.title : '',
      summary: typeof body.summary === 'string' ? body.summary : '',
      status,
      launchStatus,
      tags: asStringArray(body.tags),
      externalUrl: typeof body.externalUrl === 'string' ? body.externalUrl : undefined,
      metricsJson:
        body.metricsJson && typeof body.metricsJson === 'object' && !Array.isArray(body.metricsJson)
          ? (body.metricsJson as Record<string, unknown>)
          : {},
      createdByUserId: access.userId,
    });
    return NextResponse.json({ listing }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
