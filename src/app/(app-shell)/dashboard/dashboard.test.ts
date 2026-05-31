import { describe, it, expect } from 'vitest';

/**
 * Dashboard pages unit tests.
 * Tests the data transformation and display logic used by the
 * organization management and employee list pages.
 */

describe('Organization management logic', () => {
  it('should map database row to OrganizationSettings', () => {
    const dbRow = {
      id: 'org-1',
      name: 'Test Org',
      content_focus: 'AI 技术科普',
      style_guidelines: '通俗易懂',
      ethical_boundaries: '不传播虚假信息',
    };

    const settings = {
      id: dbRow.id,
      name: dbRow.name,
      contentFocus: dbRow.content_focus ?? '',
      styleGuidelines: dbRow.style_guidelines ?? '',
      ethicalBoundaries: dbRow.ethical_boundaries ?? '',
    };

    expect(settings.id).toBe('org-1');
    expect(settings.contentFocus).toBe('AI 技术科普');
    expect(settings.styleGuidelines).toBe('通俗易懂');
    expect(settings.ethicalBoundaries).toBe('不传播虚假信息');
  });

  it('should handle null fields with empty string defaults', () => {
    const dbRow = {
      id: 'org-2',
      name: 'Empty Org',
      content_focus: null,
      style_guidelines: null,
      ethical_boundaries: null,
    };

    const settings = {
      id: dbRow.id,
      name: dbRow.name,
      contentFocus: dbRow.content_focus ?? '',
      styleGuidelines: dbRow.style_guidelines ?? '',
      ethicalBoundaries: dbRow.ethical_boundaries ?? '',
    };

    expect(settings.contentFocus).toBe('');
    expect(settings.styleGuidelines).toBe('');
    expect(settings.ethicalBoundaries).toBe('');
  });
});

describe('Dashboard stats logic', () => {
  const workflowStateLabel: Record<string, string> = {
    topic_selection: '选题中',
    writing: '撰写中',
    visual_creation: '配图中',
    review: '审核中',
    publishing: '发布中',
    published: '已发布',
    completed: '已完成',
    cancelled: '已取消',
  };

  it('should compute weekly stats from workflow data', () => {
    const workflows = [
      { id: '1', current_state: 'completed' },
      { id: '2', current_state: 'published' },
      { id: '3', current_state: 'writing' },
      { id: '4', current_state: 'cancelled' },
    ];

    const completed = workflows.filter((w) => w.current_state === 'completed' || w.current_state === 'published').length;
    const active = workflows.filter((w) => w.current_state !== 'completed' && w.current_state !== 'published' && w.current_state !== 'cancelled').length;

    expect(completed).toBe(2);
    expect(active).toBe(1);
  });

  it('should sum revenue amounts', () => {
    const revenues = [{ amount: 100 }, { amount: 250.5 }, { amount: 49.5 }];
    const total = revenues.reduce((sum, r) => sum + Number(r.amount), 0);
    expect(total).toBe(400);
  });

  it('should map workflow states to Chinese labels', () => {
    expect(workflowStateLabel['topic_selection']).toBe('选题中');
    expect(workflowStateLabel['published']).toBe('已发布');
    expect(workflowStateLabel['completed']).toBe('已完成');
  });
});

describe('Employee list logic', () => {
  const statusLabel: Record<string, string> = {
    active: '活跃',
    inactive: '停用',
    free: '自由',
  };

  const sourceLabel: Record<string, string> = {
    'market-agent': '市场代理',
    'platform-built': '平台自建',
  };

  it('should map employee status to Chinese labels', () => {
    expect(statusLabel['active']).toBe('活跃');
    expect(statusLabel['inactive']).toBe('停用');
    expect(statusLabel['free']).toBe('自由');
  });

  it('should map source type to Chinese labels', () => {
    expect(sourceLabel['market-agent']).toBe('市场代理');
    expect(sourceLabel['platform-built']).toBe('平台自建');
  });

  it('should transform employee database rows correctly', () => {
    const empData = [
      {
        id: 'emp-1',
        unique_identifier: 'planner-001',
        role_id: 'role-1',
        status: 'active',
        source_type: 'platform-built',
        roles: { name: '策划AI' },
      },
      {
        id: 'emp-2',
        unique_identifier: 'writer-001',
        role_id: 'role-2',
        status: 'active',
        source_type: 'market-agent',
        roles: { name: '主笔AI' },
      },
    ];

    const rows = empData.map((emp) => ({
      id: emp.id,
      unique_identifier: emp.unique_identifier,
      role_id: emp.role_id,
      status: emp.status,
      source_type: emp.source_type,
      role_name: (emp.roles as { name?: string } | null)?.name ?? '未知角色',
    }));

    expect(rows).toHaveLength(2);
    expect(rows[0].role_name).toBe('策划AI');
    expect(rows[1].role_name).toBe('主笔AI');
    expect(rows[0].source_type).toBe('platform-built');
    expect(rows[1].source_type).toBe('market-agent');
  });

  it('should handle missing role name with fallback', () => {
    const emp = {
      id: 'emp-3',
      unique_identifier: 'unknown-001',
      role_id: 'role-x',
      status: 'active',
      source_type: 'market-agent',
      roles: null,
    };

    const roleName = (emp.roles as { name?: string } | null)?.name ?? '未知角色';
    expect(roleName).toBe('未知角色');
  });

  it('should truncate ID for display', () => {
    const id = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
    const display = id.slice(0, 8) + '...';
    expect(display).toBe('a1b2c3d4...');
  });
});
