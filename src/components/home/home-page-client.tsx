"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIcon,
  AgentIcon,
  ArrowRightIcon,
  ChevronRightIcon,
  FileCheckIcon,
  OrganizationIcon,
  PlanIcon,
  RiskIcon,
  ShieldCheckIcon,
  TargetIcon,
  WalletIcon,
  WorkflowIcon,
} from "@/components/icons/home-icons";
import { Card, Skeleton } from "@/components/ui";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  PRIMARY_ACTION_LINK_BASE,
  SECONDARY_GHOST_LINK_BASE,
} from "@/lib/ui/primary-action-link-classes";

type RuntimeStep = {
  title: string;
  desc: string;
  object: string;
};

type BentoItem = {
  title: string;
  desc: string;
  meta: string;
  href: string;
  size: "wide" | "tall" | "normal" | "small";
};

type PrincipleItem = {
  title: string;
  desc: string;
};

type ProofItem = {
  title: string;
  desc: string;
  status: string;
};

const navLinks = [
  { href: "#runtime-model", labelKey: "home.nav.systemStructure" },
  { href: "#product", labelKey: "home.nav.coreModules" },
  { href: "#market-network", labelKey: "home.nav.marketNetwork" },
  { href: "#proof", labelKey: "home.nav.trustProof" },
  { href: "/about", labelKey: "home.nav.about" },
];

const runtimeIcons = [TargetIcon, PlanIcon, WorkflowIcon, AgentIcon, ShieldCheckIcon, WalletIcon];

const bentoIcons = [OrganizationIcon, WorkflowIcon, AgentIcon, RiskIcon, WalletIcon, ActivityIcon];

const principleIcons = [TargetIcon, PlanIcon, ShieldCheckIcon, ActivityIcon];

const proofIcons = [
  FileCheckIcon,
  PlanIcon,
  ShieldCheckIcon,
  WorkflowIcon,
  AgentIcon,
  RiskIcon,
  WalletIcon,
  ActivityIcon,
];

const runtimeNodeLayout = [
  "lg:left-[4%] lg:top-[15%]",
  "lg:left-[37%] lg:top-[5%]",
  "lg:right-[4%] lg:top-[15%]",
  "lg:right-[4%] lg:bottom-[15%]",
  "lg:left-[37%] lg:bottom-[5%]",
  "lg:left-[4%] lg:bottom-[15%]",
];

function SectionHeader({ kicker, title, body }: { kicker: string; title: string; body: string }) {
  return (
    <div className="max-w-3xl">
      <p className="text-sm font-medium uppercase tracking-[0.18em] text-nb-accent">{kicker}</p>
      <h2 className="mt-4 text-xl font-semibold text-nb-text sm:text-2xl">{title}</h2>
      <p className="mt-4 text-base leading-7 text-nb-text-muted">{body}</p>
    </div>
  );
}

