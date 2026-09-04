import { z } from "zod";
import { systemPrompt, transcriptSchema, userPrompt } from "./prompt";

export const geminiModels = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash"];

const Transcript = z.object({
  song: z
    .object({
      recognized: z.boolean().default(false),
      title: z.string().default(""),
      artist: z.string().default(""),
    })
    .prefault({}),
  instrumental: z.boolean(),
  language: z.string().default(""),
  confidence: z.enum(["high", "medium", "low"]).default("medium"),
  sections: z
    .array(
      z.object({
        tag: z.string(),
        lines: z.array(z.string()).default([]),
      }),
    )
    .default([]),
});
export type Transcript = z.infer<typeof Transcript>;
export type TranscribeResult = Transcript & { model: string };

type Candidate = { content?: { parts?: { text?: string }[] }; finishReason?: string };
type Response = { candidates?: Candidate[]; promptFeedback?: { blockReason?: string }; error?: { message?: string; status?: string } };

export class GeminiError extends Error {}

export type TranscribeInput = {
  apiKey: string;
  audio: Buffer;
  mimeType?: string;
  hints?: { title?: string; duration?: number; caption?: string };
  signal?: AbortSignal;
};

export async function transcribeLyrics({ apiKey, audio, mimeType = "audio/mp3", hints = {}, signal }: TranscribeInput): Promise<TranscribeResult> {
  if (audio.length > 18 * 1024 * 1024) throw new GeminiError("The audio is too large to send inline");
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: "user", parts: [{ inlineData: { mimeType, data: audio.toString("base64") } }, { text: userPrompt(hints) }] }],
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: transcriptSchema },
  });
  const waits = [3000, 8000];
  let lastError = new GeminiError("Gemini is having trouble right now, try again later");
  for (const model of geminiModels) {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body,
        signal,
      });
      const data = (await res.json().catch(() => ({}))) as Response;
      if (res.ok) return { ...parseAnswer(data), model };
      console.error(`gemini ${model} ${res.status}: ${JSON.stringify(data.error ?? data).slice(0, 600)}`);
      lastError = new GeminiError(describeHttpError(res.status, data));
      const busy = res.status === 503 || res.status === 429;
      if (!busy && res.status !== 404) throw lastError;
      if (res.status === 404 || attempt >= waits.length) break;
      await new Promise((r) => setTimeout(r, waits[attempt]));
    }
  }
  throw lastError;
}

function parseAnswer(data: Response): Transcript {
  if (data.promptFeedback?.blockReason) throw new GeminiError(`Gemini refused the audio (${data.promptFeedback.blockReason})`);
  const candidate = data.candidates?.[0];
  const text = candidate?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!text) throw new GeminiError(candidate?.finishReason ? `Gemini stopped early (${candidate.finishReason})` : "Gemini returned an empty answer");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new GeminiError("Gemini answered with something that is not JSON");
  }
  const result = Transcript.safeParse(parsed);
  if (!result.success) throw new GeminiError("Gemini answered in an unexpected shape");
  return result.data;
}

function describeHttpError(status: number, data: Response) {
  const detail = data.error?.message?.split("\n")[0] ?? "";
  if (status === 400 && /api key/i.test(detail)) return "The Gemini API key was rejected, check it in Settings";
  if (status === 401 || status === 403) return "The Gemini API key is not allowed to use this model";
  if (status === 429) return "Gemini rate limit reached, try the upload again in a minute";
  if (status >= 500) return "Gemini is having trouble right now, try again later";
  return detail ? `Gemini error ${status}: ${detail}` : `Gemini error ${status}`;
}

export function formatLyrics(t: Transcript) {
  if (t.instrumental) return "[Instrumental]";
  const blocks = t.sections
    .map((s) => {
      const tag = s.tag.replace(/[[\]]/g, "").trim();
      const lines = s.lines.map((l) => l.trim()).filter(Boolean);
      if (!tag && lines.length === 0) return "";
      return [`[${tag || "Verse"}]`, ...lines].join("\n");
    })
    .filter(Boolean);
  return blocks.join("\n\n").slice(0, 7500);
}

export function hasWords(t: Transcript) {
  return !t.instrumental && t.sections.some((s) => s.lines.some((l) => l.trim()));
}
