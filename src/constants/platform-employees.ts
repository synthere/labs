/**
 * @file platform-employees.ts
 * @brief Fixed UUIDs for platform-level actors (must match DB migration 20260321120000).
 */

/** `roles.id` — 平台编排预设角色 */
export const PLATFORM_SYSTEM_ROLE_ID = '00000000-0000-4000-8000-000000000001';

/** `roles.id` — 组织内平台自建（规划用）占位角色；具体职责来自创建时的角色自定义要求 */
export const PLANNING_SELF_BUILT_ROLE_ID = '00000000-0000-4000-8000-000000000003';

/** `ai_employees.id` — 系统级任务发起者（任务消息 initiatorId） */
export const PLATFORM_SYSTEM_EMPLOYEE_ID = '00000000-0000-4000-8000-000000000002';

/** 内容发布价值流（与 role-define 价值流概念对齐，便于扩展多流） */
export const VALUE_STREAM_CONTENT_PUBLISH = 'content_publish';
