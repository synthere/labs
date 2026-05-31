/**
 * @file language-context.tsx
 * @brief 全站英文单语言上下文
 * @author npzhou
 * @date 2026-03-19
 */

'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from 'react';
import type { MessagesRoot } from './message-types';
import { enMessages } from './messages/en';
import type { Language } from './types';
import { GetMessageByPath, TString } from './utils';

type UnknownRecord = Record<string, unknown>;

type LanguageContextValue = {
  language: Language;
  /** BCP 47 tag for `Intl` and date formatting (maps from `language`). */
  localeTag: string;
  setLanguage: (lang: Language) => void;
  t: (path: string, fallback?: string) => string;
  tArray: (path: string) => unknown[];
  msg: MessagesRoot;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const msg = enMessages;

  const setLanguage = useCallback((_lang: Language) => {
    // English-only runtime: language switching is intentionally disabled.
  }, []);

  const t = useCallback((path: string, fallback?: string) => {
    return TString(msg as UnknownRecord, path, fallback ?? path);
  }, [msg]);

  const tArray = useCallback((path: string) => {
    const val = GetMessageByPath(msg as UnknownRecord, path);
    return Array.isArray(val) ? val : [];
  }, [msg]);

  const localeTag = 'en-US';

  const value = useMemo(
    () => ({
      language: 'en' as Language,
      localeTag,
      setLanguage,
      t,
      tArray,
      msg,
    }),
    [setLanguage, t, tArray, msg]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (ctx === null) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
