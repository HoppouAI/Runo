import { z } from "zod";
import { generateJson } from "../gemini/client";
import { flashStyleRules } from "../assist/prompts-flash";

export const CaptionAnswer = z.object({ caption: z.string() });

const captionSchema = {
  type: "object",
  properties: {
    caption: {
      type: "string",
      description: "The style description, one paragraph of four to six sentences, 70 to 140 words, that walks through the recording from start to finish. No line breaks, no lists.",
    },
  },
  required: ["caption"],
};

const captionSystem = `You listen to a recording and write the style description that a text to music model is trained on. Your answer becomes the only description of the sound that the generator ever sees, so every word has to describe something audible in the recording you were given.

What the description looks like
${flashStyleRules}

Rules
- Describe this recording, not the genre in general. If the drums drop out for the verses, if a guitar solo takes the third chorus, if the outro is just voice and piano, say so in the order it happens.
- Tempo and key come only from the measurements in the prompt, use exactly those. Never estimate a BPM or a key yourself, guesses by ear are often wrong. When the prompt gives no measured tempo, describe the tempo in words (slow, mid tempo, driving, fast) instead of a number, and when it gives no measured key, leave the key out of the first sentence.
- When you recognize the song, still never name it, the artist or the album. Translate what you recognize into the sonic traits it implies.
- Never quote, paraphrase or summarise the lyrics. The words are handled elsewhere. Use them only to judge mood, delivery and structure.
- When the track has no sung, rapped or spoken words, say plainly that it is instrumental and never invent a singer. Wordless humming, oohs and chopped vocal samples are an instrumental texture, describe them as an instrument.

Respond only with JSON that matches the provided schema. No markdown, no code fences, no explanation.`;

export type DescribeInput = {
  apiKey: string;
  audio: Buffer;
  mimeType?: string;
  hints?: { title?: string; duration?: number; lyrics?: string; bpm?: number; keyscale?: string };
  signal?: AbortSignal;
};

function describeUser(hints: DescribeInput["hints"] = {}) {
  const lines = ["Listen to this recording and write its style description."];
  if (hints.title) lines.push(`The file is named "${hints.title}". Use it only as a hint about the genre, never name it in the description.`);
  if (hints.duration) lines.push(`The recording is about ${Math.round(hints.duration)} seconds long, so describe how it changes across that time.`);
  if (hints.bpm && hints.bpm > 0) lines.push(`Measured tempo: ${hints.bpm} BPM.`);
  if (hints.keyscale?.trim()) lines.push(`Measured key: ${hints.keyscale.trim()}. Write it in words, like C-sharp minor or B-flat major.`);
  if (hints.lyrics?.trim()) lines.push("The track has words, so describe the lead vocal that carries them.");
  return lines.join("\n");
}

export async function describeAudio({ apiKey, audio, mimeType = "audio/mp3", hints = {}, signal }: DescribeInput) {
  const parts = [{ inlineData: { mimeType, data: audio.toString("base64") } }, { text: describeUser(hints) }];
  const { data, model } = await generateJson({ apiKey, system: captionSystem, parts, schema: captionSchema, signal, temperature: 0.7 }, CaptionAnswer);
  const caption = data.caption.replace(/\s+/g, " ").replace(/^["'\s]+|["'\s]+$/g, "").trim();
  return { caption: caption.slice(0, 2000), model };
}
