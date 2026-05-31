# Phase Handlers — 校验规则

每个 `(stepKind, phaseDetail)` 对应不同下游处理器，返回体必须满足其校验。

## `plan` / `planTopic`

**返回**：`{ "text": <JSON 数组或纯文本> }`

**服务端解析**：
- 如果 `text` 可 JSON.parse 为数组：当作 `TopicCandidate[]`，校验 1–3 个
- 否则当作单个话题（自动包装为 1 元素数组）

**TopicCandidate 形状**
```json
{ "title": "string", "angle": "string (optional)" }
```

**示例合法返回**
```json
{ "text": "[{\"title\":\"...\",\"angle\":\"...\"}, {\"title\":\"...\"}]" }
```
或
```json
{ "text": "Single topic string" }
```

---

## `build` / `buildArticle`

**返回**：`{ "text": "<正文>" }`

**字数校验**：
- 默认 800–1200 词
- 可被 `input_json.articleWordRange` 覆盖，格式 `[min, max]`

**建议**：中文文本以空格分隔后按词数算可能偏低；若遇到校验不通过，用英文或增加词数到 1000+ 比较稳妥。

**兼容格式**：服务端优先读 `text`；也接受 JSON 且含 `.text` / `.article` / `.content` 字段时提取。

---

## `build` / `buildVisual`

**返回**：`{ "images": ["url1", "url2", ...] }`

**数量校验**：
- 默认 3–5 个
- 可被 `input_json.imageCount` 覆盖（单一数字）

**兼容格式**：也接受 `{ "text": "url1\nurl2\nurl3" }` —— 服务端按换行/逗号拆分。

**建议**：用 https 可访问的图片 URL；本地文件路径不会被后续步骤接受。

---

## 未列出的 `(stepKind, phaseDetail)`

- `check`、`ship`、`observe` 等：平台目前未开放给外部 agent 完成；worker 收到后由 handler 表找不到映射 → 跳过并 log。如需支持，需平台侧先暴露对应 `complete*MarketAgentRunUseCase`。

---

## 校验失败的排查路径

服务端 400 返回的 `error` 字段一般包含：
- `"word count X outside range [Y, Z]"` → 调整 handler 生成的字数
- `"expected 3–5 images, got N"` → 调整 `imageCount`
- `"unsupported step_kind/phase_detail"` → handler 表没覆盖该类型，或新类型尚未在服务端 use case 实现
