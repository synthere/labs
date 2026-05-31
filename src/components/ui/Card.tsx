'use client';

import { forwardRef, type HTMLAttributes } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  hover?: boolean;
  tone?: 'default' | 'muted' | 'accent';
}

const paddingClasses = {
  none: '',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-7',
};

const toneClasses = {
  default: 'bg-[#060608] shadow-none',
  muted: 'bg-[#0a0b0f] shadow-none',
  accent:
    'border-nb-accent/30 bg-nb-sidebar-item-active shadow-[var(--shadow-elevated)] before:pointer-events-none before:absolute before:inset-x-6 before:top-0 before:h-px before:bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.08),transparent)] before:content-[""]',
};

const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { padding = 'md', hover = false, tone = 'default', className = '', children, ...props },
  ref
) {
  return (
    <div
      ref={ref}
      className={[
        'relative overflow-hidden rounded-[var(--radius-xl)] border border-solid border-white/[0.06] backdrop-blur-sm',
        toneClasses[tone],
        paddingClasses[padding],
        hover ? 'fx-card-hover hover:border-white/[0.09]' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {children}
    </div>
  );
});

export default Card;

