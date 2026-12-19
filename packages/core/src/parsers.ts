import type { DetectedDependency } from "./types.js";

/**
 * Parses a package.json string into normalized npm dependencies.
 */
export function parsePackageJson(content: string, source = "package.json"): DetectedDependency[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return [];
  }

  if (!parsed || typeof parsed !== "object") {
    return [];
  }

  const record = parsed as Record<string, unknown>;
  const sections = ["dependencies", "devDependencies", "peerDependencies"] as const;
  const seen = new Map<string, DetectedDependency>();

  for (const section of sections) {
    const map = record[section];
    if (!map || typeof map !== "object") continue;

    for (const [name, version] of Object.entries(map as Record<string, unknown>)) {
      if (typeof version !== "string") continue;
      if (!seen.has(name)) {
        seen.set(name, {
          ecosystem: "npm",
          name,
          rawVersion: version,
          source,
        });
      }
    }
  }

  return [...seen.values()];
}

/**
 * Parses a requirements.txt string into normalized PyPI dependencies.
 */
export function parseRequirementsTxt(
  content: string,
  source = "requirements.txt",
): DetectedDependency[] {
  const results: DetectedDependency[] = [];
  const seen = new Set<string>();

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.split("#")[0]?.trim() ?? "";
    if (!line || line.startsWith("-")) continue;

    const match = line.match(/^([a-zA-Z0-9_.-]+)(?:\[[^\]]+\])?\s*([><=~!]+.+)?$/);
    if (!match || !match[1]) continue;

    const name = match[1].toLowerCase().replace(/_/g, "-");
    if (seen.has(name)) continue;
    seen.add(name);

    results.push({
      ecosystem: "pypi",
      name,
      rawVersion: match[2]?.trim() ?? "*",
      source,
    });
  }

  return results;
}

/**
 * Parses PEP 621 dependencies and Poetry dependencies from pyproject.toml without external deps.
 */
export function parsePyprojectToml(
  content: string,
  source = "pyproject.toml",
): DetectedDependency[] {
  const results: DetectedDependency[] = [];
  const seen = new Set<string>();

  // Match PEP 621 quoted dependency strings like "pydantic>=2.0.0" or 'fastapi[standard]>=0.110'
  const pep621Matches = content.matchAll(
    /["']([a-zA-Z0-9_.-]+)(?:\[[^\]]+\])?\s*([><=~!]+[^"']+)["']/g,
  );
  for (const match of pep621Matches) {
    if (!match[1] || !match[2]) continue;
    const name = match[1].toLowerCase().replace(/_/g, "-");
    if (seen.has(name)) continue;
    seen.add(name);
    results.push({
      ecosystem: "pypi",
      name,
      rawVersion: match[2].trim(),
      source,
    });
  }

  // Match Poetry style: pydantic = "^2.10.0"
  const lines = content.split(/\r?\n/);
  let inPoetryDeps = false;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith("[")) {
      inPoetryDeps =
        line === "[tool.poetry.dependencies]" || line === "[tool.poetry.group.dev.dependencies]";
      continue;
    }
    if (!inPoetryDeps || !line || line.startsWith("#")) continue;

    const kv = line.match(/^([a-zA-Z0-9_.-]+)\s*=\s*["']([^"']+)["']/);
    if (!kv || !kv[1] || !kv[2]) continue;
    const name = kv[1].toLowerCase().replace(/_/g, "-");
    if (name === "python" || seen.has(name)) continue;
    seen.add(name);
    results.push({
      ecosystem: "pypi",
      name,
      rawVersion: kv[2].trim(),
      source,
    });
  }

  return results;
}
