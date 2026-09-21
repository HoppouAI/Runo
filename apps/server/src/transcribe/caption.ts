import { z } from "zod";
import { generateJson } from "../gemini/client";

export const CaptionAnswer = z.object({ caption: z.string() });

const captionSchema = {
  type: "object",
  properties: {
    caption: {
      type: "string",
      description: "The style description, two to four sentences of flowing prose, 50 to 110 words, no line breaks, no lists, no quotes.",
    },
  },
  required: ["caption"],
};

const captionSystem = `You listen to a recording and write the style description that a text to music model is trained on. Your answer becomes the only description of the sound that the generator ever sees, so every word has to describe something audible in the recording you were given.

What the description contains, in roughly this order
- Genre and sub genre, plus one or two mood words that fit what you hear (melancholic, triumphant, hazy, playful, menacing).
- The instruments you can actually pick out and how they are played (fingerpicked nylon guitar, saturated 808 bass, brushed snare, arpeggiated analog synth, sustained cello, four on the floor kick).
- The vocal: gender or type, timbre, accent when it is obvious, language when it is not English, and delivery (breathy female vocal, gravelly baritone, rapid double time rap, layered harmonies, auto tuned lead). Leave this out entirely when nothing is sung.
- Production and era feel (lo-fi tape hiss, polished modern pop mix, 80s gated reverb, live room recording, wide stereo pads, warm analog saturation).
- Energy and arc across the track (builds from a sparse intro into a wide anthemic chorus, stays minimal and intimate throughout, drops into a half time breakdown before the final chorus).

Rules
- Describe this recording, not the genre in general. If the drums drop out for the bridge, if a guitar solo takes the third chorus, if the outro is just voice and piano, say so.
- No artist names, band names, song titles, album names or "in the style of X", even when you recognize the song. Translate what you recognize into the sonic traits it implies.
- No numeric BPM, no musical key, no duration, no time signature, no section tags in square brackets. Describe tempo with words (slow, mid tempo, driving, breakneck) if at all.
- Never quote, paraphrase or summarise the lyrics. The words are handled elsewhere. Use them only to judge mood and delivery.
- When the track has no sung, rapped or spoken words, say plainly that it is instrumental and never invent a singer. Wordless humming, oohs and chopped vocal samples are an instrumental texture, describe them as an instrument.
- Write concrete, audible detail. Prefer "a warm upright bass walks under brushed drums" over "a beautiful soulful vibe". Avoid empty adjectives (amazing, epic, beautiful, perfect) and avoid marketing language.
- Plain prose only. No bullet points, no headers, no hashtags, no line breaks, no quotation marks. Two to four sentences, 50 to 110 words total.
- Write in English, and name the language the vocal is sung in when it is not English.

Respond only with JSON that matches the provided schema. No markdown, no code fences, no explanation.`;

export type DescribeInput = {
  apiKey: string;
  audio: Buffer;
  mimeType?: string;
  hints?: { title?: string; duration?: number; lyrics?: string };
  signal?: AbortSignal;
};

function describeUser(hints: DescribeInput["hints"] = {}) {
  const lines = ["Listen to this recording and write its style description."];
  if (hints.title) lines.push(`The file is named "${hints.title}". Use it only as a hint about the genre, never name it in the description.`);
  if (hints.duration) lines.push(`The recording is about ${Math.round(hints.duration)} seconds long, so describe how it changes across that time.`);
  if (hints.lyrics?.trim()) lines.push("The track has words, so describe the lead vocal that carries them.");
  return lines.join("\n");
}

export async function describeAudio({ apiKey, audio, mimeType = "audio/mp3", hints = {}, signal }: DescribeInput) {
  const parts = [{ inlineData: { mimeType, data: audio.toString("base64") } }, { text: describeUser(hints) }];
  const { data, model } = await generateJson({ apiKey, system: captionSystem, parts, schema: captionSchema, signal, temperature: 0.7 }, CaptionAnswer);
  const caption = data.caption.replace(/\s+/g, " ").replace(/^["'\s]+|["'\s]+$/g, "").trim();
  return { caption: caption.slice(0, 2000), model };
}
