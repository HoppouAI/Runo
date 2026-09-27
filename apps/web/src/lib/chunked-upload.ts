import { api, ApiError, authLostEvent } from "./api";

export type Transfer = { ratio: number; eta: number | null };

class OffsetMismatch extends Error {
  constructor(readonly received: number) {
    super("out of order part");
  }
}

function putPart(id: string, offset: number, part: Blob, onLoaded: (bytes: number) => void) {
  return new Promise<number>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `/api/chunks/${id}?offset=${offset}`);
    xhr.setRequestHeader("content-type", "application/octet-stream");
    xhr.upload.onprogress = (e) => onLoaded(e.loaded);
    xhr.onerror = () => reject(new ApiError(0, "The upload lost its connection"));
    xhr.onload = () => {
      if (xhr.status === 401) window.dispatchEvent(new Event(authLostEvent));
      let data: { error?: string; received?: number } = {};
      try {
        data = JSON.parse(xhr.responseText) as typeof data;
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300 && typeof data.received === "number") resolve(data.received);
      else if (xhr.status === 409 && typeof data.received === "number") reject(new OffsetMismatch(data.received));
      else reject(new ApiError(xhr.status, data.error ?? (xhr.status === 413 ? "That part was too big for the server" : xhr.statusText || "The upload failed")));
    };
    xhr.send(part);
  });
}

const retryable = (err: unknown) => err instanceof ApiError && (err.status === 0 || err.status === 408 || err.status === 429 || err.status >= 500);

export async function uploadChunked(file: Blob, name: string, onProgress?: (t: Transfer) => void) {
  const { id, chunkSize } = await api.post<{ id: string; chunkSize: number }>("/chunks", { name, size: file.size });
  const started = performance.now();
  let speed = 0;
  const report = (sent: number) => {
    const secs = (performance.now() - started) / 1000;
    if (secs > 0.3) speed = speed ? speed * 0.7 + (sent / secs) * 0.3 : sent / secs;
    onProgress?.({ ratio: Math.min(1, sent / file.size), eta: speed > 0 && secs > 1 ? (file.size - sent) / speed : null });
  };
  let offset = 0;
  let failures = 0;
  try {
    while (offset < file.size) {
      const end = Math.min(file.size, offset + chunkSize);
      try {
        const at = offset;
        offset = await putPart(id, at, file.slice(at, end), (loaded) => report(at + loaded));
        failures = 0;
      } catch (err) {
        if (err instanceof OffsetMismatch) {
          offset = err.received;
          continue;
        }
        if (!retryable(err) || ++failures > 4) throw err;
        await new Promise((r) => setTimeout(r, 1000 * failures));
      }
    }
  } catch (err) {
    void api.del(`/chunks/${id}`).catch(() => undefined);
    throw err;
  }
  report(file.size);
  return id;
}
