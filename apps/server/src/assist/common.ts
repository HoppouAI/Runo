import type { ZodType } from "zod";

export class AssistError extends Error {}

export function tidyCaption(text: string) {
  return text.replace(/\s+/g, " ").replace(/^["'\s]+|["'\s]+$/g, "").trim();
}

export function styleHint(styles: string) {
  const first = tidyCaption(styles).split(/(?<=\.)\s/)[0] ?? "";
  return first.length > 160 ? `${first.slice(0, 157).trimEnd()}...` : first;
}

export function parseAnswer<T>(text: string, shape: ZodType<T>): T {
  const stripped = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripped);
  } catch {
    console.error(`model non json answer: ${stripped.slice(0, 500)}`);
    throw new AssistError("The model answered with something that is not JSON, try again");
  }
  const result = shape.safeParse(parsed);
  if (!result.success) {
    console.error(`model wrong shape answer: ${stripped.slice(0, 500)}`);
    throw new AssistError("The model answered in an unexpected shape, try again");
  }
  return result.data;
}

export function weakEnhance(styles: string, input: string) {
  const text = styles.trim();
  return text.split(/\s+/).filter(Boolean).length < 30 || text === input.trim();
}

export function weakLyrics(lyrics: string) {
  const lines = lyrics
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("["));
  return lines.length < 4;
}