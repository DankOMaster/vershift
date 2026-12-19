import type { PackageRulePack } from "@vershift/core";
import type { LiveVersionRecord } from "./sync.js";

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function encodePkgSlug(pkg: string): string {
  return encodeURIComponent(pkg);
}

const BASE_STYLES = `
:root {
  color-scheme: dark;
  --bg: #090b10;
  --surface: #111520;
  --surface-2: #171c2b;
  --border: #252c40;
  --text: #eef2ff;
  --muted: #9aa5c4;
  --accent: #6366f1;
  --accent-2: #22d3ee;
  --danger: #f87171;
  --danger-bg: rgba(248, 113, 113, 0.12);
  --warn: #fbbf24;
  --warn-bg: rgba(251, 191, 36, 0.12);
  --ok: #34d399;
  --ok-bg: rgba(52, 211, 153, 0.12);
  --radius: 12px;
  --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  --sans: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: var(--sans);
  background: radial-gradient(circle at top right, rgba(99, 102, 241, 0.14), transparent 40%), var(--bg);
  color: var(--text);
  line-height: 1.55;
}
a { color: var(--accent-2); text-decoration: none; }
a:hover { text-decoration: underline; }
.wrap { max-width: 1080px; margin: 0 auto; padding: 24px 20px 64px; }
header.top {
  display: flex; align-items: center; justify-content: space-between;
  gap: 16px; padding-bottom: 20px; border-bottom: 1px solid var(--border);
  flex-wrap: wrap;
}
.brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 1.15rem; color: var(--text); }
.brand-badge {
  font-size: 0.72rem; font-family: var(--mono); padding: 2px 8px;
  border-radius: 999px; background: rgba(99, 102, 241, 0.2); border: 1px solid rgba(99, 102, 241, 0.45);
  color: #c7d2fe;
}
nav.links { display: flex; gap: 18px; font-size: 0.92rem; flex-wrap: wrap; }
.hero { padding: 40px 0 28px; }
.hero h1 { font-size: clamp(1.9rem, 4vw, 3rem); line-height: 1.15; margin: 0 0 14px; letter-spacing: -0.02em; }
.hero p { color: var(--muted); font-size: 1.08rem; max-width: 720px; margin: 0 0 22px; }
.cmd-bar {
  display: inline-flex; align-items: center; gap: 12px;
  background: var(--surface); border: 1px solid var(--border);
  padding: 10px 14px; border-radius: var(--radius); font-family: var(--mono); font-size: 0.92rem;
}
button, .btn {
  cursor: pointer; font: inherit; border-radius: 8px; border: 1px solid var(--border);
  background: var(--surface-2); color: var(--text); padding: 8px 14px; font-weight: 600;
  transition: border-color 0.15s ease, background 0.15s ease;
}
button:hover, .btn:hover { border-color: var(--accent); text-decoration: none; }
.btn-primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.btn-primary:hover { background: #4f46e5; }
.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin: 24px 0 36px; }
.stat { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 14px 16px; }
.stat .num { font-size: 1.55rem; font-weight: 700; font-family: var(--mono); }
.stat .lbl { color: var(--muted); font-size: 0.85rem; }
.panel {
  background: var(--surface); border: 1px solid var(--border);
  border-radius: var(--radius); padding: 20px; margin-bottom: 32px;
}
.panel h2 { margin: 0 0 8px; font-size: 1.25rem; }
.panel p.sub { margin: 0 0 14px; color: var(--muted); font-size: 0.94rem; }
.form-row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 12px; }
select, input[type="search"], textarea {
  background: var(--bg); color: var(--text); border: 1px solid var(--border);
  border-radius: 8px; padding: 10px 12px; font-family: var(--mono); font-size: 0.88rem;
}
textarea { width: 100%; min-height: 150px; resize: vertical; }
input[type="search"] { width: 100%; max-width: 380px; font-family: var(--sans); }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 14px; }
.card {
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
  padding: 16px; display: flex; flex-direction: column; gap: 10px;
}
.card:hover { border-color: var(--accent); }
.card-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.card-title { font-weight: 700; font-size: 1.05rem; color: var(--text); }
.pill {
  font-family: var(--mono); font-size: 0.74rem; padding: 2px 8px; border-radius: 999px;
  border: 1px solid var(--border); color: var(--muted);
}
.sev-critical { color: var(--danger); background: var(--danger-bg); border-color: rgba(248, 113, 113, 0.35); }
.sev-high { color: var(--warn); background: var(--warn-bg); border-color: rgba(251, 191, 36, 0.35); }
.sev-medium { color: var(--accent-2); background: rgba(34, 211, 238, 0.1); border-color: rgba(34, 211, 238, 0.35); }
.diff-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; margin-top: 10px; }
.code-box { border-radius: 8px; border: 1px solid var(--border); overflow: hidden; background: var(--bg); }
.code-label { font-size: 0.76rem; font-family: var(--mono); font-weight: 700; padding: 6px 10px; border-bottom: 1px solid var(--border); }
.code-label.dont { background: var(--danger-bg); color: var(--danger); }
.code-label.do { background: var(--ok-bg); color: var(--ok); }
pre { margin: 0; padding: 12px; overflow-x: auto; font-family: var(--mono); font-size: 0.84rem; }
.scan-out { margin-top: 16px; }
footer { margin-top: 48px; padding-top: 20px; border-top: 1px solid var(--border); color: var(--muted); font-size: 0.88rem; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
`;

