'use client';

import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';

import { GetQueryClient } from '@/lib/query-client';

export function QueryProviders({ children }: { children: ReactNode }) {
  const queryClient = GetQueryClient();

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
