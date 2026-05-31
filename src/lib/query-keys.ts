function NormalizeIds(aIds: readonly string[]): string {
  return [...aIds].sort().join(',');
}

export const queryKeys = {
  appSession: ['app-session'] as const,
  founderOrganizations: (strUserId: string) => ['founder-organizations', strUserId] as const,
  dashboardOverview: (strOrgId: string) => ['dashboard-overview', strOrgId] as const,
  workflowDashboard: (strOrgId: string) => ['workflow-dashboard', strOrgId] as const,
  financeDashboard: (strOrgId: string) => ['finance-dashboard', strOrgId] as const,
  directivesDashboard: (strOrgId: string) => ['directives-dashboard', strOrgId] as const,
  organizationMetrics: (aOrgIds: readonly string[]) =>
    ['organization-metrics', NormalizeIds(aOrgIds)] as const,
  marketOrganizations: ['market-organizations'] as const,
};
