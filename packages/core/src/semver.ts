export interface SemverTuple {
  major: number;
  minor: number;
  patch: number;
}

/**
 * Extracts a numeric major.minor.patch tuple from common npm/PyPI version specifiers
 * such as "^4.1.2", "~19.0.0", ">=0.36.0", "==2.10.3", "4.x", or "latest".
 */
export function parseVersionTuple(raw: string): SemverTuple | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === "latest" || trimmed === "*" || trimmed === "next") {
    return null;
  }

  const match = trimmed.match(/(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  if (!match || !match[1]) {
    return null;
  }

  return {
    major: Number.parseInt(match[1], 10),
    minor: match[2] ? Number.parseInt(match[2], 10) : 0,
    patch: match[3] ? Number.parseInt(match[3], 10) : 0,
  };
}

export function compareSemver(a: SemverTuple, b: SemverTuple): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}

/**
 * Evaluates whether a dependency's declared version specifier satisfies a rule pack's
 * versionRange (e.g. ">=4.0.0", ">=0.36.0 <1.0.0").
 * Wildcards like "latest" or "*" match conservatively so agents get current guidance.
 */
export function satisfiesRange(rawVersion: string, versionRange: string): boolean {
  const normalized = rawVersion.trim().toLowerCase();
  if (normalized === "latest" || normalized === "*" || normalized === "next") {
    return true;
  }

  const actual = parseVersionTuple(rawVersion);
  if (!actual) {
    return false;
  }

  const clauses = versionRange
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (clauses.length === 0) {
    return true;
  }

  for (const clause of clauses) {
    const match = clause.match(/^(>=|<=|>|<|=)?(.+)$/);
    if (!match || !match[2]) {
      return false;
    }

    const op = match[1] ?? ">=";
    const target = parseVersionTuple(match[2]);
    if (!target) {
      return false;
    }

    const cmp = compareSemver(actual, target);
    if (op === ">=" && cmp < 0) return false;
    if (op === ">" && cmp <= 0) return false;
    if (op === "<=" && cmp > 0) return false;
    if (op === "<" && cmp >= 0) return false;
    if (op === "=" && cmp !== 0) return false;
  }

  return true;
}
