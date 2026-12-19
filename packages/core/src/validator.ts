import type { Ecosystem, PackageRulePack, Severity } from "./types.js";

const VALID_ECOSYSTEMS = new Set<Ecosystem>(["npm", "pypi", "cargo"]);
const VALID_SEVERITIES = new Set<Severity>(["critical", "high", "medium"]);

export function validateRulePack(input: unknown, filename = "<unknown>"): string[] {
  const errors: string[] = [];
  if (!input || typeof input !== "object") {
    return [`${filename}: must be a JSON object`];
  }

  const p = input as Record<string, unknown>;

  if (typeof p.ecosystem !== "string" || !VALID_ECOSYSTEMS.has(p.ecosystem as Ecosystem)) {
    errors.push(`${filename}: ecosystem must be one of npm, pypi, cargo`);
  }
  if (typeof p.package !== "string" || p.package.trim().length === 0) {
    errors.push(`${filename}: package must be a non-empty string`);
  }
  if (typeof p.displayName !== "string" || p.displayName.trim().length === 0) {
    errors.push(`${filename}: displayName must be a non-empty string`);
  }
  if (typeof p.versionRange !== "string" || p.versionRange.trim().length === 0) {
    errors.push(`${filename}: versionRange must be a non-empty string`);
  }
  if (typeof p.fromVersion !== "string" || p.fromVersion.trim().length === 0) {
    errors.push(`${filename}: fromVersion must be a non-empty string`);
  }
  if (typeof p.toVersion !== "string" || p.toVersion.trim().length === 0) {
    errors.push(`${filename}: toVersion must be a non-empty string`);
  }
  if (typeof p.docsUrl !== "string" || !p.docsUrl.startsWith("https://")) {
    errors.push(`${filename}: docsUrl must be a valid https:// URL`);
  }
  if (!Array.isArray(p.tags) || p.tags.some((t) => typeof t !== "string")) {
    errors.push(`${filename}: tags must be an array of strings`);
  }
  if (!Array.isArray(p.rules) || p.rules.length === 0) {
    errors.push(`${filename}: rules must be a non-empty array`);
    return errors;
  }

  const ruleIds = new Set<string>();
  for (const [idx, rawRule] of p.rules.entries()) {
    if (!rawRule || typeof rawRule !== "object") {
      errors.push(`${filename}: rules[${idx}] must be an object`);
      continue;
    }
    const r = rawRule as Record<string, unknown>;
    if (typeof r.id !== "string" || !/^[a-z0-9-]+$/.test(r.id)) {
      errors.push(`${filename}: rules[${idx}].id must be kebab-case`);
    } else if (ruleIds.has(r.id)) {
      errors.push(`${filename}: duplicate rule id "${r.id}"`);
    } else {
      ruleIds.add(r.id);
    }

    if (typeof r.title !== "string" || r.title.trim().length < 8) {
      errors.push(`${filename}: rules[${idx}].title is too short`);
    }
    if (typeof r.severity !== "string" || !VALID_SEVERITIES.has(r.severity as Severity)) {
      errors.push(`${filename}: rules[${idx}].severity must be critical, high, or medium`);
    }
    if (typeof r.summary !== "string" || r.summary.trim().length < 15 || r.summary.length > 260) {
      errors.push(`${filename}: rules[${idx}].summary must be 15-260 characters`);
    }
    if (typeof r.dont !== "string" || r.dont.trim().length === 0) {
      errors.push(`${filename}: rules[${idx}].dont must be non-empty`);
    }
    if (typeof r.do !== "string" || r.do.trim().length === 0) {
      errors.push(`${filename}: rules[${idx}].do must be non-empty`);
    }
    if (!Array.isArray(r.keywords) || r.keywords.length === 0) {
      errors.push(`${filename}: rules[${idx}].keywords must be a non-empty string array`);
    }
  }

  return errors;
}

export function assertValidRulePack(input: unknown, filename?: string): PackageRulePack {
  const errors = validateRulePack(input, filename);
  if (errors.length > 0) {
    throw new Error(`Invalid rule pack:\n${errors.join("\n")}`);
  }
  return input as PackageRulePack;
}
