export type LyricsTranscript = {
  lyrics: string;
  instrumental: boolean;
  language: string;
  title: string;
  confidence: "high" | "medium" | "low";
  model: string;
};
