import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  auditDependencies,
  findRulePack,
  getAllRulePacks,
  handleMcpRequest,
  parsePackageJson,
  parsePyprojectToml,
  parseRequirementsTxt,
  renderAgentInstructions,
  type Ecosystem,
  type JsonRpcRequest,
} from "@vershift/core";
import { loadLiveVersions, syncTrackedVersions } from "./sync.js";
import { renderHomePage, renderPackageMarkdown, renderPackagePage } from "./ui.js";
import { x402Middleware } from "./x402.js";

const MAX_MANIFEST_BYTES = 64 * 1024;

const app = new Hono<{ Bindings: Env }>();

app.use("/api/*", cors());
app.use("/mcp", cors());

app.get("/health", (c) => {
  const packs = getAllRulePacks();
  return c.json({
    status: "ok",
    service: "vershift",
    trackedPackages: packs.length,
    totalRules: packs.reduce((n, p) => n + p.rules.length, 0),
    x402Enforced: String(c.env.X402_ENFORCE) === "true",
    network: c.env.X402_NETWORK,
  });
});

app.get("/", async (c) => {
  const packs = getAllRulePacks();
  const liveVersions = await loadLiveVersions(c.env);
  return c.html(renderHomePage(packs, liveVersions, c.env));
});

app.get("/llms.txt", (c) => {
  const base = c.env.SITE_URL.replace(/\/$/, "");
  const packs = getAllRulePacks();
  const x402Enabled = String(c.env.X402_ENFORCE) === "true";
  const lines = [
    "# vershift — Live Breaking-Change Radar for AI Coding Agents",
    "",
    "> Machine-readable 'avoid vs use instead' breaking-change guardrails for npm & PyPI libraries.",
    "",
    "## Endpoints",
    `- Public Registry: ${base}/`,
    `- Live Audit API${x402Enabled ? ` (x402, $${c.env.X402_PRICE_AUDIT_USD} USDC)` : ""}: POST ${base}/api/v1/audit`,
    `- Live Diff API${x402Enabled ? ` (x402, $${c.env.X402_PRICE_DIFF_USD} USDC)` : ""}: GET ${base}/api/v1/live-diff/:ecosystem/:package`,
    `- Remote MCP Server${x402Enabled ? ` (x402, $${c.env.X402_PRICE_MCP_USD} USDC)` : ""}: POST ${base}/mcp`,
    "",
    "## Tracked Packages (Markdown)",
    ...packs.map(
      (p) =>
        `- [${p.displayName} (${p.fromVersion} -> ${p.toVersion})](${base}/packages/${p.ecosystem}/${encodeURIComponent(p.package)}.md)`,
    ),
  ];
  return c.text(`${lines.join("\n")}\n`, 200, {
    "Content-Type": "text/plain; charset=utf-8",
  });
});

app.get("/packages/:ecosystem/:pkg", async (c) => {
  const ecoParam = c.req.param("ecosystem");
  if (ecoParam !== "npm" && ecoParam !== "pypi" && ecoParam !== "cargo") {
    return c.json({ error: "Unsupported ecosystem" }, 400);
  }
  const ecosystem: Ecosystem = ecoParam;

  const rawPkg = decodeURIComponent(c.req.param("pkg"));
  const wantsMd =
    rawPkg.endsWith(".md") || (c.req.header("Accept") ?? "").includes("text/markdown");
  const pkgName = rawPkg.endsWith(".md") ? rawPkg.slice(0, -3) : rawPkg;

  const pack = findRulePack(ecosystem, pkgName);
  if (!pack) {
    return c.json({ error: `Package not found: ${ecosystem}/${pkgName}` }, 404);
  }

  const liveVersions = await loadLiveVersions(c.env);
  const live = liveVersions.get(`${pack.ecosystem}:${pack.package.toLowerCase()}`);

  if (wantsMd) {
    return c.text(renderPackageMarkdown(pack, live), 200, {
      "Content-Type": "text/markdown; charset=utf-8",
    });
  }

  return c.html(renderPackagePage(pack, live));
});

// Free browser scanner endpoint (capped payload size)
app.post("/api/public/scan", async (c) => {
  const body = await parseScanPayload(c.req.raw);
  if ("error" in body) {
    return c.json({ error: body.error }, body.status);
  }

  const deps = parseManifestByFilename(body.filename, body.content);
  const report = auditDependencies(deps);
  const markdown = renderAgentInstructions(report);

  return c.json({ report, markdown });
});

