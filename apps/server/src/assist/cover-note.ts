import { keepsLyricWords, type CoverGoal, type EnhanceRequest } from "@runo/shared";

const maxStyles = 1000;
const notePattern = /\s*Preserve the original song's recognizable [^.]*\./gi;

const endings: Record<CoverGoal, string> = {
  restyle: "while completely transforming the instrumentation",
  instruments: "while completely transforming the instrumentation",
  vocals: "while completely changing the singer",
  lyrics: "while singing completely new words",
};

const list = (items: string[]) => `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

export function withoutCoverNote(styles: string) {
  return styles.replace(notePattern, "").trim() || styles;
}

export function coverNote(input: EnhanceRequest) {
  const { source } = input;
  if (input.target !== "flash" || source?.mode !== "cover") return "";
  const written = input.lyrics.trim();
  const sung = !source.instrumental && !input.instrumental && written !== "[Instrumental]";
  const goal = sung ? (source.goal ?? "restyle") : "restyle";
  const sameWords = goal !== "lyrics" && (!written || keepsLyricWords(source.lyrics, written));
  const kept = [sung ? "vocal melody" : "melody"];
  if (sung && sameWords) kept.push("lyrics");
  kept.push("chord progression");
  if (goal === "vocals" || goal === "lyrics") kept.push("instrumentation");
  kept.push("emotional character");
  return `Preserve the original song's recognizable ${list(kept)} ${endings[goal]}.`;
}

export function withCoverNote(styles: string, note: string) {
  if (!note) return styles;
  const text = withoutCoverNote(styles);
  const room = maxStyles - note.length - 2;
  if (text.length <= room) return `${/[.!?]$/.test(text) ? text : `${text}.`} ${note}`;
  const cut = text.slice(0, room);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(", "));
  return `${(end > room / 2 ? cut.slice(0, end) : cut).trimEnd().replace(/[.,;]$/, "")}. ${note}`;
}