export function renderHomePage(
  packs: readonly PackageRulePack[],
  liveVersions: Map<string, LiveVersionRecord>,
  env: Env,
): string {
  const totalRules = packs.reduce((sum, p) => sum + p.rules.length, 0);
  const criticalRules = packs.reduce(
    (sum, p) => sum + p.rules.filter((r) => r.severity === "critical").length,
    0,
  );

  const cardsHtml = packs
    .map((pack) => {
      const live = liveVersions.get(`${pack.ecosystem}:${pack.package.toLowerCase()}`);
      const hasCritical = pack.rules.some((r) => r.severity === "critical");
      const href = `/packages/${encodeURIComponent(pack.ecosystem)}/${encodePkgSlug(pack.package)}`;
      const searchText = esc(
        `${pack.package} ${pack.displayName} ${pack.ecosystem} ${pack.tags.join(" ")} ${pack.rules.map((r) => r.title).join(" ")}`.toLowerCase(),
      );

      return `<article class="card" data-search="${searchText}">
        <div class="card-head">
          <a class="card-title" href="${href}">${esc(pack.displayName)}</a>
          <span class="pill">${esc(pack.ecosystem)}</span>
        </div>
        <div style="font-family:var(--mono);font-size:0.84rem;color:var(--muted)">
          ${esc(pack.package)} &middot; ${esc(pack.fromVersion)} &rarr; ${esc(pack.toVersion)}
          ${live ? `&middot; <span style="color:var(--ok)">latest ${esc(live.latest_version)}</span>` : ""}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <span class="pill ${hasCritical ? "sev-critical" : "sev-high"}">${pack.rules.length} breaking rule${pack.rules.length === 1 ? "" : "s"}</span>
          ${pack.tags
            .slice(0, 3)
            .map((t) => `<span class="pill">${esc(t)}</span>`)
            .join("")}
        </div>
        <p style="margin:0;color:var(--muted);font-size:0.88rem">${esc(pack.rules[0]?.title ?? "")}</p>
      </article>`;
    })
    .join("\n");

  const samplePkgJson = JSON.stringify(
    {
      dependencies: {
        next: "^15.2.0",
        react: "^19.0.0",
        tailwindcss: "^4.0.0",
        zod: "^4.0.0",
        hono: "^4.7.0",
      },
    },
    null,
    2,
  );

  const x402Enabled = String(env.X402_ENFORCE) === "true";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>vershift — Live Breaking-Change Radar for AI Coding Agents</title>
  <meta name="description" content="Stop AI coding agents from writing deprecated APIs. Open-source CLI, MCP server, and x402 edge API for live package breaking changes." />
  <style>${BASE_STYLES}</style>
</head>
<body>
  <div class="wrap">
    <header class="top">
      <a class="brand" href="/">
        <span>vershift</span>
        <span class="brand-badge">MIT Open Source</span>
      </a>
      <nav class="links" aria-label="Primary">
        <a href="#scanner">Live Scanner</a>
        <a href="#registry">Registry</a>
        <a href="#agents">API &amp; MCP</a>
        <a href="/llms.txt">llms.txt</a>
        <a href="https://github.com/DankOMaster/vershift" rel="noopener noreferrer" target="_blank">GitHub &nearr;</a>
      </nav>
    </header>

    <main>
      <section class="hero">
        <h1>Stop AI coding agents from writing outdated code.</h1>
        <p>
          LLMs constantly hallucinate deprecated APIs from older library versions.
          <strong>vershift</strong> scans your project and injects exact, token-efficient
          <em>avoid vs. use instead</em> breaking-change guardrails into <code>AGENTS.md</code>,
          <code>CLAUDE.md</code>, or via MCP.
        </p>
        <div class="cmd-bar">
          <code id="install-cmd">npx vershift init</code>
          <button type="button" id="copy-cmd">Copy</button>
        </div>
      </section>

      <section class="stats" aria-label="Registry metrics">
        <div class="stat"><div class="num">${packs.length}</div><div class="lbl">Tracked Libraries</div></div>
        <div class="stat"><div class="num">${totalRules}</div><div class="lbl">Breaking-Change Rules</div></div>
        <div class="stat"><div class="num">${criticalRules}</div><div class="lbl">Critical Hallucination Traps</div></div>
        <div class="stat"><div class="num">${x402Enabled ? `$${esc(env.X402_PRICE_AUDIT_USD)}` : "Free"}</div><div class="lbl">${x402Enabled ? "x402 Live Agent Audit (USDC)" : "Public API &amp; CLI (MIT)"}</div></div>
      </section>

      <section id="scanner" class="panel">
        <h2>Instant Manifest Scanner (Free for Humans)</h2>
        <p class="sub">Paste a <code>package.json</code>, <code>pyproject.toml</code>, or <code>requirements.txt</code> to generate ready-to-paste <code>AGENTS.md</code> guardrails.</p>
        <form id="scan-form">
          <div class="form-row">
            <label for="manifest-type">Manifest:</label>
            <select id="manifest-type" name="filename">
              <option value="package.json">package.json (npm)</option>
              <option value="pyproject.toml">pyproject.toml (PyPI)</option>
              <option value="requirements.txt">requirements.txt (PyPI)</option>
            </select>
            <button type="submit" class="btn-primary">Scan for Breaking Changes</button>
          </div>
          <label for="manifest-content" class="sr-only">Manifest contents</label>
          <textarea id="manifest-content" name="content" spellcheck="false" required>${esc(samplePkgJson)}</textarea>
        </form>
        <div id="scan-output" class="scan-out" aria-live="polite"></div>
      </section>

      <section id="registry">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px">
          <h2 style="margin:0">Breaking-Change Registry</h2>
          <label for="filter-input" class="sr-only">Filter packages</label>
          <input id="filter-input" type="search" placeholder="Filter by package, tag, or API (e.g. forwardRef, zod, tailwind)..." />
        </div>
        <div class="grid" id="pack-grid">
          ${cardsHtml}
        </div>
      </section>

      <section id="agents" class="panel" style="margin-top:36px">
        <h2>For AI Agents &amp; Developers (API &amp; MCP)</h2>
        <p class="sub">
          The CLI (<code>npx vershift</code>) and local MCP server (<code>@vershift/mcp</code>) are 100% free &amp; MIT open source.
          AI agents can also query the Cloudflare Edge endpoints directly${x402Enabled ? " via HTTP 402 (x402 USDC on Base)" : ""}.
        </p>
        <div class="diff-grid">
          <div class="code-box">
            <div class="code-label do">POST /api/v1/audit${x402Enabled ? ` ($${esc(env.X402_PRICE_AUDIT_USD)} USDC)` : ""}</div>
            <pre>curl -X POST ${esc(env.SITE_URL)}/api/v1/audit \\
  -H "Content-Type: application/json" \\
  -d '{"filename":"package.json","content":"..."}'</pre>
          </div>
          <div class="code-box">
            <div class="code-label do">POST /mcp &amp; GET /api/v1/live-diff/:eco/:pkg</div>
            <pre>curl ${esc(env.SITE_URL)}/api/v1/live-diff/npm/zod</pre>
          </div>
        </div>
      </section>
    </main>

    <footer>
      <span>vershift &mdash; MIT Licensed Open Source &middot; Running on Cloudflare Workers</span>
      <span>Want to add a breaking change? Submit a 15-line JSON PR to <code>registry/</code>.</span>
    </footer>
  </div>

  <script>
    const copyBtn = document.getElementById('copy-cmd');
    copyBtn?.addEventListener('click', async () => {
      await navigator.clipboard.writeText('npx vershift init');
      copyBtn.textContent = 'Copied!';
      setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1500);
    });

    const filterInput = document.getElementById('filter-input');
    const cards = Array.from(document.querySelectorAll('#pack-grid .card'));
    filterInput?.addEventListener('input', () => {
      const q = filterInput.value.trim().toLowerCase();
      for (const card of cards) {
        const hay = card.getAttribute('data-search') || '';
        card.style.display = !q || hay.includes(q) ? '' : 'none';
      }
    });

    const form = document.getElementById('scan-form');
    const out = document.getElementById('scan-output');
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      out.textContent = 'Scanning manifest...';
      const filename = document.getElementById('manifest-type').value;
      const content = document.getElementById('manifest-content').value;
      try {
        const res = await fetch('/api/public/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename, content }),
        });
        const data = await res.json();
        if (!res.ok) {
          out.textContent = data.error || 'Scan failed';
          return;
        }
        out.innerHTML = '';
        const summary = document.createElement('p');
        summary.innerHTML = 'Matched <strong>' + Number(data.report.matchedCount) + '</strong> packages (' + Number(data.report.totalRules) + ' rules).';
        const copyMd = document.createElement('button');
        copyMd.type = 'button';
        copyMd.textContent = 'Copy AGENTS.md Block';
        copyMd.style.marginBottom = '10px';
        copyMd.addEventListener('click', async () => {
          await navigator.clipboard.writeText(data.markdown);
          copyMd.textContent = 'Copied!';
          setTimeout(() => { copyMd.textContent = 'Copy AGENTS.md Block'; }, 1500);
        });
        const pre = document.createElement('pre');
        pre.style.background = 'var(--bg)';
        pre.style.border = '1px solid var(--border)';
        pre.style.borderRadius = '8px';
        pre.textContent = data.markdown;
        out.append(summary, copyMd, pre);
      } catch (err) {
        out.textContent = 'Request failed: ' + err;
      }
    });
  </script>
