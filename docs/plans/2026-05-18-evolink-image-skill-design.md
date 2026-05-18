# Evolink Image Skill — 设计文档

日期: 2026-05-18

## 目标
让 Claude 在用户请求生成图片时，调用 Evolink GPT-Image-2 API，
轮询任务完成，下载图片到本地，并以 Markdown 展示。

## 架构
```
evolink-image-skill/
├── SKILL.md              # 指导 Claude 何时/如何调用 CLI
├── README.md             # 人类阅读的安装/使用说明
├── package.json          # Node 18+，零依赖
├── bin/evolink-image     # CLI 入口 (shebang + chmod +x)
└── src/
    ├── cli.mjs           # 参数解析 + 主流程
    ├── api.mjs           # createTask / getTask / download
    └── poll.mjs          # 轮询 (3s 间隔，可配超时)
```

## API 端点
- `POST https://api.evolink.ai/v1/images/generations` — 创建任务
- `GET  https://api.evolink.ai/v1/tasks/{task_id}` — 查询状态

认证: `Authorization: Bearer ${EVOLINK_API_KEY}`

## CLI
```
evolink-image \
  --prompt|-p <text|->        # 必填，"-" 从 stdin 读
  --size|-s <ratio|WxH>       # 默认 auto
  --resolution|-r <1K|2K|4K>  # 默认 2K
  --quality|-q <low|med|high> # 默认 medium
  -n <1-10>                   # 默认 1
  --ref <url>                 # 可重复，≤16，仅 URL（不接受本地文件）
  --out|-o <dir>              # 默认 "."
  --timeout <seconds>         # 默认 300
  --quiet                     # 抑制 stderr 进度
```

## 输出
- **stdout**: JSON。成功 `{ok: true, task_id, images: [{url, path, bytes}], elapsed_ms}`；
  失败 `{ok: false, error: {stage, code, message, task_id?}}`。
- **stderr**: 文本进度日志（轮询百分比、下载提示）。
- **退出码**: 0 成功 / 1 API 失败 / 2 参数错误 / 124 超时。

## 关键决策
1. **零依赖**：Node 18+ 自带 fetch、stream/promises；不引 npm 包，便于安装。
2. **本地参考图不支持**：API 只接受公网 URL；CLI 收到本地路径直接报错指引。
3. **stdout 永远是 JSON**：方便 Claude 解析；进度走 stderr。
4. **同步轮询**：不用 callback_url，CLI 阻塞到完成或超时。固定 3s 间隔。
5. **超时时尝试 cancel**：如果 `task_info.can_cancel`，发取消请求再退出，避免浪费配额。
6. **文件命名**：`evolink-<task_short>-<idx>.png`，冲突时追加 `-N`。
7. **下载并发**：n>1 时并行下载所有 URL。

## 不做（YAGNI）
- 不重试创建任务（4xx 用户问题，5xx 用户自己重跑）
- 不做进度条 UI
- 不缓存（URL 24h 过期）
- 不支持 callback_url
- 不支持本地文件作为参考图

## SKILL.md 要点
- **何时使用**：用户明确要求生成图片
- **何时不要使用**：图标用 SVG、局部编辑这个 API 不支持
- **前置条件**：检查 `EVOLINK_API_KEY` 与 `evolink-image` 可用
- **结果展示**：用 Markdown `![](path)` 渲染给用户
- **参数指南**：按场景（PPT/海报/草图）推荐 resolution/quality
- **错误转译**：content policy → 改提示词；429 → 等待；超时 → 降参数
