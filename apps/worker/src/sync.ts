import { getAllRulePacks, type Ecosystem } from "@vershift/core";

export interface LiveVersionRecord {
  ecosystem: Ecosystem;
  package_name: string;
  latest_version: string;
  released_at: string | null;
  checked_at: string;
}

async function fetchNpmLatest(
  pkg: string,
): Promise<{ version: string; releasedAt: string | null } | null> {
  const res = await fetch(`https://registry.npmjs.org/${encodeURIComponent(pkg)}/latest`, {
    headers: { Accept: "application/json", "User-Agent": "vershift-indexer/0.1" },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { version?: string };
  if (!data.version) return null;
  return { version: data.version, releasedAt: null };
}

async function fetchPypiLatest(
  pkg: string,
): Promise<{ version: string; releasedAt: string | null } | null> {
  const res = await fetch(`https://pypi.org/pypi/${encodeURIComponent(pkg)}/json`, {
    headers: { Accept: "application/json", "User-Agent": "vershift-indexer/0.1" },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    info?: { version?: string };
    releases?: Record<string, Array<{ upload_time_iso_8601?: string }>>;
  };
  const version = data.info?.version;
  if (!version) return null;
  const releasedAt = data.releases?.[version]?.[0]?.upload_time_iso_8601 ?? null;
  return { version, releasedAt };
}

/**
 * Syncs latest published versions from npm & PyPI into Cloudflare D1.
 * Triggered on a 6-hour Cron schedule so the live directory & x402 API stay fresh.
 */
export async function syncTrackedVersions(env: Env): Promise<{ synced: number; failed: number }> {
  const packs = getAllRulePacks();
  const checkedAt = new Date().toISOString();
  let synced = 0;
  let failed = 0;

  for (const pack of packs) {
    try {
      const info =
        pack.ecosystem === "npm"
          ? await fetchNpmLatest(pack.package)
          : pack.ecosystem === "pypi"
            ? await fetchPypiLatest(pack.package)
            : null;

      if (!info) {
        failed += 1;
        continue;
      }

      await env.DB.prepare(
        `INSERT INTO package_versions (ecosystem, package_name, latest_version, released_at, checked_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(ecosystem, package_name) DO UPDATE SET
           latest_version = excluded.latest_version,
           released_at = excluded.released_at,
           checked_at = excluded.checked_at`,
      )
        .bind(pack.ecosystem, pack.package, info.version, info.releasedAt, checkedAt)
        .run();

      synced += 1;
    } catch (err) {
      failed += 1;
      console.error(
        JSON.stringify({
          event: "version_sync_error",
          ecosystem: pack.ecosystem,
          package: pack.package,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }

  console.log(JSON.stringify({ event: "version_sync_complete", synced, failed, checkedAt }));
  return { synced, failed };
}

export async function loadLiveVersions(env: Env): Promise<Map<string, LiveVersionRecord>> {
  const map = new Map<string, LiveVersionRecord>();
  try {
    const res = await env.DB.prepare(
      "SELECT ecosystem, package_name, latest_version, released_at, checked_at FROM package_versions",
    ).all<LiveVersionRecord>();

    for (const row of res.results) {
      map.set(`${row.ecosystem}:${row.package_name.toLowerCase()}`, row);
    }
  } catch {
    // Table may not be migrated yet in fresh local dev; degrade gracefully
  }
  return map;
}
