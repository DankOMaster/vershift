import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateRulePack } from "../packages/core/src/validator.js";
import type { PackageRulePack } from "../packages/core/src/types.js";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const REGISTRY_DIR = join(ROOT, "registry");

function collectJsonFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectJsonFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      files.push(fullPath);
    }
  }
  return files.sort();
}

const files = collectJsonFiles(REGISTRY_DIR);
const allErrors: string[] = [];
const seenPackKeys = new Set<string>();
const seenRuleIds = new Set<string>();
let totalRules = 0;

for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, "/");
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (err) {
    allErrors.push(`${rel}: invalid JSON (${err instanceof Error ? err.message : String(err)})`);
    continue;
  }

  const errors = validateRulePack(raw, rel);
  if (errors.length > 0) {
    allErrors.push(...errors);
    continue;
  }

  const pack = raw as PackageRulePack;
  const packKey = `${pack.ecosystem}:${pack.package.toLowerCase()}`;
  if (seenPackKeys.has(packKey)) {
    allErrors.push(`${rel}: duplicate pack "${packKey}"`);
  }
  seenPackKeys.add(packKey);

  for (const rule of pack.rules) {
    totalRules += 1;
    if (seenRuleIds.has(rule.id)) {
      allErrors.push(`${rel}: duplicate global rule id "${rule.id}"`);
    }
    seenRuleIds.add(rule.id);
  }
}

if (allErrors.length > 0) {
  console.error("Registry validation failed:\n");
  for (const err of allErrors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(`Registry valid: ${files.length} packs, ${totalRules} breaking-change rules.`);
