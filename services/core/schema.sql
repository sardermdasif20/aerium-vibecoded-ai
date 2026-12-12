PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS records (
  namespace TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL,
  revision INTEGER NOT NULL, updated_at TEXT NOT NULL,
  PRIMARY KEY (namespace,key)
);
CREATE TABLE IF NOT EXISTS history (
  id INTEGER PRIMARY KEY, namespace TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL,
  revision INTEGER NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS history_lookup ON history(namespace,key,id DESC);
PRAGMA user_version = 1;
