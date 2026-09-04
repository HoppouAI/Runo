import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export type Db = DatabaseSync;
export type Row = Record<string, string | number | bigint | null | Uint8Array>;

const migrations: string[] = [];

export function openDatabase(file: string): Db {
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA busy_timeout = 5000");
  db.exec(readFileSync(resolve(import.meta.dirname, "schema.sql"), "utf8"));
  const current = Number((db.prepare("PRAGMA user_version").get() as Row).user_version ?? 0);
  migrations.slice(current).forEach((sql, i) => {
    db.exec(sql);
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
