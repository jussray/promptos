-- Dedicated JPROMPTOS_ACCOUNTS database only. Never bind to analytics storage.
CREATE TABLE IF NOT EXISTS teaser_accounts (
  account_key TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS teaser_account_challenges (
  nonce_hash TEXT PRIMARY KEY,
  session_hash TEXT NOT NULL UNIQUE,
  used_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS teaser_account_sessions (
  session_hash TEXT PRIMARY KEY,
  account_key TEXT NOT NULL REFERENCES teaser_accounts(account_key),
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS teaser_account_sessions_account ON teaser_account_sessions(account_key);
