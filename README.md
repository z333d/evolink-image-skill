# evolink-image

A small Node CLI that calls [Evolink](https://evolink.ai) GPT-Image-2 to generate
images, polls the async task, and downloads results to disk. Designed to be
driven by an AI agent via the included [SKILL.md](./SKILL.md).

- Node 18+, zero dependencies
- Sync polling (no webhooks needed)
- stdout = JSON, stderr = progress
- Local reference images are **not** supported (API only accepts public URLs)

## Install

Clone, then either install globally or symlink:

```bash
git clone <repo> evolink-image-skill
cd evolink-image-skill
npm link     # adds `evolink-image` to your PATH

# or run directly:
./bin/evolink-image --prompt "a cat"
```

## Configure

```bash
export EVOLINK_API_KEY=sk-...    # required
export EVOLINK_BASE_URL=...      # optional, defaults to https://api.evolink.ai
```

## Use

```bash
evolink-image --prompt "海面上绚丽多彩的美丽日落" \
  --size 16:9 --resolution 2K --quality high \
  --out ./generated
```

Flags:

| Flag | Short | Default | Notes |
|---|---|---|---|
| `--prompt` | `-p` | — | Required. Pass `-` to read from stdin. |
| `--size` | `-s` | `auto` | `1:1`, `16:9`, etc., or `WxH` (multiples of 16). |
| `--resolution` | `-r` | `2K` | `1K` / `2K` / `4K`. |
| `--quality` | `-q` | `medium` | `low` / `medium` / `high`. |
| `--n` | `-n` | `1` | 1-10. |
| `--ref` | — | — | Reference image URL (https only). Repeat up to 16 times. |
| `--out` | `-o` | `.` | Output directory (created if missing). |
| `--timeout` | — | `300` | Total seconds before giving up + cancelling. |
| `--quiet` | — | off | Suppress stderr progress logs. |

## Output

- **stdout**: JSON (success or failure shape — see SKILL.md).
- **stderr**: `[evolink] ...` progress lines.
- **exit codes**: `0` ok, `1` API failure, `2` bad args / missing key, `124` timeout.

## Test

```bash
npm test
```

Pure-logic units (arg parsing, filename collisions, poll state machine) are
TDD-tested. HTTP integration is exercised via manual smoke runs.

## Skill usage (for AI agents)

See [SKILL.md](./SKILL.md). Drop the whole directory into your agent's skills
folder; the agent's loader picks up `SKILL.md` and invokes the CLI on demand.
