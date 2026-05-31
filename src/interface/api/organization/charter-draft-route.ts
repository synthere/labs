import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';
import { draftOrganizationCharterUseCase } from '@/application/charter/draft-organization-charter';

export async function POST(req: Request) {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const body = (payload ?? {}) as Record<string, unknown>;
  const brief = typeof body.brief === 'string' ? body.brief : '';

  try {
    const result = await draftOrganizationCharterUseCase({ brief });
    return NextResponse.json({
      fields: result.fields,
      outputLanguage: result.outputLanguage,
      provider: result.provider,
      model: result.model,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const validation =
      message.startsWith('Validation failed:') || message.includes('LLM provider');
    return NextResponse.json(
      { error: message },
      { status: validation ? 400 : 502 },
    );
  }
}