</body>
</html>`;
}

export function renderPackagePage(
  pack: PackageRulePack,
  live: LiveVersionRecord | undefined,
): string {
  const mdHref = `/packages/${encodeURIComponent(pack.ecosystem)}/${encodePkgSlug(pack.package)}.md`;
  const rulesHtml = pack.rules
    .map(
      (rule) => `<article class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:8px">
          <h2 style="margin:0;font-size:1.15rem">${esc(rule.title)}</h2>
          <span class="pill sev-${esc(rule.severity)}">${esc(rule.severity.toUpperCase())}</span>
        </div>
        <p class="sub">${esc(rule.summary)}</p>
        <div class="diff-grid">
          <div class="code-box">
            <div class="code-label dont">AVOID (Deprecated / AI Hallucination)</div>
            <pre><code>${esc(rule.dont)}</code></pre>
          </div>
          <div class="code-box">
            <div class="code-label do">USE INSTEAD (${esc(pack.toVersion)})</div>
            <pre><code>${esc(rule.do)}</code></pre>
          </div>
        </div>
      </article>`,
    )
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(pack.displayName)} (${esc(pack.fromVersion)} → ${esc(pack.toVersion)}) Breaking Changes — vershift</title>
  <meta name="description" content="Machine-readable breaking changes and AI coding agent guardrails for ${esc(pack.package)} (${esc(pack.versionRange)})." />
  <style>${BASE_STYLES}</style>
</head>
<body>
  <div class="wrap">
    <header class="top">
      <a class="brand" href="/"><span>vershift</span><span class="brand-badge">${esc(pack.ecosystem)}/${esc(pack.package)}</span></a>
      <nav class="links">
        <a href="/">All Packages</a>
        <a href="${mdHref}">Raw Markdown (.md)</a>
        <a href="${esc(pack.docsUrl)}" rel="noopener noreferrer" target="_blank">Official Migration Docs &nearr;</a>
      </nav>
    </header>

    <main>
      <section class="hero">
        <h1>${esc(pack.displayName)} <span style="color:var(--muted);font-weight:400">${esc(pack.fromVersion)} &rarr; ${esc(pack.toVersion)}</span></h1>
        <p>
          Affected range: <code>${esc(pack.versionRange)}</code>
          ${live ? ` &middot; Latest live version: <code>${esc(live.latest_version)}</code> (synced ${esc(live.checked_at)})` : ""}
        </p>
        <div class="cmd-bar">
          <code>npx vershift check ${esc(pack.package)} --ecosystem ${esc(pack.ecosystem)}</code>
        </div>
      </section>

      ${rulesHtml}
    </main>

    <footer>
      <span><a href="/">&larr; Back to vershift registry</a></span>
      <span>MIT Licensed &middot; Structured for human devs &amp; AI agents</span>
    </footer>
  </div>
</body>
</html>`;
}

export function renderPackageMarkdown(
  pack: PackageRulePack,
  live: LiveVersionRecord | undefined,
): string {
  const lines = [
    `# ${pack.displayName} (${pack.ecosystem}/${pack.package}) — ${pack.fromVersion} -> ${pack.toVersion}`,
    "",
    `- Affected range: \`${pack.versionRange}\``,
    `- Official docs: ${pack.docsUrl}`,
  ];
  if (live) {
    lines.push(`- Latest version (live): \`${live.latest_version}\` (checked ${live.checked_at})`);
  }
  lines.push("");
  for (const rule of pack.rules) {
    lines.push(`## [${rule.severity.toUpperCase()}] ${rule.title}`);
    lines.push("", rule.summary, "");
    lines.push("### Avoid (Deprecated / Hallucinated)", "```", rule.dont, "```", "");
    lines.push("### Use Instead", "```", rule.do, "```", "");
  }
  return `${lines.join("\n")}\n`;
}
