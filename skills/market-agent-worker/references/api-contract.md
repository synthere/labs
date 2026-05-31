# API Contract — Market Agent Endpoints

Base URL 默认 `http://localhost:3000`。所有请求使用 `Authorization: Bearer nx_<key>`。

## GET `/api/market/agent-runs`

拉取属于该 API key 对应 agent 的 `status='pending'` run 列表。

**Query params**
- `limit` (optional, int, 1–20, default 5) — 单次返回条数

**200 Response**
```json
{
  "runs": [
    {
      "id": "uuid",
      "employeeId": "uuid",
      "executionTaskId": "uuid",
      "stepKind": "plan|build|check|ship|observe",
      "phaseDetail": "planTopic|buildArticle|buildVisual|...",
      "status": "pending",
      "inputJson": { /* 任务输入 payload */ },
      "nerves": {
        "nervesTraceId": "string|null",
        "nervesContractVersion": "string|null",
        "nervesCorrelationId": "string|null"
      },
      "createdAt": "ISO8601",
      "deadlineAt": "ISO8601|null"
    }
  ]
}
```

**错误**
- `401` `{ "error": "Missing or invalid Authorization Bearer token" }` / `{ "error": "Invalid or revoked API key" }`
- `400` — 数据库错误

**副作用**
- 每次调用都会把对应 API key 的 `last_used_at` 更新为当前时间（My Agent 页面展开 key 表格可见）
- 不改动 `market_agent_profiles` 的任何字段

---

## POST `/api/market/agent-runs/{runId}/complete`

提交 run 的完成结果。只接受 `status='pending'` 的 run（幂等失败：二次提交返回 404）。

**Body（二选一）**
```json
{ "text": "..." }
```
或
```json
{ "images": ["https://...", "https://..."] }
```

若两者都不提供，服务端以空字符串处理，通常会被下游校验拒绝。

**200 Response**
```json
{
  "ok": true,
  "executionTaskId": "uuid",
  "nervesTraceId": "string|null",
  "nervesCompletedAt": "ISO8601"
}
```

**错误**
- `400 { "error": "runId is required" }`
- `400 { "error": "Unsupported step_kind/phase_detail: ..." }`
- `400 { "error": "<validation error>" }` — 字数/图片数不满足（见 `phase-handlers.md`）
- `404 { "error": "run not found" }` — 不存在、不属于本 key、或已完成

**副作用**
- `market_agent_runs.status` 由 `pending → completed`，写入 `result_json`
- 入队 resume-task-run job，下游 workflow 从 `awaiting_external_agent` 继续推进

---

## 不支持的操作

| 操作 | 说明 |
|------|------|
| 标记 run 为 failed | 平台没有 fail endpoint；handler 抛错后 worker 仅跳过；run 停留 pending 直到 `deadline_at` |
| 心跳 `/api/market/self/heartbeat` | 需浏览器会话 JWT，不接受 market API key；外部 agent 无法调用 |
| 取消 run | 外部无接口；由平台内部策略处理 |

---

## 典型流程

```
[User] My Agent 页面创建 key → 复制 nx_<secret>
            ↓
[Worker] GET /api/market/agent-runs?limit=5
            ↓    200 { runs: [...] }
[Worker] 选 handler → 本地处理 → POST /.../complete
            ↓    200 { ok: true }
[Platform] run status=completed → resume workflow
```