// Metered x402 Live Audit API ($0.002 USDC on Base)
app.post(
  "/api/v1/audit",
  x402Middleware({
    priceUsd: (env) => env.X402_PRICE_AUDIT_USD,
    description: "Live vershift manifest audit + AGENTS.md guardrails + synced latest versions",
  }),
  async (c) => {
    const body = await parseScanPayload(c.req.raw);
    if ("error" in body) {
      return c.json({ error: body.error }, body.status);
    }

    const deps = parseManifestByFilename(body.filename, body.content);
    const report = auditDependencies(deps);
    const liveVersions = await loadLiveVersions(c.env);

    const enrichedMatches = report.matches.map((m) => {
      const live = liveVersions.get(
        `${m.pack.ecosystem}:${m.pack.package.toLowerCase()}`,
      );
      return {
        ...m,
        latestVersion: live?.latest_version ?? null,
        latestCheckedAt: live?.checked_at ?? null,
      };
    });

    return c.json({
      report: { ...report, matches: enrichedMatches },
      markdown: renderAgentInstructions(report),
    });
  },
);

// Metered x402 Live Package Diff API ($0.001 USDC on Base)
app.get(
  "/api/v1/live-diff/:ecosystem/:pkg",
  x402Middleware({
    priceUsd: (env) => env.X402_PRICE_DIFF_USD,
    description: "Live breaking-change rules & latest version metadata for a single package",
  }),
  async (c) => {
    const ecoParam = c.req.param("ecosystem");
    if (ecoParam !== "npm" && ecoParam !== "pypi" && ecoParam !== "cargo") {
      return c.json({ error: "Unsupported ecosystem" }, 400);
    }
    const pkgName = decodeURIComponent(c.req.param("pkg"));
    const pack = findRulePack(ecoParam, pkgName);
    if (!pack) {
      return c.json({ error: `Package not found: ${ecoParam}/${pkgName}` }, 404);
    }

    const liveVersions = await loadLiveVersions(c.env);
    const live = liveVersions.get(`${pack.ecosystem}:${pack.package.toLowerCase()}`);

    return c.json({
      pack,
      liveVersion: live ?? null,
    });
  },
);

// Metered x402 Remote Streamable HTTP MCP Endpoint ($0.001 USDC on Base)
app.post(
  "/mcp",
  x402Middleware({
    priceUsd: (env) => env.X402_PRICE_MCP_USD,
    description: "Hosted vershift MCP tool execution over HTTP",
  }),
  async (c) => {
    let payload: JsonRpcRequest;
    try {
      payload = (await c.req.json()) as JsonRpcRequest;
    } catch {
      return c.json(
        { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } },
        400,
      );
    }

    const response = handleMcpRequest(payload);
    if (response === null) {
      return c.body(null, 204);
    }
    return c.json(response);
  },
);

function parseManifestByFilename(filename: string, content: string) {
  if (filename === "pyproject.toml") {
    return parsePyprojectToml(content, filename);
  }
  if (filename === "requirements.txt") {
    return parseRequirementsTxt(content, filename);
  }
  return parsePackageJson(content, filename);
}

async function parseScanPayload(
  request: Request,
): Promise<{ filename: string; content: string } | { error: string; status: 400 | 413 }> {
  const lengthHeader = request.headers.get("Content-Length");
  if (lengthHeader && Number.parseInt(lengthHeader, 10) > MAX_MANIFEST_BYTES) {
    return { error: "Payload exceeds 64 KB limit", status: 413 };
  }

  let parsed: unknown;
  try {
    const rawText = await request.text();
    if (rawText.length > MAX_MANIFEST_BYTES) {
      return { error: "Payload exceeds 64 KB limit", status: 413 };
    }
    parsed = JSON.parse(rawText);
  } catch {
    return { error: "Invalid JSON body", status: 400 };
  }

  if (!parsed || typeof parsed !== "object") {
    return { error: "Body must be a JSON object with filename and content", status: 400 };
  }

  const record = parsed as Record<string, unknown>;
  const filename =
    typeof record.filename === "string" && record.filename.trim()
      ? record.filename.trim()
      : "package.json";
  const content = typeof record.content === "string" ? record.content : "";

  if (!content.trim()) {
    return { error: "Manifest content must be a non-empty string", status: 400 };
  }

  return { filename, content };
}

export default {
  fetch: app.fetch,
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(syncTrackedVersions(env));
  },
} satisfies ExportedHandler<Env>;