function RuntimeModelDiagram({
  steps,
}: {
  steps: Array<RuntimeStep & { icon: typeof OrganizationIcon }>;
}) {
  const { t } = useLanguage();

  return (
    <Card
      className="runtime-model-diagram mt-10 border-white/[0.07] bg-white/[0.018] p-4 sm:p-5 lg:min-h-[660px] lg:p-0"
      padding="none"
    >
      <svg
        className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block"
        viewBox="0 0 1000 660"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="runtimeFlowStroke" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.24" />
            <stop offset="50%" stopColor="#3b82f6" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.2" />
          </linearGradient>
          <marker
            id="runtimeArrow"
            markerHeight="8"
            markerWidth="8"
            orient="auto"
            refX="7"
            refY="4"
          >
            <path d="M0 0L8 4L0 8Z" fill="#60a5fa" fillOpacity="0.8" />
          </marker>
        </defs>
        <path
          className="runtime-flow-path"
          d="M260 170 C350 86 430 72 500 96 C575 72 650 88 740 170 C834 248 846 340 760 492 C648 582 560 596 500 570 C430 596 350 582 240 492 C154 340 166 248 260 170Z"
          fill="none"
          markerEnd="url(#runtimeArrow)"
          stroke="url(#runtimeFlowStroke)"
          strokeWidth="1.6"
        />
        {[
          "M500 330L235 183",
          "M500 330L500 132",
          "M500 330L765 183",
          "M500 330L765 477",
          "M500 330L500 528",
          "M500 330L235 477",
        ].map((path) => (
          <path
            key={path}
            d={path}
            fill="none"
            stroke="#3b82f6"
            strokeDasharray="5 10"
            strokeOpacity="0.18"
            strokeWidth="1.2"
          />
        ))}
        <circle
          cx="500"
          cy="330"
          fill="none"
          r="154"
          stroke="#ffffff"
          strokeDasharray="2 12"
          strokeOpacity="0.12"
        />
      </svg>

      <div className="relative grid gap-4 lg:min-h-[660px] lg:block">
        <div className="runtime-diagram-core order-first rounded-[var(--radius-xl)] border border-white/[0.1] bg-[#0a0a0a] p-5 text-center lg:absolute lg:left-1/2 lg:top-1/2 lg:w-[280px] lg:-translate-x-1/2 lg:-translate-y-1/2">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-nb-accent">
            {t("home.runtime.diagramCoreEyebrow")}
          </p>
          <h3 className="mt-3 text-xl font-semibold text-nb-text">
            {t("home.runtime.diagramCoreTitle")}
          </h3>
          <p className="mt-3 text-sm leading-6 text-nb-text-muted">
            {t("home.runtime.diagramCoreBody")}
          </p>
        </div>

        {steps.map((item, index) => {
          const Icon = item.icon;
          return (
            <Card
              key={item.title}
              className={[
                "runtime-diagram-node border-white/[0.08] bg-[#080808]/90 lg:absolute lg:w-[265px]",
                runtimeNodeLayout[index] ?? "",
              ].join(" ")}
              padding="md"
            >
              <div className="flex items-start gap-3">
                <div className="runtime-node-glyph text-nb-accent">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-base font-semibold text-nb-text">{item.title}</h3>
                    <span className="shrink-0 rounded-full border border-white/[0.08] px-2 py-0.5 text-[11px] text-nb-text-subtle">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-nb-text-muted">{item.desc}</p>
                  <p className="mt-3 rounded-md border border-white/[0.06] bg-black/25 px-2.5 py-1.5 font-mono text-[11px] text-nb-text-subtle">
                    {item.object}
                  </p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </Card>
  );
}

function RuntimeHeroVisual() {
  const { t, tArray } = useLanguage();
  const events = tArray("home.hero.events") as string[];

  return (
    <Card
      className="home-product-console relative min-h-[520px] border-white/[0.08] bg-[#0a0a0a] p-0"
      padding="none"
    >
      <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-nb-text-subtle">
            {t("home.hero.visualLabel")}
          </p>
          <p className="mt-1 text-sm font-semibold text-nb-text">{t("home.hero.visualOrg")}</p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-3 py-1 text-xs font-medium text-emerald-200">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
          {t("home.hero.visualStatus")}
        </div>
      </div>

      <div className="grid gap-4 p-5 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-[var(--radius-xl)] border border-white/[0.07] bg-[#080808] p-4">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm font-semibold text-nb-text">{t("home.hero.visualGraphTitle")}</p>
            <span className="rounded-full border border-white/[0.08] px-2.5 py-1 text-xs text-nb-text-subtle">
              queue active
            </span>
          </div>

          <div className="home-graph">
            <div className="home-graph-node home-graph-node-primary">
              <span>{t("home.hero.nodeCharter")}</span>
            </div>
            <div className="home-graph-node">
              <span>{t("home.hero.nodePlan")}</span>
            </div>
            <div className="home-graph-node home-graph-node-wide">
              <span>{t("home.hero.nodeGraph")}</span>
            </div>
            <div className="home-graph-node">
              <span>{t("home.hero.nodeTasks")}</span>
            </div>
            <div className="home-graph-node home-graph-node-warning">
              <span>{t("home.hero.nodeGovernance")}</span>
            </div>
            <div className="home-graph-node">
              <span>{t("home.hero.nodeCredits")}</span>
            </div>
          </div>
        </div>

        <div className="grid gap-3">
          {[
            ["home.hero.metricGovernance", "2", "text-nb-text"],
            ["home.hero.metricCredits", "12,480", "text-nb-text"],
            ["home.hero.metricAgents", "8", "text-nb-text"],
            ["home.hero.metricMarket", "23", "text-nb-text"],
          ].map(([labelKey, value, color]) => (
            <div
              key={labelKey}
              className="rounded-[var(--radius-lg)] border border-white/[0.07] bg-[#080808] px-4 py-3"
            >
              <p className="text-xs uppercase tracking-[0.14em] text-nb-text-subtle">
                {t(labelKey)}
              </p>
              <p className={`mt-1 text-2xl font-semibold ${color}`}>{value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-white/[0.07] px-5 py-4">
        <p className="mb-3 text-xs uppercase tracking-[0.18em] text-nb-text-subtle">
          {t("home.hero.eventFeed")}
        </p>
        <div className="space-y-2">
          {events.map((event, index) => (
            <div
              key={event}
              className="flex items-center gap-3 rounded-[var(--radius-lg)] border border-white/[0.06] bg-[#080808] px-3 py-2 text-sm text-nb-text-muted"
            >
              <span
                className={[
                  "h-1.5 w-1.5 rounded-full",
                  index === 2 ? "bg-amber-300" : "bg-nb-accent",
                ].join(" ")}
              />
              {event}
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

function ProductBento({ items }: { items: Array<BentoItem & { icon: typeof OrganizationIcon }> }) {
  const sizeClasses = {
    wide: "lg:col-span-7",
    tall: "lg:col-span-5 lg:row-span-2",
    normal: "lg:col-span-6",
    small: "lg:col-span-4",
  };

  return (
    <div className="mt-10 grid gap-4 lg:grid-cols-12">
      {items.map((item, index) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.title}
            href={item.href}
            className={["group block", sizeClasses[item.size]].join(" ")}
          >
            <Card className="h-full border-white/[0.07] bg-[#0a0a0a]" padding="lg" hover>
              <div className="flex items-start justify-between gap-4">
                <div className="home-product-glyph text-nb-accent">
                  <Icon className="h-6 w-6" />
                </div>
                <span className="text-xs uppercase tracking-[0.16em] text-nb-text-subtle">
                  {item.meta}
                </span>
              </div>
              <h3 className="mt-6 text-lg font-semibold text-nb-text">{item.title}</h3>
              <p className="mt-3 text-sm leading-6 text-nb-text-muted">{item.desc}</p>
              <div className="mt-6 overflow-hidden rounded-[var(--radius-lg)] border border-white/[0.06] bg-[#080808] p-3">
                {index === 0 ? (
                  <div className="space-y-2">
                    {["Charter", "Strategic plan", "Execution", "Governance"].map((label) => (
                      <div
                        key={label}
                        className="flex items-center justify-between rounded-md bg-white/[0.035] px-3 py-2 text-xs text-nb-text-muted"
                      >
                        <span>{label}</span>
                        <span className="text-nb-accent">open</span>
                      </div>
                    ))}
                  </div>
                ) : index === 1 ? (
                  <div className="grid grid-cols-3 gap-2">
                    {["queued", "running", "review", "blocked", "done", "retry"].map((label) => (
                      <div
                        key={label}
                        className="rounded-md border border-white/[0.06] bg-white/[0.03] px-2 py-3 text-center text-xs text-nb-text-muted"
                      >
                        {label}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {["strategy", "analysis", "coding", "automation", "review"].map((label) => (
                      <span
                        key={label}
                        className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-xs text-nb-text-muted"
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <span className="mt-5 inline-flex items-center text-sm font-medium text-nb-accent">
                Open module
                <ArrowRightIcon className="ml-1 h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Card>
          </Link>
        );
      })}
    </div>
  );
}

export default function HomePageClient() {
  const { t, tArray } = useLanguage();
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import("@/lib/supabase/client").then(({ supabase }) => {
      if (cancelled) {
        return;
      }
      void supabase.auth
        .getUser()
        .then(({ data: { user } }) => {
          if (!cancelled) {
            setLoggedIn(!!user);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setLoggedIn(false);
          }
        });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const primaryHref = loggedIn ? "/dashboard/organization" : "/auth/register";
  const primaryText = loggedIn ? t("home.nav.enterSystem") : t("home.nav.getStarted");

  const runtimeSteps = useMemo(() => {
    return (tArray("home.runtime.steps") as RuntimeStep[]).map((item, index) => ({
      ...item,
      icon: runtimeIcons[index] ?? WorkflowIcon,
    }));
  }, [tArray]);

  const bentoItems = useMemo(() => {
    return (tArray("home.product.items") as BentoItem[]).map((item, index) => ({
      ...item,
      icon: bentoIcons[index] ?? OrganizationIcon,
    }));
  }, [tArray]);

  const principles = useMemo(() => {
    return (tArray("home.principles.items") as PrincipleItem[]).map((item, index) => ({
      ...item,
      icon: principleIcons[index] ?? TargetIcon,
    }));
  }, [tArray]);

  const proofItems = useMemo(() => {
    return (tArray("home.proof.items") as ProofItem[]).map((item, index) => ({
      ...item,
      icon: proofIcons[index] ?? FileCheckIcon,
    }));
  }, [tArray]);

  const marketTags = tArray("home.market.tags") as string[];

  return (
    <main className="min-h-screen bg-nb-bg text-nb-text">
      <nav className="sticky top-0 z-20 border-b border-white/[0.06] bg-nb-bg/80 px-4 py-3 backdrop-blur-md sm:px-6 lg:px-10">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex min-w-0 items-center gap-8">
            <Link
              href="/"
              className="flex items-center gap-2 text-lg font-semibold uppercase tracking-[0.18em] text-white"
            >
              <Image
                src="/brand-icon.svg?v=30"
                alt={t("brand.name")}
                width={22}
                height={22}
                className="h-[22px] w-[22px]"
                priority
                unoptimized
              />
              {t("brand.name")}
            </Link>
            <div className="hidden items-center gap-5 text-sm text-nb-text-muted lg:flex">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="transition-colors hover:text-white"
                >
                  {t(link.labelKey)}
                </Link>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {loggedIn === null ? null : loggedIn ? (
              <Link
                href="/dashboard"
                className={`inline-flex items-center justify-center rounded-[var(--radius-lg)] px-4 py-2 text-sm font-medium ${PRIMARY_ACTION_LINK_BASE}`}
              >
                {t("home.nav.enterSystem")}
              </Link>
            ) : (
              <>
                <Link
                  href="/auth/login"
                  className={`hidden items-center justify-center rounded-[var(--radius-lg)] px-4 py-2 text-sm font-medium sm:inline-flex ${SECONDARY_GHOST_LINK_BASE}`}
                >
                  {t("home.nav.login")}
                </Link>
                <Link
                  href="/auth/register"
                  className={`inline-flex items-center justify-center rounded-[var(--radius-lg)] px-4 py-2 text-sm font-medium ${PRIMARY_ACTION_LINK_BASE}`}
                >
                  {t("home.nav.getStarted")}
                </Link>
              </>
            )}
            {loggedIn === null && <Skeleton className="h-9 w-24" />}
          </div>
        </div>
      </nav>

      <section className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[0.92fr_1.08fr] lg:px-10 lg:py-24">
        <div className="flex flex-col justify-center">
          <p className="text-sm font-medium uppercase tracking-[0.22em] text-nb-accent">
            {t("home.hero.eyebrow")}
          </p>
          <h1 className="mt-5 text-4xl font-semibold leading-[1.05] text-nb-text sm:text-5xl lg:text-6xl">
            {t("home.hero.titleLine1")}
            <br />
            {t("home.hero.titleLine2")}
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-nb-text-muted">
            {t("home.hero.subtitle")}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href={primaryHref}
              className={`inline-flex items-center justify-center rounded-[var(--radius-lg)] px-5 py-2.5 text-sm font-semibold sm:text-base ${PRIMARY_ACTION_LINK_BASE}`}
            >
              {primaryText}
            </Link>
            <Link
              href="#runtime-model"
              className={`inline-flex items-center justify-center rounded-[var(--radius-lg)] px-5 py-2.5 text-sm font-semibold sm:text-base ${SECONDARY_GHOST_LINK_BASE}`}
            >
              {t("home.hero.ctaDemo")}
              <ChevronRightIcon className="ml-1 h-4 w-4" />
            </Link>
          </div>
          <div className="mt-8 grid max-w-xl grid-cols-3 gap-3">
            {[
              ["home.hero.statOrganizations", "Multi-org"],
              ["home.hero.statRuntime", "Runtime"],
              ["home.hero.statGovernance", "Exception"],
            ].map(([labelKey, value]) => (
              <div
                key={labelKey}
                className="rounded-[var(--radius-lg)] border border-white/[0.07] bg-[#0a0a0a] px-3 py-3"
              >
                <p className="text-xs uppercase tracking-[0.14em] text-nb-text-subtle">{value}</p>
                <p className="mt-1 text-sm font-medium text-nb-text">{t(labelKey)}</p>
              </div>
            ))}
          </div>
        </div>

        <RuntimeHeroVisual />
      </section>

      <section
        id="runtime-model"
        className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-10"
      >
        <SectionHeader
          kicker={t("home.runtime.kicker")}
          title={t("home.runtime.title")}
          body={t("home.runtime.body")}
        />
        <RuntimeModelDiagram steps={runtimeSteps} />
      </section>

      <section id="product" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-10">
        <SectionHeader
          kicker={t("home.product.kicker")}
          title={t("home.product.title")}
          body={t("home.product.body")}
        />
        <ProductBento items={bentoItems} />
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-10">
        <SectionHeader
          kicker={t("home.principles.kicker")}
          title={t("home.principles.title")}
          body={t("home.principles.body")}
        />
        <div className="mt-10 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {principles.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title} className="border-white/[0.07] bg-[#0a0a0a]" padding="lg">
                <div className="home-principle-glyph text-nb-accent">
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="mt-6 text-lg font-semibold text-nb-text">{item.title}</h3>
                <p className="mt-3 text-sm leading-6 text-nb-text-muted">{item.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      <section
        id="market-network"
        className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[0.9fr_1.1fr] lg:px-10"
      >
        <div>
          <SectionHeader
            kicker={t("home.market.kicker")}
            title={t("home.market.title")}
            body={t("home.market.body")}
          />
          <div className="mt-8 flex flex-wrap gap-2">
            {marketTags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-white/[0.08] bg-white/[0.02] px-3 py-1.5 text-sm text-nb-text-muted"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        <Card className="home-market-map border-white/[0.07] bg-[#0a0a0a]" padding="lg">
          <div className="grid gap-4 md:grid-cols-[1fr_0.9fr]">
            <div className="rounded-[var(--radius-xl)] border border-white/[0.08] bg-[#080808] p-5">
              <p className="text-xs uppercase tracking-[0.18em] text-nb-accent">
                founder-owned org
              </p>
              <h3 className="mt-3 text-xl font-semibold text-nb-text">SynthereLabs Studio</h3>
              <p className="mt-3 text-sm leading-6 text-nb-text-muted">
                Charter, budget, escalation policy, and current strategic plan.
              </p>
            </div>
            <div className="space-y-3">
              {["market agent pool", "staffing contract", "task routing"].map((label) => (
                <div
                  key={label}
                  className="rounded-[var(--radius-lg)] border border-white/[0.07] bg-[#080808] px-4 py-3 text-sm text-nb-text-muted"
                >
                  {label}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {["strategy", "automation", "analysis"].map((label) => (
              <div
                key={label}
                className="rounded-[var(--radius-lg)] border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-sm text-nb-text-muted"
              >
                {label}
              </div>
            ))}
          </div>
        </Card>
      </section>

      <section id="proof" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-10">
        <SectionHeader
          kicker={t("home.proof.kicker")}
          title={t("home.proof.title")}
          body={t("home.proof.body")}
        />
        <div className="mt-10 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {proofItems.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title} className="border-white/[0.07] bg-[#0a0a0a]" padding="md">
                <div className="flex items-start justify-between gap-4">
                  <div className="text-nb-accent">
                    <Icon className="h-6 w-6" />
                  </div>
                  <span className="rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2.5 py-1 text-xs text-emerald-200">
                    {item.status}
                  </span>
                </div>
                <h3 className="mt-5 text-base font-semibold text-nb-text">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-nb-text-muted">{item.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pb-16 lg:px-10">
        <div className="rounded-[var(--radius-2xl)] border border-white/[0.08] bg-[#0a0a0a] px-6 py-10 sm:px-8 lg:px-10">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-3xl">
              <p className="text-sm font-medium uppercase tracking-[0.18em] text-nb-accent">
                {t("home.cta.kicker")}
              </p>
              <h2 className="mt-4 text-2xl font-semibold text-nb-text">{t("home.cta.title")}</h2>
              <p className="mt-4 text-base leading-7 text-nb-text-muted">{t("home.cta.body")}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href={primaryHref}
                className={`inline-flex items-center justify-center rounded-[var(--radius-lg)] px-5 py-2.5 text-sm font-semibold ${PRIMARY_ACTION_LINK_BASE}`}
              >
                {primaryText}
              </Link>
              <Link
                href="/about"
                className={`inline-flex items-center justify-center rounded-[var(--radius-lg)] px-5 py-2.5 text-sm font-semibold ${SECONDARY_GHOST_LINK_BASE}`}
              >
                {t("home.cta.aboutWithBrand")}
                <ArrowRightIcon className="ml-2 h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/[0.06] bg-black/20 px-6 py-10 lg:px-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-lg font-semibold uppercase tracking-[0.18em] text-nb-text">
              {t("brand.name")}
            </p>
            <p className="mt-3 max-w-md text-sm leading-7 text-nb-text-muted">
              {t("home.footer.tagline")}
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-nb-text-muted">
            <Link href="#runtime-model" className="transition-colors hover:text-nb-accent">
              {t("home.nav.systemStructure")}
            </Link>
            <Link href="#product" className="transition-colors hover:text-nb-accent">
              {t("home.nav.coreModules")}
            </Link>
            <Link href="/about" className="transition-colors hover:text-nb-accent">
              {t("home.footer.aboutLink")}
            </Link>
            <Link href={primaryHref} className="transition-colors hover:text-nb-accent">
              {t("home.footer.getStartedLink")}
            </Link>
          </div>
        </div>
        <p className="mx-auto mt-8 max-w-7xl text-sm text-nb-text-subtle">
          {t("home.footer.copyright")}
        </p>
      </footer>
    </main>
  );
}
