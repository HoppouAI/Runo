export type MultipartPart = {
  headers: Record<string, string>;
  contentType: string;
  name: string;
  body: Buffer;
};

function indexOf(buf: Buffer, needle: Buffer, from: number) {
  return buf.indexOf(needle, from);
}

export function boundaryFrom(contentType: string | null) {
  const match = /boundary="?([^";]+)"?/i.exec(contentType ?? "");
  return match?.[1] ?? "";
}

export function parseMultipart(body: Buffer, boundary: string): MultipartPart[] {
  const parts: MultipartPart[] = [];
  const delimiter = Buffer.from(`--${boundary}`);
  const crlf = Buffer.from("\r\n");
  const headerEnd = Buffer.from("\r\n\r\n");
  let cursor = indexOf(body, delimiter, 0);
  while (cursor !== -1) {
    cursor += delimiter.length;
    if (body[cursor] === 0x2d && body[cursor + 1] === 0x2d) break;
    if (body[cursor] === 0x0d && body[cursor + 1] === 0x0a) cursor += 2;
    const headEnd = indexOf(body, headerEnd, cursor);
    if (headEnd === -1) break;
    const headers: Record<string, string> = {};
    for (const line of body.subarray(cursor, headEnd).toString("utf8").split("\r\n")) {
      const idx = line.indexOf(":");
      if (idx > 0) headers[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim();
    }
    const bodyStart = headEnd + headerEnd.length;
    const next = indexOf(body, delimiter, bodyStart);
    if (next === -1) break;
    let bodyEnd = next;
    if (body[bodyEnd - 2] === crlf[0] && body[bodyEnd - 1] === crlf[1]) bodyEnd -= 2;
    const disposition = headers["content-disposition"] ?? "";
    const name = /name="([^"]*)"/.exec(disposition)?.[1] ?? "";
    parts.push({ headers, contentType: headers["content-type"] ?? "", name, body: body.subarray(bodyStart, bodyEnd) });
    cursor = next;
  }
  return parts;
}

export type TrackResult = { audio: Buffer; audioType: string; latent: Buffer | null };

export function pairTracks(parts: MultipartPart[]): TrackResult[] {
  const tracks: TrackResult[] = [];
  for (const part of parts) {
    if (part.contentType.startsWith("audio/")) {
      tracks.push({ audio: part.body, audioType: part.contentType, latent: null });
      continue;
    }
    if (part.name !== "latent") continue;
    const last = tracks.at(-1);
    if (last && !last.latent) last.latent = part.body;
    else tracks.push({ audio: Buffer.alloc(0), audioType: "", latent: part.body });
  }
  return tracks;
}
