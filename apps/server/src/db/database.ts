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
