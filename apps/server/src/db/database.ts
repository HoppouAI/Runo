import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { backfillSearch } from "./search";

export type Db = DatabaseSync;
export type Row = Record<string, string | number | bigint | null | Uint8Array>;

function addColumn(db: Db, table: string, column: string, ddl: string) {
  const cols = (db.prepare(`PRAGMA table_info(${table})`).all() as Row[]).map((r) => String(r.name));
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}

const migrations: ((db: Db) => void)[] = [
  (db) => {
    addColumn(db, "voices", "description", "TEXT NOT NULL DEFAULT ''");
    addColumn(db, "voices", "art_seed", "TEXT NOT NULL DEFAULT ''");
  },
  (db) => addColumn(db, "voices", "favorite", "INTEGER NOT NULL DEFAULT 0"),
  (db) => addColumn(db, "songs", "track", "TEXT NOT NULL DEFAULT ''"),
  (db) => {
    addColumn(db, "songs", "search_title", "TEXT NOT NULL DEFAULT ''");
    addColumn(db, "songs", "search_body", "TEXT NOT NULL DEFAULT ''");
    backfillSearch(db);
  },
  (db) => {
    for (const table of ["songs", "jobs", "playlists", "voices", "saved_styles"]) addColumn(db, table, "user_id", "TEXT NOT NULL DEFAULT 'local'");
    db.exec(`
      CREATE TABLE workspaces_owned (
        user_id TEXT NOT NULL DEFAULT 'local',
        id TEXT NOT NULL,
        name TEXT NOT NULL,
        archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        PRIMARY KEY (user_id, id)
      );
      INSERT INTO workspaces_owned (user_id, id, name, archived, created_at) SELECT 'local', id, name, archived, created_at FROM workspaces;
      DROP TABLE workspaces;
      ALTER TABLE workspaces_owned RENAME TO workspaces;
      CREATE INDEX IF NOT EXISTS songs_user_idx ON songs(user_id, created_at);
      CREATE INDEX IF NOT EXISTS jobs_user_idx ON jobs(user_id, created_at);
      CREATE INDEX IF NOT EXISTS playlists_user_idx ON playlists(user_id);
      CREATE INDEX IF NOT EXISTS voices_user_idx ON voices(user_id);
      CREATE INDEX IF NOT EXISTS styles_user_idx ON saved_styles(user_id);
    `);
  },
  (db) =>
    db.exec(`
      CREATE TABLE IF NOT EXISTS song_shares (
        song_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token TEXT NOT NULL UNIQUE,
        allow_download INTEGER NOT NULL DEFAULT 1,
        allow_remix INTEGER NOT NULL DEFAULT 1,
        show_prompt INTEGER NOT NULL DEFAULT 1,
        show_origin INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
    `),
  (db) => {
    addColumn(db, "users", "nickname", "TEXT NOT NULL DEFAULT ''");
    addColumn(db, "users", "invite_id", "TEXT");
    addColumn(db, "users", "songs_used", "INTEGER NOT NULL DEFAULT 0");
    addColumn(db, "users", "guest_key_hash", "TEXT");
    db.exec(`
      CREATE TABLE IF NOT EXISTS invites (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        created_by TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        song_limit INTEGER NOT NULL,
        revoked INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS invites_creator_idx ON invites(created_by);
      CREATE INDEX IF NOT EXISTS users_invite_idx ON users(invite_id);
      CREATE UNIQUE INDEX IF NOT EXISTS users_guest_key_idx ON users(guest_key_hash) WHERE guest_key_hash IS NOT NULL;
    `);
  },
  (db) =>
    db.exec(`
      CREATE TABLE IF NOT EXISTS studio_projects (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL DEFAULT 'local',
        title TEXT NOT NULL,
        bpm REAL NOT NULL DEFAULT 120,
        track_count INTEGER NOT NULL DEFAULT 0,
        doc_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS studio_projects_user_idx ON studio_projects(user_id, updated_at);
      CREATE TABLE IF NOT EXISTS studio_assets (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL DEFAULT 'local',
        name TEXT NOT NULL,
        ext TEXT NOT NULL,
        bytes INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
    `),
  (db) =>
    db.exec(`
      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL DEFAULT 'local',
        title TEXT NOT NULL DEFAULT '',
        blocks_json TEXT NOT NULL DEFAULT '[]',
        pinned INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS notes_user_idx ON notes(user_id, updated_at);
    `),
  (db) => addColumn(db, "users", "promoted_at", "TEXT"),
  (db) =>
    db.exec(`
      CREATE TABLE IF NOT EXISTS connector_apps (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        redirects_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS connector_grants (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        app_id TEXT NOT NULL DEFAULT '',
        name TEXT NOT NULL,
        access TEXT NOT NULL,
        hint TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        last_used_at TEXT
      );
      CREATE INDEX IF NOT EXISTS connector_grants_user_idx ON connector_grants(user_id);
      CREATE TABLE IF NOT EXISTS connector_tokens (
        hash TEXT PRIMARY KEY,
        grant_id TEXT NOT NULL REFERENCES connector_grants(id) ON DELETE CASCADE,
        kind TEXT NOT NULL,
        expires_at INTEGER,
        spent_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS connector_tokens_grant_idx ON connector_tokens(grant_id);
    `),
  (db) => {
    addColumn(db, "studio_projects", "rev", "INTEGER NOT NULL DEFAULT 1");
    db.exec(`
      CREATE TABLE IF NOT EXISTS studio_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        source TEXT NOT NULL,
        label TEXT NOT NULL,
        before_doc BLOB NOT NULL,
        after_doc BLOB NOT NULL,
        undone INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS studio_history_project_idx ON studio_history(project_id, id);
    `);
  },
  (db) => addColumn(db, "loras", "family", "TEXT NOT NULL DEFAULT ''"),
  (db) =>
    db.exec(`
      CREATE TABLE IF NOT EXISTS studio_presets (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL DEFAULT 'local',
        name TEXT NOT NULL COLLATE NOCASE,
        blurb TEXT NOT NULL DEFAULT '',
        effects_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(user_id, name)
      );
    `),
  (db) =>
    db.exec(`
      CREATE TABLE IF NOT EXISTS voice_models (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL DEFAULT 'local',
        name TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        speakers_json TEXT NOT NULL DEFAULT '[]',
        indexed INTEGER NOT NULL DEFAULT 0,
        epoch INTEGER NOT NULL DEFAULT 0,
        step INTEGER NOT NULL DEFAULT 0,
        trained_on REAL NOT NULL DEFAULT 0,
        bytes INTEGER NOT NULL DEFAULT 0,
        favorite INTEGER NOT NULL DEFAULT 0,
        uses INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS voice_models_user_idx ON voice_models(user_id);
    `),
  (db) =>
    db.exec(`
      CREATE TABLE IF NOT EXISTS voice_trainings (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL DEFAULT 'local',
        status TEXT NOT NULL,
        request_json TEXT NOT NULL,
        state_json TEXT NOT NULL,
        voice_id TEXT,
        created_at TEXT NOT NULL,
        queued_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS voice_trainings_user_idx ON voice_trainings(user_id);
    `),
  (db) => db.exec("ALTER TABLE voice_models ADD COLUMN kind TEXT NOT NULL DEFAULT 'hsvc'"),
  (db) => {
    addColumn(db, "studio_projects", "deleted_at", "TEXT");
    addColumn(db, "studio_projects", "folder_id", "TEXT NOT NULL DEFAULT ''");
    addColumn(db, "studio_projects", "link_token", "TEXT");
    addColumn(db, "studio_projects", "link_rights", "TEXT NOT NULL DEFAULT '{}'");
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS studio_projects_link_idx ON studio_projects(link_token) WHERE link_token IS NOT NULL;
      CREATE TABLE IF NOT EXISTS studio_folders (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'folder',
        name TEXT NOT NULL,
        color TEXT NOT NULL,
        parent_id TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS studio_folders_user_idx ON studio_folders(user_id);
      CREATE TABLE IF NOT EXISTS studio_members (
        project_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        folder_id TEXT NOT NULL DEFAULT '',
        rights TEXT NOT NULL DEFAULT '{}',
        joined_at TEXT NOT NULL,
        PRIMARY KEY (project_id, user_id)
      );
      CREATE INDEX IF NOT EXISTS studio_members_user_idx ON studio_members(user_id);
      CREATE TABLE IF NOT EXISTS studio_shared_assets (
        project_id TEXT NOT NULL,
        asset_id TEXT NOT NULL,
        PRIMARY KEY (project_id, asset_id)
      );
      CREATE INDEX IF NOT EXISTS studio_shared_assets_asset_idx ON studio_shared_assets(asset_id);
    `);
  },
  (db) => {
    addColumn(db, "studio_presets", "category", "TEXT NOT NULL DEFAULT ''");
    addColumn(db, "studio_presets", "shared", "INTEGER NOT NULL DEFAULT 0");
  },
  (db) => {
    addColumn(db, "studio_presets", "link_token", "TEXT");
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS studio_presets_link_idx ON studio_presets(link_token) WHERE link_token IS NOT NULL;
      ALTER TABLE studio_presets DROP COLUMN shared;
    `);
  },
  (db) => {
    addColumn(db, "invites", "parts", "TEXT NOT NULL DEFAULT ''");
    addColumn(db, "invites", "deleted_at", "TEXT");
  },
  (db) => addColumn(db, "studio_assets", "song_id", "TEXT NOT NULL DEFAULT ''"),
  (db) => addColumn(db, "songs", "hidden", "INTEGER NOT NULL DEFAULT 0"),
];

export function openDatabase(file: string): Db {
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA busy_timeout = 5000");
  db.exec(readFileSync(resolve(import.meta.dirname, "schema.sql"), "utf8"));
  const current = Number((db.prepare("PRAGMA user_version").get() as Row).user_version ?? 0);
  migrations.slice(current).forEach((run, i) => {
    run(db);
    db.exec(`PRAGMA user_version = ${current + i + 1}`);
  });
  if (current < migrations.length) return db;
  db.exec(`PRAGMA user_version = ${migrations.length}`);
  return db;
}

export function nowIso() {
  return new Date().toISOString();
}

export function newId() {
  return crypto.randomUUID();
}

export function bool(v: unknown) {
  return v === 1 || v === 1n || v === true;
}

export function str(v: unknown) {
  return v == null ? "" : String(v);
}

export function num(v: unknown) {
  return typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : Number(v ?? 0);
}
