---
name: evolink-image
description: 使用 Evolink GPT-Image-2 API 生成图片。当用户说"画一张"、"生成图片"、"做个图"、"draw"、"generate image" 等需要 AI 出图的场景时使用。支持文生图和图生图（参考图必须是公网 HTTPS URL）。
---

# Evolink Image Generation

通过 `evolink-image` CLI 调用 Evolink 的 GPT-Image-2 接口，异步生成图片并下载到本地。

## 何时使用

- 用户明确要求生成图片（"画一张..."、"做个图"、"generate an image of..."）
- 用户描述了视觉内容并希望"看到"或"做出来"
- 需要为文档、PPT、网页生成配图

## 何时不要使用

- 用户只想要简单图标 → 用 SVG 代码更合适
- 用户想编辑已有图片的**局部**区域 → 这个 API 是整图重生成，不是局部编辑
- 用户只是描述场景但没要求出图 → 先问"需要我生成图片吗？"

## 前置条件

1. **API key**：环境变量 `EVOLINK_API_KEY` 必须设置。未设置时告诉用户：
   > 需要先设置环境变量 `EVOLINK_API_KEY`，可从 https://evolink.ai 获取。

2. **CLI 已安装**：`which evolink-image` 应返回路径。否则参考 README.md 安装。

## 调用方式

**基础文生图**：
```bash
evolink-image --prompt "海面上绚丽多彩的美丽日落" --out ./generated
```

**长提示词从 stdin 读**（避免转义问题）：
```bash
echo "一个非常复杂的提示词……" | evolink-image -p - --size 16:9 -r 2K
```

**图生图 / 风格迁移**（参考图必须公网 HTTPS URL）：
```bash
evolink-image -p "改成赛博朋克风格" --ref https://example.com/photo.jpg --quality high
```

**生成多个方案**：
```bash
evolink-image -p "logo for a coffee shop" -n 4 --out ./logos
```

## 参数选择指南

- **`--size`**：默认 `auto` 即可。横图 `16:9`、竖图 `9:16`、方图 `1:1`。也支持像素 `1024x1024`（宽高 16 的倍数）。
- **`--resolution`**：`1K` / `2K`（默认）/ `4K`。PPT 配图 `2K` 够用；打印/海报用 `4K`。
- **`--quality`**：`low` / `medium`（默认）/ `high`。正式场合用 `high`；试稿用 `low` 省钱。
- **`-n`**：默认 1，可 1-10。用户要"几个方案"时设 2-4。
- **`--ref`**：可重复，最多 16 张。**只接受 https URL**，不接受本地路径。
- **`--out`**：默认当前目录。建议为每个任务建子目录（如 `./generated/`）。
- **`--timeout`**：默认 300 秒。一般够用；4K + high 时考虑加大到 600。

## 输出处理

CLI 的 stdout 永远是 JSON。成功时形如：
```json
{
  "ok": true,
  "task_id": "task-unified-...",
  "model": "gpt-image-2",
  "images": [
    { "url": "https://...", "path": "/abs/path/evolink-xxx-1.png", "bytes": 2458321 }
  ],
  "elapsed_ms": 87432
}
```

**重要**：拿到 `images[].path` 后，**用 Markdown 图片语法展示给用户**：
```markdown
![生成的图片](./generated/evolink-xxx-1.png)
```
不要只把路径文字念出来——用户看不到图。

## 错误转译

失败时 stdout 是 `{ok: false, error: {stage, code, message}}`，按以下方式处理：

| `error.code` | 处理 |
|---|---|
| `bad_args` / `missing_api_key` | 直接转述给用户，提示修正 |
| `content_policy` / `task_failed` | 提示词触发审核，让用户调整描述（避开敏感主题、暴力、人物特征等） |
| `http_429` | 已达频率限制。建议等一分钟再试，或减少 `-n` |
| `http_402` | 账户配额不足，需充值 |
| `timeout` | 服务繁忙。建议降低 `--quality` 或 `--resolution` 后重试 |
| `http_401` | API key 失效或错误，让用户检查 `EVOLINK_API_KEY` |

## 成本提醒

每次调用按预留 credits 计费（默认 ~2.5）。批量生成（`-n` 大、`4K`、`high`）成本明显更高。如不确定，先用 `--quality low -n 1` 试稿。

## 退出码

- `0` 成功
- `1` API 调用失败（创建/轮询/下载阶段）
- `2` 参数错误或缺 API key
- `124` 超时
