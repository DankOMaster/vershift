import { describe, expect, it } from "vitest";
import {
  auditDependencies,
  getAllRulePacks,
  handleMcpRequest,
  parsePackageJson,
  parsePyprojectToml,
  parseRequirementsTxt,
  renderAgentInstructions,
  satisfiesRange,
  upsertAgentInstructions,
} from "@vershift/core";
import { usdToAtomicUsdc } from "../apps/worker/src/x402.js";

describe("semver matching", () => {
  it("matches modern major versions accurately", () => {
    expect(satisfiesRange("^4.1.2", ">=4.0.0")).toBe(true);
    expect(satisfiesRange("^3.4.0", ">=4.0.0")).toBe(false);
    expect(satisfiesRange("~19.0.1", ">=19.0.0")).toBe(true);
    expect(satisfiesRange(">=2.10.0", ">=2.0.0")).toBe(true);
    expect(satisfiesRange("latest", ">=4.0.0")).toBe(true);
  });
});

describe("manifest parsers", () => {
  it("parses package.json dependencies and devDependencies", () => {
    const deps = parsePackageJson(
      JSON.stringify({
        dependencies: { zod: "^4.0.0", next: "^15.1.0" },
        devDependencies: { tailwindcss: "^4.0.0", wrangler: "^4.14.0" },
      }),
    );
    expect(deps.map((d) => d.name)).toEqual(["zod", "next", "tailwindcss", "wrangler"]);
  });

  it("parses pyproject.toml and requirements.txt", () => {
    const pyDeps = parsePyprojectToml(`
      [project]
      dependencies = ["pydantic>=2.9.0", "fastapi[standard]>=0.115.0"]
    `);
    expect(pyDeps.map((d) => d.name)).toEqual(["pydantic", "fastapi"]);

    const reqDeps = parseRequirementsTxt("pydantic==2.10.0\nlangchain>=0.3.1\n# comment\n");
    expect(reqDeps.map((d) => d.name)).toEqual(["pydantic", "langchain"]);
  });
});

describe("audit & AGENTS.md generation", () => {
  it("audits matched packages and updates AGENTS.md idempotently", () => {
    expect(getAllRulePacks().length).toBeGreaterThanOrEqual(18);

    const deps = parsePackageJson(
      JSON.stringify({
        dependencies: { zod: "^4.0.0", tailwindcss: "^4.0.0", react: "^18.3.1" },
      }),
    );
    const report = auditDependencies(deps);
    // zod v4 and tailwind v4 match; react 18 does not match react >=19
    expect(report.matchedCount).toBe(2);
    expect(report.criticalCount).toBeGreaterThan(0);

    const block = renderAgentInstructions(report);
    expect(block).toContain("z.record(z.string(), valueSchema)");
    expect(block).toContain('@import "tailwindcss";');

    const initial = "# My Repo\n\nCustom instructions.\n";
    const once = upsertAgentInstructions(initial, block);
    const twice = upsertAgentInstructions(once, block);
    expect(twice).toBe(once);
    expect(twice).toContain("Custom instructions.");
  });
});

describe("MCP protocol handler", () => {
  it("responds to initialize, tools/list, and tools/call", () => {
    const init = handleMcpRequest({ jsonrpc: "2.0", id: 1, method: "initialize" });
    expect(init?.result).toBeDefined();

    const list = handleMcpRequest({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    expect((list?.result as { tools: unknown[] }).tools.length).toBe(4);

    const call = handleMcpRequest({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "get_breaking_changes", arguments: { package: "pydantic", ecosystem: "pypi" } },
    });
    const text = (call?.result as { content: Array<{ text: string }> }).content[0]?.text ?? "";
    expect(text).toContain("model_dump");
  });
});

describe("x402 pricing helper", () => {
  it("converts USD strings to 6-decimal atomic USDC units", () => {
    expect(usdToAtomicUsdc("0.002")).toBe("2000");
    expect(usdToAtomicUsdc("0.001")).toBe("1000");
    expect(usdToAtomicUsdc("0.10")).toBe("100000");
  });
});
