'use client';

import { type HTMLAttributes } from 'react';

export type SkeletonProps = HTMLAttributes<HTMLDivElement>;

export default function Skeleton({ className = '', ...props }: SkeletonProps) {
  return (
    <div
      className={[
        'animate-pulse rounded-[var(--radius-md)] bg-nb-border-subtle',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      aria-hidden="true"
      {...props}
    />
  );
}
