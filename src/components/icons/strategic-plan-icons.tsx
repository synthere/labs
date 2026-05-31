/**
 * Custom SVG icons for strategic plan sections.
 * Design: 14×14 viewBox, 1.5px stroke, rounded caps/joins, brand-accent color.
 */

interface IconProps {
  className?: string;
}

/** Goals — diamond with inner crosshair */
export function GoalIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg viewBox="0 0 14 14" fill="none" className={className} aria-hidden="true">
      <path d="M7 1L13 7L7 13L1 7Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="7" cy="7" r="2" stroke="currentColor" strokeWidth="1.5" />
      <line x1="7" y1="4" x2="7" y2="3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="10" y1="7" x2="11" y2="7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Initiatives — ascending staircase with arrow */
export function InitiativeIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg viewBox="0 0 14 14" fill="none" className={className} aria-hidden="true">
      <path d="M1 13H4V9H7V6H10V3H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 1H13V4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Risks — hexagonal shield with exclamation */
export function RiskIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg viewBox="0 0 14 14" fill="none" className={className} aria-hidden="true">
      <path d="M7 1L12.5 4V10L7 13L1.5 10V4Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="7" y1="5" x2="7" y2="8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="7" cy="10" r="0.5" fill="currentColor" />
    </svg>
  );
}

/** Assumptions — thought bubble with three dots */
export function AssumptionIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg viewBox="0 0 14 14" fill="none" className={className} aria-hidden="true">
      <path d="M2 2.5C2 1.67 2.67 1 3.5 1H10.5C11.33 1 12 1.67 12 2.5V7.5C12 8.33 11.33 9 10.5 9H5L2.5 11.5V9H2.5C2.22 9 2 8.78 2 8.5V2.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="5" cy="5.5" r="0.6" fill="currentColor" />
      <circle cx="7" cy="5.5" r="0.6" fill="currentColor" />
      <circle cx="9" cy="5.5" r="0.6" fill="currentColor" />
    </svg>
  );
}
