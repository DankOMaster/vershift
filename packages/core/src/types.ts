export type Ecosystem = "npm" | "pypi" | "cargo";

export type Severity = "critical" | "high" | "medium";

export interface BreakingRule {
  id: string;
  title: string;
  severity: Severity;
  summary: string;
  dont: string;
  do: string;
  keywords: string[];
}

export interface PackageRulePack {
  ecosystem: Ecosystem;
  package: string;
  displayName: string;
  versionRange: string;
  fromVersion: string;
  toVersion: string;
  docsUrl: string;
  tags: string[];
  rules: BreakingRule[];
}

export interface DetectedDependency {
  ecosystem: Ecosystem;
  name: string;
  rawVersion: string;
  source: string;
}

export interface AuditMatch {
  dependency: DetectedDependency;
  pack: PackageRulePack;
}

export interface AuditReport {
  scannedCount: number;
  matchedCount: number;
  totalRules: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  matches: AuditMatch[];
}
