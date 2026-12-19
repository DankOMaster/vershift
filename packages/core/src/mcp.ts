import {
  auditDependencies,
  findRulePack,
  getAllRulePacks,
  renderAgentInstructions,
  searchRulePacks,
} from "./audit.js";
import { parsePackageJson, parsePyprojectToml, parseRequirementsTxt } from "./parsers.js";
import { satisfiesRange } from "./semver.js";
import type { Ecosystem } from "./types.js";

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export const MCP_PROTOCOL_VERSION = "2025-03-26";

export const MCP_TOOLS = [
  {
    name: "get_breaking_changes",
    description:
      "Retrieve up-to-date breaking changes and 'avoid vs use instead' API rules for a specific npm or PyPI package before writing code.",
    inputSchema: {
      type: "object",
      properties: {
        ecosystem: {
          type: "string",
          enum: ["npm", "pypi"],
          description: "Package ecosystem (defaults to npm).",
        },
        package: {
          type: "string",
          description: "Package name, e.g. 'tailwindcss', 'zod', 'next', 'pydantic'.",
        },
        version: {
          type: "string",
          description: "Optional installed version specifier, e.g. '^4.1.0' or '>=2.0.0'.",
        },
      },
      required: ["package"],
    },
  },
  {
    name: "scan_manifest",
    description:
      "Scan a package.json, pyproject.toml, or requirements.txt file and return breaking-change guardrails for all matched modern dependencies.",
    inputSchema: {
      type: "object",
      properties: {
        filename: {
          type: "string",
          enum: ["package.json", "pyproject.toml", "requirements.txt"],
          description: "Manifest filename.",
        },
        content: {
          type: "string",
          description: "Raw text content of the manifest file.",
        },
        format: {
          type: "string",
          enum: ["markdown", "json"],
          description: "Output format (defaults to markdown).",
        },
      },
      required: ["filename", "content"],
    },
  },
  {
    name: "search_breaking_changes",
    description:
      "Search vershift's registry by keyword, deprecated symbol, or tag (e.g. 'forwardRef', 'zod', '@tailwind', 'model_dump').",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search term.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "list_tracked_packages",
    description: "List all packages and version ranges currently tracked by vershift.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
] as const;

export function handleMcpRequest(req: JsonRpcRequest): JsonRpcResponse | null {
  const id = req.id ?? null;

  // Notifications have no id and expect no response
  if (req.method.startsWith("notifications/")) {
    return null;
  }

  if (req.method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: {
          name: "vershift",
          version: "0.1.0",
        },
      },
    };
  }

  if (req.method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }

  if (req.method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: { tools: MCP_TOOLS },
    };
  }

  if (req.method === "tools/call") {
    const params = req.params ?? {};
    const name = typeof params.name === "string" ? params.name : "";
    const args =
      params.arguments && typeof params.arguments === "object"
        ? (params.arguments as Record<string, unknown>)
        : {};

    try {
      const text = executeMcpTool(name, args);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text }],
        },
      };
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          isError: true,
          content: [
            {
              type: "text",
              text: err instanceof Error ? err.message : String(err),
            },
          ],
        },
      };
    }
  }

  return {
    jsonrpc: "2.0",
    id,
    error: {
      code: -32601,
      message: `Method not found: ${req.method}`,
    },
  };
}

function executeMcpTool(name: string, args: Record<string, unknown>): string {
  if (name === "list_tracked_packages") {
    const packs = getAllRulePacks();
    return JSON.stringify(
      packs.map((p) => ({
        ecosystem: p.ecosystem,
        package: p.package,
        displayName: p.displayName,
        versionRange: p.versionRange,
        migration: `${p.fromVersion} -> ${p.toVersion}`,
        ruleCount: p.rules.length,
        docsUrl: p.docsUrl,
      })),
      null,
      2,
    );
  }

  if (name === "get_breaking_changes") {
    const pkg = typeof args.package === "string" ? args.package.trim() : "";
    if (!pkg) {
      throw new Error("Missing required argument: package");
    }
    const ecosystem: Ecosystem =
      args.ecosystem === "pypi" || args.ecosystem === "cargo" ? args.ecosystem : "npm";
    const pack =
      findRulePack(ecosystem, pkg) ??
      findRulePack(ecosystem === "npm" ? "pypi" : "npm", pkg);

    if (!pack) {
      return `No breaking-change pack found for "${pkg}". Contribute one at https://github.com/DankOMaster/vershift`;
    }

    const version = typeof args.version === "string" ? args.version : undefined;
    if (version && !satisfiesRange(version, pack.versionRange)) {
      return `${pack.displayName} (${version}) does not match tracked breaking range ${pack.versionRange} (${pack.fromVersion} -> ${pack.toVersion}).`;
    }

    return JSON.stringify(pack, null, 2);
  }

  if (name === "scan_manifest") {
    const filename = typeof args.filename === "string" ? args.filename : "package.json";
    const content = typeof args.content === "string" ? args.content : "";
    const format = args.format === "json" ? "json" : "markdown";

    if (!content.trim()) {
      throw new Error("Missing required argument: content");
    }

    const deps =
      filename === "pyproject.toml"
        ? parsePyprojectToml(content, filename)
        : filename === "requirements.txt"
          ? parseRequirementsTxt(content, filename)
          : parsePackageJson(content, filename);

    const report = auditDependencies(deps);
    if (format === "json") {
      return JSON.stringify(report, null, 2);
    }
    return renderAgentInstructions(report);
  }

  if (name === "search_breaking_changes") {
    const query = typeof args.query === "string" ? args.query : "";
    const matches = searchRulePacks(query);
    return JSON.stringify(matches, null, 2);
  }

  throw new Error(`Unknown tool: ${name}`);
}
