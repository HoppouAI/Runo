import type { Db, Row } from "./database";

export function searchNorm(text: string) {
  const flat = text
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  return flat ? ` ${flat} ` : "";
}

export function searchColumns(song: { title: string; caption: string; lyrics: string }) {
  return { search_title: searchNorm(song.title), search_body: searchNorm(`${song.caption}\n${song.lyrics}`) };
}

export function refreshSearch(db: Db, id: string) {
  const row = db.prepare("SELECT title, caption, lyrics FROM songs WHERE id = $id").get({ id }) as Row | undefined;
  if (!row) return;
  const cols = searchColumns({ title: String(row.title ?? ""), caption: String(row.caption ?? ""), lyrics: String(row.lyrics ?? "") });
  db.prepare("UPDATE songs SET search_title = $search_title, search_body = $search_body WHERE id = $id").run({ id, ...cols });
}

export function backfillSearch(db: Db) {
  const ids = (db.prepare("SELECT id FROM songs").all() as Row[]).map((r) => String(r.id));
  db.exec("BEGIN");
  try {
    for (const id of ids) refreshSearch(db, id);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function searchClauses(search: string, params: Record<string, string | number>) {
  const phrase = searchNorm(search).trim();
  if (!phrase) return null;
  const terms = [...new Set(phrase.split(" "))].slice(0, 8);
  const where: string[] = [];
  const inTitleWord: string[] = [];
  const inTitle: string[] = [];
  terms.forEach((term, i) => {
    params[`sAny${i}`] = `%${term}%`;
    params[`sWord${i}`] = `% ${term}%`;
    inTitle.push(`search_title LIKE $sAny${i}`);
    inTitleWord.push(`search_title LIKE $sWord${i}`);
    where.push(`(search_title LIKE $sAny${i} OR search_body LIKE $sWord${i})`);
  });
  const rankParams = { ...params, sExact: ` ${phrase} `, sPhrase: `% ${phrase}%` };
  const rank = `CASE
    WHEN search_title = $sExact THEN 0
    WHEN search_title LIKE $sPhrase THEN 1
    WHEN ${inTitleWord.join(" AND ")} THEN 2
    WHEN ${inTitle.join(" AND ")} THEN 3
    WHEN ${inTitle.join(" OR ")} THEN 4
    WHEN search_body LIKE $sPhrase THEN 5
    ELSE 6 END`;
  return { where, rank, rankParams };
}
