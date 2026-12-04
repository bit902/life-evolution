CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS user_data (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS auth_attempts (
  attempt_key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  window_started_at INTEGER NOT NULL,
  locked_until INTEGER NOT NULL DEFAULT 0
);

-- Dedicated, revocable bearer-key channel for AI-assisted food logging.
CREATE TABLE IF NOT EXISTS food_integrations (
  token_hash TEXT PRIMARY KEY,
  integration_id TEXT NOT NULL,
  scope TEXT NOT NULL CHECK(scope IN ('device', 'writer')),
  created_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS food_integrations_group_idx ON food_integrations(integration_id);
CREATE TABLE IF NOT EXISTS food_inbox (
  id TEXT PRIMARY KEY,
  integration_id TEXT NOT NULL REFERENCES food_integrations(integration_id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  consumed_at INTEGER,
  UNIQUE(integration_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS food_inbox_pending_idx ON food_inbox(integration_id, consumed_at, created_at);
