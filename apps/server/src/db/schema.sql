CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS songs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  lyrics TEXT NOT NULL DEFAULT '',
  instrumental INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL,
  task_type TEXT NOT NULL,
  status TEXT NOT NULL,
  error TEXT NOT NULL DEFAULT '',
  parent_id TEXT,
  track TEXT NOT NULL DEFAULT '',
  workspace_id TEXT NOT NULL,
  voice_id TEXT,
  model_tier TEXT,
  model_name TEXT NOT NULL DEFAULT '',
  duration REAL NOT NULL DEFAULT 0,
  bpm INTEGER NOT NULL DEFAULT 0,
  keyscale TEXT NOT NULL DEFAULT '',
  timesignature TEXT NOT NULL DEFAULT '',
  vocal_language TEXT NOT NULL DEFAULT '',
  seed INTEGER NOT NULL DEFAULT -1,
  liked INTEGER NOT NULL DEFAULT 0,
  disliked INTEGER NOT NULL DEFAULT 0,
  play_count INTEGER NOT NULL DEFAULT 0,
  has_latent INTEGER NOT NULL DEFAULT 0,
  art_seed TEXT NOT NULL,
  request_json TEXT NOT NULL DEFAULT '{}',
  job_id TEXT,
  created_at TEXT NOT NULL,
  deleted_at TEXT,
  search_title TEXT NOT NULL DEFAULT '',
  search_body TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS songs_workspace_idx ON songs(workspace_id, created_at);
CREATE INDEX IF NOT EXISTS songs_parent_idx ON songs(parent_id);
CREATE INDEX IF NOT EXISTS songs_job_idx ON songs(job_id);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  stage TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS playlists (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS playlist_songs (
  playlist_id TEXT NOT NULL,
  song_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY (playlist_id, song_id)
);
CREATE INDEX IF NOT EXISTS playlist_songs_pos_idx ON playlist_songs(playlist_id, position);

CREATE TABLE IF NOT EXISTS voices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source_song_id TEXT,
  upload_id TEXT,
  description TEXT NOT NULL DEFAULT '',
  art_seed TEXT NOT NULL DEFAULT '',
  favorite INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS saved_lyrics (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS saved_styles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS loras (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  favorite INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  duration REAL NOT NULL DEFAULT 0,
  has_latent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  discord_id TEXT UNIQUE,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  avatar TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user',
  prefs_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  last_seen_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  user_agent TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

INSERT OR IGNORE INTO users (id, username, display_name, role, created_at)
VALUES ('local', 'local', 'You', 'staff', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

INSERT OR IGNORE INTO workspaces (id, name, archived, created_at)
VALUES ('default', 'My Workspace', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

CREATE TABLE IF NOT EXISTS incidents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  source TEXT NOT NULL,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS incidents_at_idx ON incidents(at);

CREATE TABLE IF NOT EXISTS score_revisions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'local',
  root_id TEXT NOT NULL,
  base_id TEXT NOT NULL,
  feedback TEXT NOT NULL,
  proposal_json TEXT NOT NULL,
  model TEXT NOT NULL DEFAULT '',
  song_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS score_revisions_root_idx ON score_revisions(user_id, root_id, created_at);
CREATE INDEX IF NOT EXISTS score_revisions_song_idx ON score_revisions(song_id);
