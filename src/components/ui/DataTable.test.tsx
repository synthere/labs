/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('@/lib/i18n/language-context', () => ({
  useLanguage: () => ({
    language: 'en',
    t: (key: string, fallback?: string) => fallback ?? key,
    setLanguage: vi.fn(),
    tArray: vi.fn(),
    msg: {},
  }),
}));

import DataTable, { type DataTableColumn } from './DataTable';

type TestRow = { id: string; name: string; age: number };

const columns: DataTableColumn<TestRow>[] = [
  { key: 'name', header: 'Name', render: (r) => r.name },
  { key: 'age', header: 'Age', render: (r) => r.age },
];

const sampleData: TestRow[] = [
  { id: '1', name: 'Alice', age: 30 },
  { id: '2', name: 'Bob', age: 25 },
];

describe('DataTable', () => {
  it('renders EmptyState when data is empty', () => {
    render(
      <DataTable columns={columns} data={[]} rowKey={(r) => r.id} />,
    );
    expect(screen.getByText('暂无数据')).toBeTruthy();
  });

  it('renders custom empty title and description', () => {
    render(
      <DataTable
        columns={columns}
        data={[]}
        rowKey={(r) => r.id}
        emptyTitle="No employees"
        emptyDescription="Add one to get started"
      />,
    );
    expect(screen.getByText('No employees')).toBeTruthy();
    expect(screen.getByText('Add one to get started')).toBeTruthy();
  });

  it('renders column headers and row data', () => {
    render(
      <DataTable columns={columns} data={sampleData} rowKey={(r) => r.id} />,
    );
    expect(screen.getByText('Name')).toBeTruthy();
    expect(screen.getByText('Age')).toBeTruthy();
    expect(screen.getByText('Alice')).toBeTruthy();
    expect(screen.getByText('Bob')).toBeTruthy();
    expect(screen.getByText('30')).toBeTruthy();
    expect(screen.getByText('25')).toBeTruthy();
  });

  it('renders rows with role="row" and tabIndex={0}', () => {
    render(
      <DataTable columns={columns} data={sampleData} rowKey={(r) => r.id} />,
    );
    const rows = screen.getAllByRole('row');
    // first row is the header row, data rows follow
    const dataRows = rows.filter((r) => r.getAttribute('tabindex') === '0');
    expect(dataRows).toHaveLength(2);
    dataRows.forEach((row) => {
      expect(row.getAttribute('role')).toBe('row');
      expect(row.getAttribute('tabindex')).toBe('0');
    });
  });

  it('calls onRowClick on mouse click', () => {
    const onClick = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={sampleData}
        rowKey={(r) => r.id}
        onRowClick={onClick}
      />,
    );
    fireEvent.click(screen.getByText('Alice'));
    expect(onClick).toHaveBeenCalledWith(sampleData[0]);
  });

  it('calls onRowClick on Enter key', () => {
    const onClick = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={sampleData}
        rowKey={(r) => r.id}
        onRowClick={onClick}
      />,
    );
    const rows = screen.getAllByRole('row').filter((r) => r.getAttribute('tabindex') === '0');
    fireEvent.keyDown(rows[1], { key: 'Enter' });
    expect(onClick).toHaveBeenCalledWith(sampleData[1]);
  });

  it('calls onRowClick on Space key', () => {
    const onClick = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={sampleData}
        rowKey={(r) => r.id}
        onRowClick={onClick}
      />,
    );
    const rows = screen.getAllByRole('row').filter((r) => r.getAttribute('tabindex') === '0');
    fireEvent.keyDown(rows[0], { key: ' ' });
    expect(onClick).toHaveBeenCalledWith(sampleData[0]);
  });

  it('highlights selected row with deep black background and accent ring', () => {
    render(
      <DataTable
        columns={columns}
        data={sampleData}
        rowKey={(r) => r.id}
        selectedRowKey="2"
      />,
    );
    const rows = screen.getAllByRole('row').filter((r) => r.getAttribute('tabindex') === '0');
    expect(rows[1].className).toContain('bg-nb-sidebar-item-active');
    expect(rows[1].className).toContain('ring-nb-accent/35');
    expect(rows[0].className).not.toContain('ring-nb-accent/35');
  });
});
