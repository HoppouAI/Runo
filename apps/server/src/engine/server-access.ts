import { EngineError, UnreachableError } from "./client";

export type ServerAccess = { name: string; url: string; key: string };

export async function askServer(to: ServerAccess, method: string, path: string, body?: string | Buffer | null, signal?: AbortSignal): Promise<Response> {
  if (!to.url) throw new UnreachableError(`${to.name} is turned off`);
  let res: Response;
  try {
    res = await fetch(`${to.url}${path}`, { method, headers: { authorization: `Bearer ${to.key}`, ...(typeof body === "string" ? { "content-type": "application/json" } : body ? { "content-type": "application/octet-stream" } : {}) }, body: (body ?? undefined) as RequestInit["body"], signal });
  } catch (err) {
    if (signal?.aborted) throw new Error("Cancelled");
    throw new UnreachableError(`Could not reach ${to.name}: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (res.ok) return res;
  const problem = ((await res.json().catch(() => ({}))) as { error?: string }).error;
  throw new EngineError(problem ?? `${to.name} answered ${res.status}`, res.status);
}
