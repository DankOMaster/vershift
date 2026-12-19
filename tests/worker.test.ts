import { describe, expect, it } from "vitest";
import worker from "../apps/worker/src/index.js";

function createTestEnv(overrides: Partial<Env> = {}): Env {
  return {
    DB: undefined as unknown as D1Database,
    SITE_URL: "https://vershift.dev",
    X402_ENFORCE: "true",
    X402_NETWORK: "eip155:8453",
    X402_ASSET: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    X402_FACILITATOR_URL: "https://x402.org/facilitator",
    X402_PAY_TO: "0x1111111111111111111111111111111111111111",
    X402_PRICE_AUDIT_USD: "0.002",
    X402_PRICE_DIFF_USD: "0.001",
    X402_PRICE_MCP_USD: "0.001",
    ...overrides,
  } as Env;
}

const dummyCtx = {
  waitUntil: () => {},
  passThroughOnException: () => {},
} as unknown as ExecutionContext;

describe("Cloudflare Worker public directory & scanner", () => {
  it("serves the public home page, health, llms.txt, and package pages", async () => {
    const env = createTestEnv();

    const home = await worker.fetch(new Request("https://vershift.dev/"), env, dummyCtx);
    expect(home.status).toBe(200);
    const homeHtml = await home.text();
    expect(homeHtml).toContain("Stop AI coding agents from writing outdated code");
    expect(homeHtml).toContain("Tailwind CSS");

    const health = await worker.fetch(new Request("https://vershift.dev/health"), env, dummyCtx);
    expect(health.status).toBe(200);
    const healthJson = (await health.json()) as { trackedPackages: number };
    expect(healthJson.trackedPackages).toBe(18);

    const md = await worker.fetch(
      new Request("https://vershift.dev/packages/npm/tailwindcss.md"),
      env,
      dummyCtx,
    );
    expect(md.status).toBe(200);
    expect(md.headers.get("Content-Type")).toContain("text/markdown");
    expect(await md.text()).toContain('@import "tailwindcss"');

    const llms = await worker.fetch(new Request("https://vershift.dev/llms.txt"), env, dummyCtx);
    expect(llms.status).toBe(200);
    expect(await llms.text()).toContain("/api/v1/audit");
  });

  it("scans manifests via /api/public/scan", async () => {
    const env = createTestEnv();
    const res = await worker.fetch(
      new Request("https://vershift.dev/api/public/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: "package.json",
          content: JSON.stringify({ dependencies: { next: "^15.2.0", zod: "^4.0.0" } }),
        }),
      }),
      env,
      dummyCtx,
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as { report: { matchedCount: number }; markdown: string };
    expect(data.report.matchedCount).toBe(2);
    expect(data.markdown).toContain("Breaking-Change Guardrails");
  });
});

describe("Cloudflare Worker x402 monetization & remote MCP", () => {
  it("returns HTTP 402 with PAYMENT-REQUIRED header on metered routes when unpaid", async () => {
    const env = createTestEnv();

    const auditRes = await worker.fetch(
      new Request("https://vershift.dev/api/v1/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: "package.json", content: "{}" }),
      }),
      env,
      dummyCtx,
    );
    expect(auditRes.status).toBe(402);
    expect(auditRes.headers.get("PAYMENT-REQUIRED")).toBeTruthy();
    const auditBody = (await auditRes.json()) as {
      x402Version: number;
      accepts: Array<{ maxAmountRequired: string; network: string }>;
    };
    expect(auditBody.x402Version).toBe(2);
    expect(auditBody.accepts[0]?.maxAmountRequired).toBe("2000");
    expect(auditBody.accepts[0]?.network).toBe("eip155:8453");

    const diffRes = await worker.fetch(
      new Request("https://vershift.dev/api/v1/live-diff/npm/zod"),
      env,
      dummyCtx,
    );
    expect(diffRes.status).toBe(402);

    const mcpRes = await worker.fetch(
      new Request("https://vershift.dev/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
      env,
      dummyCtx,
    );
    expect(mcpRes.status).toBe(402);
  });

  it("serves remote MCP tools/call when x402 enforcement is disabled for local testing", async () => {
    const env = createTestEnv({ X402_ENFORCE: "false" as Env["X402_ENFORCE"] });
    const res = await worker.fetch(
      new Request("https://vershift.dev/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 42,
          method: "tools/call",
          params: { name: "get_breaking_changes", arguments: { package: "zod" } },
        }),
      }),
      env,
      dummyCtx,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { result: { content: Array<{ text: string }> } };
    expect(body.result.content[0]?.text).toContain("z.treeifyError");
  });
});
