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

type ChatOptions = {
  endpoint: string;
  apiKey: string;
  model: string;
  system: string;
  user: string;
  schema: unknown;
  temperature: number;
  maxTokens: number;
  thinkingOff?: boolean;
  effort?: "low" | "medium" | "high";
  signal?: AbortSignal;
};

type ChatAttempt = { text: string; json: boolean } | { error: AssistError; retry: boolean };

type ChatPlan = { maxTokens: number; hints: boolean; schemaHint: boolean };

export async function remoteChatJson(options: ChatOptions): Promise<string> {
  const baseTokens = options.maxTokens;
  const plans: ChatPlan[] = [
    { maxTokens: baseTokens, hints: true, schemaHint: true },
    { maxTokens: baseTokens * 2, hints: true, schemaHint: true },
    { maxTokens: baseTokens * 4, hints: false, schemaHint: false },
  ];
  let lastError: AssistError = new AssistError("The server returned an empty answer, try again or pick a model that thinks less");
  let candidate: string | null = null;
  for (const plan of plans) {
    const result = await chatOnce(options, plan);
    if ("text" in result) {
      if (result.json) return result.text;
      candidate = candidate ?? result.text;
      continue;
    }
    if (!result.retry) throw result.error;
    lastError = result.error;
  }
  if (candidate) return candidate;
  throw lastError;
}

async function chatOnce(options: ChatOptions, plan: ChatPlan): Promise<ChatAttempt> {
  const body: Record<string, unknown> = {
    model: options.model,
    messages: [
      { role: "system", content: `${options.system}\n\n${jsonInstruction(options.schema)}` },
      { role: "user", content: options.user },
    ],
    temperature: options.temperature,
    max_tokens: plan.maxTokens,
  };
  if (plan.schemaHint) body.response_format = { type: "json_schema", json_schema: { name: "answer", schema: options.schema } };
  if (plan.hints && options.thinkingOff !== false) {
    body.reasoning_effort = "none";
    body.chat_template_kwargs = { enable_thinking: false };
  } else if (plan.hints && options.effort) body.reasoning_effort = options.effort;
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
    return { error: new AssistError(`Could not reach the server at ${options.endpoint.trim()}`), retry: false };
  }
  const data = (await res.json().catch(() => ({}))) as ChatResponse;
  if (!res.ok) return { error: new AssistError(describe(res.status, data.error?.message)), retry: res.status >= 500 || res.status === 400 || res.status === 422 };
  const raw = data.choices?.[0]?.message?.content ?? "";
  const marker = raw.lastIndexOf("</think>");
  const content = (marker >= 0 ? raw.slice(marker + 8) : raw).trim();
  if (!content) return { error: new AssistError("The server returned an empty answer, try again or pick a model that thinks less"), retry: true };
  return { text: content, json: content.startsWith("{") || content.startsWith("```") };
}

function jsonInstruction(schema: unknown) {
  const shape = (schema ?? {}) as { properties?: Record<string, { description?: string }> };
  const entries = Object.entries(shape.properties ?? {});
  if (entries.length === 0) return "";
  const lines = entries.map(([key, value]) => `- ${key}: ${(value.description ?? "a string").trim()}`);
  return `Answer with one JSON object and nothing else. No markdown, no code fences and no text outside the JSON. It has exactly these keys:\n${lines.join("\n")}`;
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