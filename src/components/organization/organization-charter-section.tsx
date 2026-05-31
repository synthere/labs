'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { OrganizationCharterPanel } from '@/components/organization/organization-charter-panel';

type Props = {
  organizationId: string;
  /** 服务端预取的 ethical_boundaries，传入时跳过客户端查询 */
  fallbackGovernanceNotes?: string;
};

export function OrganizationCharterSection({
  organizationId,
  fallbackGovernanceNotes: fallbackProp,
}: Props) {
  const [fallbackGovernanceNotes, setFallbackGovernanceNotes] = useState(fallbackProp ?? '');

  useEffect(() => {
    // 已有服务端预取值，无需再查
    if (fallbackProp !== undefined) {
      return;
    }

    let active = true;

    void supabase
      .from('organizations')
      .select('ethical_boundaries')
      .eq('id', organizationId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) {
          return;
        }
        const row = data as Record<string, unknown> | null;
        setFallbackGovernanceNotes(String(row?.ethical_boundaries ?? ''));
      });

    return () => {
      active = false;
    };
  }, [organizationId, fallbackProp]);

  return (
    <OrganizationCharterPanel
      organizationId={organizationId}
      fallbackGovernanceNotes={fallbackGovernanceNotes}
    />
  );
}
