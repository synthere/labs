'use client';

import Link from 'next/link';
import { ArrowRight, BrainCircuit, Network, Orbit, Sparkles } from 'lucide-react';
import { Card } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
import { PRIMARY_ACTION_LINK_BASE, SECONDARY_GHOST_LINK_BASE } from '@/lib/ui/primary-action-link-classes';


const pillarIcons = [Orbit, Network, BrainCircuit];

type Pillar = { title: string; desc: string };

export default function AboutPage() {
  const { t, tArray } = useLanguage();
  const pillarsRaw = tArray('about.pillars') as Pillar[];
  const pillars = pillarsRaw.map((item, i) => ({
    ...item,
    icon: pillarIcons[i] ?? Orbit,
  }));

  return (
    <main className="min-h-screen bg-nb-bg text-nb-text">
      <section className="mx-auto max-w-5xl px-6 py-16 lg:px-10 lg:py-24">
        <Link
          href="/"
          className="inline-flex items-center text-sm text-nb-text-muted transition-colors hover:text-nb-accent"
        >
          {t('about.backHome')}
        </Link>

        <div className="mt-10 inline-flex items-center rounded-full border border-nb-border-subtle bg-nb-accent-muted px-3 py-1 text-xs font-medium uppercase tracking-[0.18em] text-nb-accent">
          {t('about.eyebrow')}
        </div>
        <p className="mt-6 text-sm font-medium uppercase tracking-[0.24em] text-nb-text-muted">
          {t('about.lineAboveTitle')}
        </p>
        <h1 className="text-tech-gradient mt-5 text-xl font-bold leading-tight tracking-tight sm:text-xl">
          {t('about.h1Line1')}
          <br />
          {t('about.h1Line2')}
        </h1>
        <p className="mt-6 max-w-3xl text-base leading-8 text-nb-text-muted">
          {t('about.intro')}
        </p>
      </section>

      <section className="border-y bg-nb-border-subtle">
        <div className="mx-auto grid max-w-6xl gap-5 px-6 py-16 md:grid-cols-3 lg:px-10">
          {pillars.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title} className="bg-nb-sidebar-item-active" padding="lg">
                <div className="inline-flex rounded-2xl bg-nb-accent-muted p-3 text-nb-accent">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-5 text-xl font-semibold text-nb-text">{item.title}</h2>
                <p className="mt-4 text-sm leading-7 text-nb-text-muted">{item.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 py-16 lg:px-10">
        <div className="grid gap-8 lg:grid-cols-[0.95fr_1.05fr]">
          <Card className="bg-nb-sidebar-item-active" padding="lg">
            <div className="inline-flex rounded-2xl bg-nb-accent-muted p-3 text-nb-accent">
              <Sparkles className="h-5 w-5" />
            </div>
            <h2 className="mt-5 text-xl font-bold text-nb-text">{t('about.cardLeftTitle')}</h2>
            <p className="mt-5 text-base leading-8 text-nb-text-muted">
              {t('about.cardLeftBody')}
            </p>
          </Card>

          <Card className="bg-nb-sidebar-item-active" padding="lg">
            <h2 className="text-xl font-bold text-nb-text">{t('about.cardRightTitle')}</h2>
            <p className="mt-5 text-base leading-8 text-nb-text-muted">
              {t('about.cardRightBody1')}
            </p>
            <p className="mt-5 text-base leading-8 text-nb-text-muted">
              {t('about.cardRightBody2')}
            </p>
          </Card>
        </div>

        <div className="mt-14 rounded-[28px] border border-nb-border-subtle bg-nb-sidebar-item-active px-8 py-10 text-center shadow-[var(--shadow-card)]">
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-nb-text-muted">
            {t('about.closingEyebrow')}
          </p>
          <h2 className="mt-4 text-xl font-bold text-nb-text">
            {t('about.closingTitle')}
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-8 text-nb-text-muted">
            {t('about.closingBody')}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link
              href="/auth/register"
              className={`inline-flex items-center justify-center rounded-[var(--radius-lg)] px-6 py-3 text-base font-medium ${PRIMARY_ACTION_LINK_BASE}`}
            >
              {t('home.nav.getStarted')}
            </Link>
            <Link
              href="/"
              className={`inline-flex items-center justify-center rounded-[var(--radius-lg)] px-6 py-3 text-base font-medium ${SECONDARY_GHOST_LINK_BASE}`}
            >
              {t('about.backHomeCta')} <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
