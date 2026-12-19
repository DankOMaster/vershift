# Contributing to vershift

Thank you for helping stop AI coding agents from writing outdated code!

## Fastest Way to Contribute (5-Minute Rule PR)

Did Claude, Cursor, or Copilot just write deprecated code for a library you use? Add a breaking-change rule so every developer's agent stops making the same mistake.

1. Fork this repo and create a branch (`git checkout -b rule/my-package-v2`).
2. Add or edit a JSON file under `registry/<ecosystem>/<package-slug>.json` (for scoped npm packages like `@cloudflare/workers-types`, replace `/` with `__`, e.g. `registry/npm/@cloudflare__workers-types.json`).
3. Include:
   - Exact affected version range (e.g. `">=4.0.0"`)
   - High-signal, concise `"dont"` (what AI hallucinates) and `"do"` (correct current API) code snippets
   - Official migration guide or release notes URL
4. Validate your rule:
   ```bash
   npm install
   npm run validate:registry
   npm test
   ```
5. Open a Pull Request! CI validates every rule automatically.

## Rule Quality Bar

- **Token-efficient:** Rules get injected into `AGENTS.md` / `CLAUDE.md` and MCP tool outputs. Keep `summary` under 220 characters and code snippets under ~10 lines.
- **High hallucination impact:** Focus on changes where LLMs routinely generate broken or deprecated code (renamed imports, removed methods, changed defaults, new config formats).
- **Verified sources:** Every pack must link to official release notes or migration documentation.
