#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  auditDependencies,
  findRulePack,
  getAllRulePacks,
  parsePackageJson,
  parsePyprojectToml,
  parseRequirementsTxt,
  renderAgentInstructions,
  searchRulePacks,
  upsertAgentInstructions,
  type DetectedDependency,
  type Ecosystem,
} from "@vershift/core";

const COLOR = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
};

function scanDirectory(targetDir: string): DetectedDependency[] {
  const dir = resolve(targetDir);
  const deps: DetectedDependency[] = [];

  const pkgPath = join(dir, "package.json");
  if (existsSync(pkgPath)) {
    deps.push(...parsePackageJson(readFileSync(pkgPath, "utf8"), "package.json"));
  }

  const pyprojectPath = join(dir, "pyproject.toml");
  if (existsSync(pyprojectPath)) {
    deps.push(...parsePyprojectToml(readFileSync(pyprojectPath, "utf8"), "pyproject.toml"));
  }

  const reqPath = join(dir, "requirements.txt");
  if (existsSync(reqPath)) {
    deps.push(...parseRequirementsTxt(readFileSync(reqPath, "utf8"), "requirements.txt"));
  }

  return deps;
}

function printHelp(): void {
  console.log(`
${COLOR.bold}vershift${COLOR.reset} — Stop AI coding agents from writing outdated code.

${COLOR.bold}Usage:${COLOR.reset}
  vershift scan [dir] [--json | --markdown]
      Scan package.json / pyproject.toml / requirements.txt for breaking-change traps.

  vershift init [dir] [--target AGENTS.md | CLAUDE.md | .cursorrules]
      Write or update breaking-change guardrails directly into your agent instructions file.

  vershift check <package> [--ecosystem npm|pypi]
      Inspect all breaking-change rules for a specific package.

  vershift list [query]
      List or search all packages tracked in the vershift registry.
`);
}

function main(argv: string[]): void {
  const [command, ...rest] = argv;

  if (!command || command === "-h" || command === "--help") {
    printHelp();
    return;
  }

  if (command === "list") {
    const query = rest.join(" ").trim();
    const packs = query ? searchRulePacks(query) : getAllRulePacks();
    console.log(`${COLOR.bold}Tracked packages (${packs.length}):${COLOR.reset}\n`);
    for (const pack of packs) {
      console.log(
        `  ${COLOR.cyan}${pack.ecosystem}/${pack.package}${COLOR.reset} ${COLOR.dim}(${pack.fromVersion} -> ${pack.toVersion}, ${pack.rules.length} rules)${COLOR.reset}`,
      );
    }
    return;
  }

  if (command === "check") {
    const pkg = rest.find((a) => !a.startsWith("-"));
    if (!pkg) {
      console.error("Usage: vershift check <package> [--ecosystem npm|pypi]");
      process.exit(1);
    }
    const ecoIdx = rest.indexOf("--ecosystem");
    const ecoArg = ecoIdx !== -1 ? rest[ecoIdx + 1] : undefined;
    const ecosystem: Ecosystem = ecoArg === "pypi" ? "pypi" : "npm";

    const pack =
      findRulePack(ecosystem, pkg) ?? findRulePack(ecosystem === "npm" ? "pypi" : "npm", pkg);

    if (!pack) {
      console.error(`No breaking-change pack found for "${pkg}".`);
      process.exit(1);
    }

    console.log(
      `\n${COLOR.bold}${pack.displayName}${COLOR.reset} (${pack.ecosystem}/${pack.package} ${pack.fromVersion} -> ${pack.toVersion})`,
    );
    console.log(`${COLOR.dim}Docs: ${pack.docsUrl}${COLOR.reset}\n`);
    for (const rule of pack.rules) {
      const badge =
        rule.severity === "critical"
          ? `${COLOR.red}[CRITICAL]${COLOR.reset}`
          : rule.severity === "high"
            ? `${COLOR.yellow}[HIGH]${COLOR.reset}`
            : `${COLOR.cyan}[MEDIUM]${COLOR.reset}`;
      console.log(`${badge} ${COLOR.bold}${rule.title}${COLOR.reset}`);
      console.log(`  ${rule.summary}`);
      console.log(`  ${COLOR.red}Avoid:${COLOR.reset}\n    ${rule.dont.replace(/\n/g, "\n    ")}`);
      console.log(`  ${COLOR.green}Use instead:${COLOR.reset}\n    ${rule.do.replace(/\n/g, "\n    ")}\n`);
    }
    return;
  }

  if (command === "scan" || command === "init") {
    const positional = rest.filter(
      (arg, i) => !arg.startsWith("-") && rest[i - 1] !== "--target",
    );
    const dir = positional[0] ?? ".";
    const deps = scanDirectory(dir);

    if (deps.length === 0) {
      console.error(
        `No package.json, pyproject.toml, or requirements.txt found in ${resolve(dir)}`,
      );
      process.exit(1);
    }

    const report = auditDependencies(deps);

    if (command === "scan") {
      if (rest.includes("--json")) {
        console.log(JSON.stringify(report, null, 2));
        return;
      }
      if (rest.includes("--markdown")) {
        console.log(renderAgentInstructions(report));
        return;
      }

      console.log(
        `\n${COLOR.bold}vershift scan${COLOR.reset} — checked ${report.scannedCount} dependencies in ${resolve(dir)}`,
      );
      console.log(
        `Matched ${COLOR.cyan}${report.matchedCount} packages${COLOR.reset} (${COLOR.red}${report.criticalCount} critical${COLOR.reset}, ${COLOR.yellow}${report.highCount} high${COLOR.reset}, ${report.mediumCount} medium rules)\n`,
      );

      for (const { dependency, pack } of report.matches) {
        console.log(
          `${COLOR.bold}${pack.displayName}${COLOR.reset} ${COLOR.dim}${dependency.name}@${dependency.rawVersion} (${pack.fromVersion} -> ${pack.toVersion})${COLOR.reset}`,
        );
        for (const rule of pack.rules) {
          const badge =
            rule.severity === "critical"
              ? `${COLOR.red}CRITICAL${COLOR.reset}`
              : rule.severity === "high"
                ? `${COLOR.yellow}HIGH${COLOR.reset}`
                : `${COLOR.cyan}MEDIUM${COLOR.reset}`;
          console.log(`  - [${badge}] ${rule.title}`);
        }
        console.log("");
      }

      if (report.matchedCount > 0) {
        console.log(
          `${COLOR.green}Tip:${COLOR.reset} Run ${COLOR.bold}npx vershift init${COLOR.reset} to write these guardrails into AGENTS.md / CLAUDE.md.`,
        );
      }
      return;
    }

    // command === "init"
    const targetIdx = rest.indexOf("--target");
    const targetName = (targetIdx !== -1 ? rest[targetIdx + 1] : undefined) ?? "AGENTS.md";
    const targetPath = join(resolve(dir), targetName);
    const existing = existsSync(targetPath) ? readFileSync(targetPath, "utf8") : "";
    const block = renderAgentInstructions(report);
    const updated = upsertAgentInstructions(existing, block);

    writeFileSync(targetPath, updated, "utf8");
    console.log(
      `${COLOR.green}Updated ${targetName}${COLOR.reset} with ${report.totalRules} breaking-change rules across ${report.matchedCount} packages.`,
    );
    return;
  }

  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exit(1);
}

main(process.argv.slice(2));
