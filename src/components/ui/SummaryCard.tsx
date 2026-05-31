'use client';

import Link from 'next/link';
import Card from './Card';
import { useLanguage } from '@/lib/i18n/language-context';

export interface SummaryCardProps {
  label: string;
  value: string | number;
  description?: string;
  href?: string;
  emptyText?: string;
  isEmpty?: boolean;
}

function SummaryCard({
  label,
  value,
  description,
  href,
  emptyText,
  isEmpty = false,
}: SummaryCardProps) {
  const { t } = useLanguage();

  const content = (
    <>
      <p className="text-sm font-medium text-nb-text-muted">{label}</p>
      {isEmpty ? (
        <p className="mt-1 text-sm text-nb-text-muted/60">
          {emptyText || t('common.noData', '暂无数据')}
        </p>
      ) : (
        <p className="mt-1 text-2xl font-semibold text-nb-text">{value}</p>
      )}
      {description && (
        <p className="mt-1 text-xs text-nb-text-muted">{description}</p>
      )}
    </>
  );

  if (href) {
    return (
      <Link href={href} className="block">
        <Card hover padding="md">
          {content}
        </Card>
      </Link>
    );
  }

  return <Card padding="md">{content}</Card>;
}

export default SummaryCard;
