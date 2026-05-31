'use client';

import { useCallback, type KeyboardEvent } from 'react';
import { Inbox } from 'lucide-react';
import { Table, THead, TBody, TH, TD } from './Table';
import EmptyState from './EmptyState';
import { useLanguage } from '@/lib/i18n/language-context';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  className?: string;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  selectedRowKey?: string | null;
  onRowClick?: (row: T) => void;
  emptyTitle?: string;
  emptyDescription?: string;
}

export default function DataTable<T>({
  columns,
  data,
  rowKey,
  selectedRowKey,
  onRowClick,
  emptyTitle,
  emptyDescription,
}: DataTableProps<T>) {
  const { t } = useLanguage();

  const handleRowKeyDown = useCallback(
    (row: T, e: KeyboardEvent<HTMLTableRowElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onRowClick?.(row);
      }
    },
    [onRowClick],
  );

  if (data.length === 0) {
    return (
      <EmptyState
        icon={<Inbox className="h-6 w-6" aria-hidden />}
        title={emptyTitle ?? t('common.noData', '暂无数据')}
        description={emptyDescription}
      />
    );
  }

  return (
    <Table>
      <THead>
        <tr>
          {columns.map((col) => (
            <TH key={col.key} className={col.className}>
              {col.header}
            </TH>
          ))}
        </tr>
      </THead>
      <TBody>
        {data.map((row, index) => {
          const key = rowKey(row);
          const isSelected = selectedRowKey === key;
          const stripe = index % 2 === 1 ? 'bg-nb-sidebar-item-active' : '';
          return (
            <tr
              key={key}
              role="row"
              tabIndex={0}
              className={[
                'cursor-pointer transition-colors hover:bg-nb-row-hover',
                stripe,
                isSelected ? 'bg-nb-sidebar-item-active ring-1 ring-inset ring-nb-accent/35' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => onRowClick?.(row)}
              onKeyDown={(e) => handleRowKeyDown(row, e)}
            >
              {columns.map((col) => (
                <TD key={col.key} className={col.className}>
                  {col.render(row)}
                </TD>
              ))}
            </tr>
          );
        })}
      </TBody>
    </Table>
  );
}
