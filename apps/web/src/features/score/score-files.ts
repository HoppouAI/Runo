type Abcjs = typeof import("abcjs");

let loading: Promise<Abcjs> | null = null;

export function loadAbcjs() {
  loading ??= import("abcjs").then((mod) => ((mod as unknown as { default?: Abcjs }).default ?? mod) as Abcjs);
  return loading;
}

const safe = (name: string) => name.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim() || "score";

function save(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadAbc(title: string, abc: string) {
  save(`${safe(title)}.abc`, new Blob([abc.endsWith("\n") ? abc : `${abc}\n`], { type: "text/vnd.abc" }));
}

export async function downloadMidi(title: string, abc: string) {
  const abcjs = await loadAbcjs();
  const out: unknown = abcjs.synth.getMidiFile(abc, { midiOutputType: "binary", chordsOff: false });
  const bytes = (Array.isArray(out) ? out[0] : out) as Uint8Array | undefined;
  if (!bytes || !bytes.length) throw new Error("The score has no notes to turn into MIDI");
  save(`${safe(title)}.mid`, new Blob([new Uint8Array(bytes)], { type: "audio/midi" }));
}

export async function readAbcFile(file: File) {
  if (file.size > 400_000) throw new Error("That file is too big to be an ABC score");
  const text = await file.text();
  if (!/^K:/m.test(text)) throw new Error("That file does not look like an ABC score, it has no K: key line");
  return text.replace(/\r\n?/g, "\n").trim();
}
