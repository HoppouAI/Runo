import type { ZodType } from "zod";
import { geminiTranscribeDefaults } from "@runo/shared";

export class GeminiError extends Error {}

export type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } };

export type GenerateInput = {
  apiKey: string;
  system: string;
  parts: GeminiPart[];
  schema: unknown;
  signal?: AbortSignal;
  temperature?: number;
  models?: string[];
};

type Candidate = { content?: { parts?: { text?: string }[] }; finishReason?: string };
type Response = { candidates?: Candidate[]; promptFeedback?: { blockReason?: string }; error?: { message?: string; status?: string } };

const waits = [3000, 8000];

export async function generateJson<T>({ apiKey, system, parts, schema, signal, temperature, models = geminiTranscribeDefaults }: GenerateInput, shape: ZodType<T>): Promise<{ data: T; model: string }> {
  if (!apiKey) throw new GeminiError("Add a Gemini API key in Settings first");
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts }],
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema, ...(temperature === undefined ? {} : { temperature }) },
  });
  let lastError = new GeminiError("Gemini is having trouble right now, try again later");
  for (const [index, model] of models.entries()) {
    const fallback = index < models.length - 1;
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body,
        signal,
      });
      const data = (await res.json().catch(() => ({}))) as Response;
      if (res.ok) return { data: parseAnswer(data, shape), model };
      console.error(`gemini ${model} ${res.status}: ${JSON.stringify(data.error ?? data).slice(0, 600)}`);
      lastError = new GeminiError(describeHttpError(res.status, data, model));
      const busy = res.status === 503 || res.status === 429;
      if (!busy && res.status !== 404) throw lastError;
      if (res.status === 404 || (res.status === 429 && fallback) || attempt >= waits.length) break;
      await new Promise((r) => setTimeout(r, waits[attempt]));
    }
  }
  throw lastError;
}

function parseAnswer<T>(data: Response, shape: ZodType<T>): T {
  if (data.promptFeedback?.blockReason) throw new GeminiError(`Gemini refused the request (${data.promptFeedback.blockReason})`);
  const candidate = data.candidates?.[0];
  const text = candidate?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!text) throw new GeminiError(candidate?.finishReason ? `Gemini stopped early (${candidate.finishReason})` : "Gemini returned an empty answer");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new GeminiError("Gemini answered with something that is not JSON");
  }
  const result = shape.safeParse(parsed);
  if (!result.success) throw new GeminiError("Gemini answered in an unexpected shape");
  return result.data;
}

function describeHttpError(status: number, data: Response, model: string) {
  const detail = data.error?.message?.split("\n")[0] ?? "";
  if (status === 400 && /api key/i.test(detail)) return "The Gemini API key was rejected, check it in Settings";
  if (status === 401 || status === 403) return "The Gemini API key is not allowed to use this model";
  if (status === 404) return `Gemini has no model called ${model}, check the model names in Settings`;
  if (status === 429) return "Gemini rate limit reached, try again in a minute";
  if (status >= 500) return "Gemini is having trouble right now, try again later";
  return detail ? `Gemini error ${status}: ${detail}` : `Gemini error ${status}`;
}
