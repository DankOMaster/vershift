# vershift

**Stop AI coding agents from writing outdated code.**

AI coding agents (Claude Code, Cursor, Antigravity, Copilot, Windsurf) constantly hallucinate deprecated APIs because training weights lag behind new releases—writing `@tailwind base` on Tailwind v4, `forwardRef` on React 19, synchronous `params` on Next.js 15+, `.dict()` on Pydantic v2, or `z.string().email()` on Zod v4.

**vershift** scans your project manifests (`package.json`, `pyproject.toml`, `requirements.txt`) and injects laser-focused, token-efficient **"Avoid vs. Use Instead"** breaking-change guardrails directly into `AGENTS.md`, `CLAUDE.md`, `.cursorrules`, or live over **MCP**.

---

## Quickstart (Free & MIT Open Source)

### 1. Scan your repo & update `AGENTS.md` or `CLAUDE.md`

```bash
npx vershift scan
npx vershift init                  # updates AGENTS.md idempotently
npx vershift init --target CLAUDE.md
```

### 2. Inspect a single library

```bash
npx vershift check tailwindcss
npx vershift check pydantic --ecosystem pypi
npx vershift list
```

### 3. Plug into Claude Code / Cursor / Antigravity via MCP

Add `@vershift/mcp` to your MCP client configuration:

```json
{
  "mcpServers": {
    "vershift": {
      "command": "npx",
      "args": ["-y", "@vershift/mcp"]
    }
  }
}
```

Tools exposed:
- `get_breaking_changes(package, ecosystem?, version?)`
- `scan_manifest(filename, content, format?)`
- `search_breaking_changes(query)`
- `list_tracked_packages()`

---

## Hosted Cloudflare Edge Directory & Optional x402 API

`apps/worker` runs a Cloudflare Worker with:
- **Public Web Directory & Instant Scanner (`/`, `/packages/:eco/:pkg`, `/llms.txt`)** — 100% free for humans, with clean HTML & raw Markdown.
- **Automated 6-Hour Cron Indexer** — Syncs latest published versions from npm and PyPI into Cloudflare D1.
- **Optional `x402` Monetization (`/api/v1/audit`, `/api/v1/live-diff/:eco/:pkg`, `/mcp`)** — Disabled by default (`X402_ENFORCE: "false"`). Flip it to `"true"` and set `X402_PAY_TO` in `apps/worker/wrangler.jsonc` whenever you want to meter API / remote MCP calls via HTTP `402 Payment Required`.

### Deploy to Cloudflare Workers

1. Create the D1 database and update `database_id` in `apps/worker/wrangler.jsonc`:
   ```bash
   npx wrangler d1 create vershift-db
   npx wrangler d1 migrations apply vershift-db --remote
   ```
2. Deploy:
   ```bash
   npm run build
   npm run deploy --workspace=@vershift/worker
   ```

---

## Add a Breaking-Change Rule in 5 Minutes

Caught an AI agent writing deprecated code for a library you use? Fork [DankOMaster/vershift](https://github.com/DankOMaster/vershift), add a 15-line JSON file under `registry/<ecosystem>/<package>.json`, and run:

```bash
npm run validate:registry
npm test
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the schema and guidelines.

## License

MIT
