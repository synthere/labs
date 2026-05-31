// ============================================================
// Role Types
// Requirements: 1.1, 1.2
// ============================================================

/** Aligns with role-define: core service vs value-stream execution slots vs platform. */
export type RoleKind = 'core_service' | 'value_stream_step' | 'platform' | 'custom';

export interface Role {
  id: string;
  name: string;
  responsibilityDescription: string;
  capabilityRequirements: string[];
  isPreset: boolean;
  /** Stable key for routing (e.g. planner, writer); optional for legacy rows */
  slug?: string | null;
  /** Semantic category (see role-define.md — core vs pipeline execution). */
  roleKind: RoleKind;
  createdAt: Date;
}

export interface CreateRoleInput {
  name: string;
  responsibilityDescription: string;
  capabilityRequirements: string[];
  isPreset: boolean;
  roleKind?: RoleKind;
}

export interface UpdateRoleInput {
  name?: string;
  responsibilityDescription?: string;
  capabilityRequirements?: string[];
  isPreset?: boolean;
}
