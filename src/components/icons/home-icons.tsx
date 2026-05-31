/**
 * Bespoke vector icons for the landing page.
 * Design: 24×24 viewBox, 1.6px stroke, rounded caps/joins, no background fill,
 * uses currentColor so callers can tint via Tailwind text-* classes.
 *
 * Each icon composes multiple simple geometric primitives with small accent
 * details to feel more refined than generic single-stroke icon sets.
 */

interface IconProps {
  className?: string;
}

const base = {
  viewBox: '0 0 24 24',
  fill: 'none' as const,
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  xmlns: 'http://www.w3.org/2000/svg',
};

/** Organization — layered building with inner window grid */
export function OrganizationIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M4 21V8l5-3 5 3v13" />
      <path d="M14 21V11h6v10" />
      <path d="M4 21h16" />
      <path d="M7 9.5v1.2M11 9.5v1.2M7 13v1.2M11 13v1.2M7 16.5v1.2M11 16.5v1.2" strokeLinecap="round" />
      <path d="M16.5 14v1.2M18.5 14v1.2M16.5 17.5v1.2M18.5 17.5v1.2" strokeLinecap="round" />
    </svg>
  );
}

/** Plan — gantt bars on a timeline grid */
export function PlanIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9h18" />
      <rect x="6" y="12" width="8" height="2.2" rx="1.1" />
      <rect x="9" y="16" width="9" height="2.2" rx="1.1" />
      <path d="M7 4v2M17 4v2" />
    </svg>
  );
}

/** Risk — shield with lightning strike */
export function RiskIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M12 3l7 2.5v6c0 4.2-2.9 7.9-7 9-4.1-1.1-7-4.8-7-9v-6L12 3z" />
      <path d="M12.6 8.5l-3 5h2.4l-.6 3 3-5h-2.4l.6-3z" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Wallet — stacked purse with card slot and accent coin */
export function WalletIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M3 8.5a2.5 2.5 0 0 1 2.5-2.5h11A2.5 2.5 0 0 1 19 8.5V10H5a2 2 0 0 0 0 4h14v4.5A1.5 1.5 0 0 1 17.5 20h-12A2.5 2.5 0 0 1 3 17.5v-9z" />
      <circle cx="16" cy="12" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Bot / Agent — rounded head with antenna, eyes, and chip lines */
export function AgentIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M12 3v2" />
      <circle cx="12" cy="3" r="0.9" fill="currentColor" stroke="none" />
      <rect x="4.5" y="6.5" width="15" height="11" rx="3.5" />
      <circle cx="9" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <path d="M9.5 15.2h5" />
      <path d="M2 11v3M22 11v3" />
    </svg>
  );
}

/** Target — bullseye with crosshair ticks */
export function TargetIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
      <path d="M12 1v2.5M12 20.5V23M1 12h2.5M20.5 12H23" />
    </svg>
  );
}

/** Workflow — three nodes connected by orthogonal paths */
export function WorkflowIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <rect x="3" y="3.5" width="6.5" height="5" rx="1.3" />
      <rect x="14.5" y="3.5" width="6.5" height="5" rx="1.3" />
      <rect x="8.75" y="15.5" width="6.5" height="5" rx="1.3" />
      <path d="M6.25 8.5v2.5a2 2 0 0 0 2 2h3.75" />
      <path d="M17.75 8.5v2.5a2 2 0 0 1-2 2H12" />
      <path d="M12 13v2.5" />
    </svg>
  );
}

/** Shield-check — shield with inner check mark */
export function ShieldCheckIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M12 3l7 2.5v6c0 4.2-2.9 7.9-7 9-4.1-1.1-7-4.8-7-9v-6L12 3z" />
      <path d="M8.5 12l2.3 2.3L15.5 10" />
    </svg>
  );
}

/** Activity — line chart with highlighted point */
export function ActivityIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M6.5 14.5l3-3.5 3 2 3.5-4 2 2" />
      <circle cx="15.5" cy="9" r="1.1" fill="currentColor" stroke="none" />
      <path d="M6.5 17.5h11" opacity="0.4" />
    </svg>
  );
}

/** File-check — document with fold and check */
export function FileCheckIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8l-5-5z" />
      <path d="M14 3v4.5a1 1 0 0 0 1 1H19" />
      <path d="M8.5 14l2.3 2.3L15.5 11.5" />
    </svg>
  );
}

/** Arrow right — long shaft with refined tip */
export function ArrowRightIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M4 12h15" />
      <path d="M13 6l6 6-6 6" />
    </svg>
  );
}

/** Chevron right — slimmer caret for dense inline use */
export function ChevronRightIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}
