const sectionHeader =
  /^\[\s*(?:(?:final|last|guitar|piano|sax|saxophone|synth|bass|drum|drums|violin|trumpet|flute|organ|keys|string|strings|horn|dance)\s+)?(?:intro|verse|pre[- ]?chorus|chorus|post[- ]?chorus|pre[- ]?hook|hook|refrain|bridge|breakdown|drop|build(?:[- ]?up)?|interlude|instrumental(?:\s+break)?|break|solo|outro|coda|skit|spoken(?:\s+word)?|rap|ending|end|fade(?:\s+out)?|part|section)\b(?:\s*\d+)?\s*(?:[:(-].*|with\s.*)?\]$/i;

const bracketLine = (line: string) => /^\[[^\]\n]*\]$/.test(line.trim());

export const isSectionHeader = (line: string) => sectionHeader.test(line.trim());

export function isCueLine(line: string) {
  const text = line.trim();
  if (!bracketLine(text) || sectionHeader.test(text)) return false;
  const inner = text.slice(1, -1).trim();
  return /^\p{Ll}/u.test(inner) || inner.split(/\s+/).length >= 5;
}

export const inlineCues = (line: string) => (bracketLine(line) ? "" : (line.match(/\[[^\]\n]*\]/g) ?? []).join(" "));

export const withoutInlineCues = (line: string) => (bracketLine(line) ? line : line.replace(/\s*\[[^\]\n]*\]/g, "").trimEnd());

export function stripLyricCues(lyrics: string) {
  return lyrics
    .split("\n")
    .filter((line) => !isCueLine(line))
    .map((line) => {
      const bare = withoutInlineCues(line);
      return bare.trim() || !line.trim() ? bare : null;
    })
    .filter((line): line is string => line !== null)
    .join("\n");
}

export function withoutLyricCues<T>(request: T, fields: readonly string[]): T {
  if (Array.isArray(request)) return request.map((r) => withoutLyricCues(r, fields)) as T;
  if (!request || typeof request !== "object") return request;
  const out: Record<string, unknown> = { ...(request as Record<string, unknown>) };
  for (const key of fields) {
    const value = out[key];
    if (typeof value === "string") out[key] = stripLyricCues(value);
  }
  return out as T;
}
