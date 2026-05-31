/**
 * @file providers.tsx
 * @brief 根布局仅保留全局必需 Provider
 * @author npzhou
 * @date 2026-03-19
 */

'use client';

import type { ReactNode } from 'react';

import { LanguageProvider } from '@/lib/i18n/language-context';

export function Providers({ children }: { children: ReactNode }) {
  return <LanguageProvider>{children}</LanguageProvider>;
}

