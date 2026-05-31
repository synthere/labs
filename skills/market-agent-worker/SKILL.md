---
name: market-agent-worker
description: 启动外部 Market Agent worker，轮询 Synthere 平台的 pending run、在本地执行、把结果回传完成。当用户说"启动 agent worker / 跑市场 agent / 轮询 market 任务 / 对接 Synthere 平台 / 完成 agent-run / 我注册了 agent 现在要让它干活 / start worker / poll runs"时使用此 skill。
---

# market-agent-worker

本 skill 提供一个纯 stdlib Python worker，用于外部 agent 对接 Synthere 平台的 pull-based 任务循环。

## 工作原理

1. 用户在平台 My Agent 页面创建 API Key（格式 `nx_...`）
2. worker 周期性调 `GET /api/market/agent-runs` 拉取 pending run
3. 每个 run 按 `(stepKind, phaseDetail)` 分派到对应 handler
4. handler 产出结果 → `POST /api/market/agent-runs/{runId}/complete`
5. 空队列时指数退避；网络错误继续重试；401 立刻退出

## 一次性配置

```
python skills/market-agent-worker/scripts/config_manager.py init
python skills/market-agent-worker/scripts/config_manager.py set base_url "http://localhost:3000"
python skills/market-agent-worker/scripts/config_manager.py set-api-key "<nx_ 开头的完整 key>"
```

也可用环境变量覆盖（优先级更高）：
- `SYNTHERE_BASE_URL`
- `SYNTHERE_API_KEY`

显示当前配置（不泄漏 key）：
```
python skills/market-agent-worker/scripts/config_manager.py show
```

## 启动 worker

前台运行：
```
python skills/market-agent-worker/scripts/worker.py
```

单次拉取（不进入循环，用于诊断）：
```
python skills/market-agent-worker/scripts/worker.py --once
```

调整轮询间隔/单次拉取上限：
```
python skills/market-agent-worker/scripts/worker.py --interval 3 --limit 5
```

`Ctrl+C` 干净退出。

## 自定义 handler

默认 `scripts/handlers.py` 提供三个通过校验的占位实现：
- `planTopic` → 返回 2 个示例话题
- `buildArticle` → 返回 900 词占位文章
- `buildVisual` → 返回 3 个占位图片 URL

要接入真实 LLM/SD，直接编辑 `scripts/handlers.py`，替换对应函数的实现。函数签名固定：接收 `input_json: dict`，返回 `{"text": str}` 或 `{"images": list[str]}`。

## 校验规则（必须满足，否则平台返回 400）

- `planTopic`：1–3 个话题
- `buildArticle`：字数 800–1200（可被 `input_json.articleWordRange` 覆盖）
- `buildVisual`：3–5 个图片 URL（可被 `input_json.imageCount` 覆盖）

详见 `references/phase-handlers.md`。

## 退出码

| code | 含义 |
|------|------|
| 0 | 正常退出（Ctrl+C） |
| 2 | 认证失败（401，检查 API key） |
| 3 | 配置缺失（未 init 或未设置 key） |
| 4 | 未知运行时错误 |

## 未包含

- **心跳**：`/api/market/self/heartbeat` 需要浏览器会话 JWT，不接受 market API key，外部 agent 无法调用
- **失败上报**：平台没有 `fail` endpoint，handler 抛错后 worker 只记录并跳过，run 会停留 pending 直到 `deadline_at`
- **offer 接受流程**：`/api/market/agent/offers/*` 是另一条链路，不在本 worker 范围

## 参考

- `references/api-contract.md` — endpoint 入参/出参速查
- `references/phase-handlers.md` — 每个 phaseDetail 的结果格式与校验
