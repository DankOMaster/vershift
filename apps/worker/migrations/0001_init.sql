-- Tracks latest published versions fetched from npm and PyPI by the Cron Worker
CREATE TABLE IF NOT EXISTS package_versions (
  ecosystem TEXT NOT NULL,
  package_name TEXT NOT NULL,
  latest_version TEXT NOT NULL,
  released_at TEXT,
  checked_at TEXT NOT NULL,
  PRIMARY KEY (ecosystem, package_name)
);

-- Anonymized API and x402 metering ledger
CREATE TABLE IF NOT EXISTS api_events (
  id TEXT PRIMARY KEY,
  route TEXT NOT NULL,
  ecosystem TEXT,
  package_name TEXT,
  payment_status TEXT NOT NULL,
  amount_usd TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_api_events_created_at ON api_events(created_at DESC);
