import { AssistError } from "./common";

type ChatResponse = { choices?: { message?: { content?: string } }[]; error?: { message?: string } };
type ModelsResponse = { data?: { id?: string }[]; error?: { message?: string } };

export async function remoteModelList(endpoint: string, apiKey: string, signal?: AbortSignal): Promise<string[]> {
  let res: Response;
  try {
    res = await fetch(`${base(endpoint)}/models`, { headers: auth(apiKey), signal });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new AssistError(`Could not reach the server at ${endpoint.trim()}`);
  }
  const data = (await res.json().catch(() => ({}))) as ModelsResponse;
  if (!res.ok) throw new AssistError(describe(res.status, data.error?.message));
  return (data.data ?? [])
    .map((entry) => entry.id ?? "")
    .filter(Boolean)
    .slice(0, 200);
}

export async function remoteChatJson(options: {
  endpoint: string;
  apiKey: string;
  model: string;
  system: string;
  user: string;
  schema: unknown;
  temperature: number;
  maxTokens: number;
  thinkingOff?: boolean;
  signal?: AbortSignal;
}): Promise<string> {
  const body: Record<string, unknown> = {
    model: options.model,
    messages: [
      { role: "system", content: options.system },
      { role: "user", content: options.user },
    ],
    temperature: options.temperature,
    max_tokens: options.maxTokens,
    response_format: { type: "json_schema", json_schema: { name: "answer", schema: options.schema } },
  };
  if (options.thinkingOff !== false) body.chat_template_kwargs = { enable_thinking: false };
  let res: Response;
  try {
    res = await fetch(`${base(options.endpoint)}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...auth(options.apiKey) },
      body: JSON.stringify(body),
      signal: options.signal,
    });
  } catch (err) {
    if (options.signal?.aborted) throw err;
    throw new AssistError(`Could not reach the server at ${options.endpoint.trim()}`);
  }
  const data = (await res.json().catch(() => ({}))) as ChatResponse;
  if (!res.ok) throw new AssistError(describe(res.status, data.error?.message));
  const content = data.choices?.[0]?.message?.content ?? "";
  if (!content) throw new AssistError("The server returned an empty answer");
  return content;
}

function base(endpoint: string) {
  return endpoint.trim().replace(/\/+$/, "");
}

function auth(apiKey: string) {
  return apiKey.trim() ? { authorization: `Bearer ${apiKey.trim()}` } : {};
}

function describe(status: number, detail?: string) {
  const first = detail?.split("\n")[0] ?? "";
  if (status === 404) return "The server did not find the model or the endpoint, check the address and the model name";
  if (status === 401 || status === 403) return "The server rejected the API key";
  return first ? `The server answered with ${status}: ${first}` : `The server answered with ${status}`;
}