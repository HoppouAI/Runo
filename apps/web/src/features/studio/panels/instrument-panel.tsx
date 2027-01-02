import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, FileUp, Keyboard } from "lucide-react";
import { fontInstrument, museFont, museSounds, studioNoteNames, type StudioSoundFont, type StudioTrack } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { pickFiles, say } from "../actions";
import { cn } from "@/lib/cn";
import { filled } from "@/lib/color";
import { IconButton, Stepper } from "../controls";
import { listFonts, removeFont, uploadFont } from "../engine/font-library";
import { fontInfo, loadFont, useFonts } from "../engine/fonts";
import { instrumentById, instruments } from "../engine/instruments";
import { firstKey, isKit } from "../engine/kit-notes";
import { newEffect } from "../engine/effects";
import { player } from "../engine/player";
import { pluginCategory, pluginVoice, withVoice } from "../engine/plugins";
import { MidiInput, useMidiHint } from "../midi-menu";
import { minorish, scaleNotes } from "../model";
import { useStudio } from "../studio-store";
import { Browser } from "./browser";
import type { BrowserItem } from "./browser-card";
import { PianoKeys } from "./piano-keys";
import { usePluginItems } from "./plugin-items";
import { WindowButton } from "./plugin-parts";
import { useBox } from "./audio-editor";

const ownSounds = "Runo Sounds";
const numerals = ["I", "II", "III", "IV", "V", "VI", "VII"];

function ChordPads({ track, octave }: { track: StudioTrack; octave: number }) {
  const key = useStudio((s) => s.doc.key) ?? 0;
  const scale = useStudio((s) => s.doc.scale);
  const minor = minorish(scale);
  const steps = [...scaleNotes(0, minor ? "minor" : "major")].sort((a, b) => a - b);
  const degree = (n: number) => (steps[n % 7] ?? 0) + 12 * Math.floor(n / 7);
  const down = (n: number) => {
    const root = (octave + 1) * 12 + key;
    const pitches = [root + degree(n) - 12, root + degree(n), root + degree(n + 2), root + degree(n + 4)];
    for (const p of pitches) void player.noteOn(track.id, p, 0.65).catch(say);
    window.addEventListener("pointerup", () => pitches.forEach((p) => player.noteOff(track.id, p)), { once: true });
  };
  return (
    <div className="flex w-48 shrink-0 flex-col gap-2 max-md:h-52 max-md:w-full">
      <span className="text-[11px] text-foreground-tertiary">
        Chords in {studioNoteNames[key]} {minor ? "minor" : "major"}
      </span>
      <div className="grid flex-1 grid-cols-2 gap-1.5">
        {numerals.map((numeral, n) => {
          const third = degree(n + 2) - degree(n);
          const fifth = degree(n + 4) - degree(n);
          const quality = fifth === 6 ? "dim" : third === 3 ? "m" : "";
          return (
            <button key={numeral} type="button" onPointerDown={() => down(n)} className="flex touch-none items-center justify-between rounded-lg bg-background-tertiary px-3 text-sm font-semibold active:bg-foreground-primary active:text-ink-50">
              {studioNoteNames[(key + degree(n)) % 12]}
              {quality}
              <span className="text-[10px] font-normal text-foreground-tertiary">{third === 3 ? numeral.toLowerCase() : numeral}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function InstrumentPanel({ track }: { track: StudioTrack }) {
  const [browse, setBrowse] = useState(false);
  const [start, setStart] = useState("");
  const { typing, octave, set } = useStudio();
  const key = useStudio((s) => s.doc.key);
  const scale = useStudio((s) => s.doc.scale);
  const [ref, box] = useBox();
  const fonts = useFonts((s) => s.list);
  const failed = useFonts((s) => s.failed);
  const [loading, setLoading] = useState("");
  const midiHint = useMidiHint();
  useEffect(() => void listFonts().catch(say), []);
  const sounds = [
    ...museSounds.map((i) => ({ ...i, group: i.category, blurb: "MuseScore" })),
    ...instruments.map((i) => ({ ...i, group: ownSounds, blurb: i.category })),
    ...fonts.flatMap((f) => f.sounds.map((s) => ({ id: fontInstrument(f.id, s), name: s.name, category: f.name, group: f.name, blurb: f.name }))),
  ];
  const info = fontInfo(track.instrument, fonts);
  const voice = pluginVoice(track);
  const current = voice ? { id: voice.type, name: voice.name ?? "VST", category: pluginCategory } : info ? { id: track.instrument, name: info.name, category: info.category } : instrumentById(track.instrument);
  const siblings = info ? sounds.filter((s) => s.id.startsWith(`sf:${info.id}:`)) : instruments;
  const at = siblings.findIndex((s) => s.id === current.id);
  const octaves = Math.max(box.width < 400 ? 1 : 2, Math.min(5, Math.round(box.width / 330)));
  const kit = !voice && isKit(track.instrument);
  const first = firstKey(voice ? "" : track.instrument, octave);
  const tap = (id: string) => player.tap(track.id, firstKey(id, octave), 0.75, 0.5);
  const choose = ({ id, name }: { id: string; name: string }) => {
    useStudio.getState().editTrack(track.id, (t) => ({ ...withVoice(t, null), instrument: id, name: t.name === current.name || t.name === "Instrument" ? name : t.name }));
    const font = fontInfo(id, useFonts.getState().list);
    if (!font) return void tap(id).catch(say);
    setLoading(font.category);
    loadFont(font.key)
      .then(() => tap(id))
      .catch(say)
      .finally(() => setLoading(""));
  };
  const chooseVst = (type: string, name: string) => {
    useStudio.getState().editTrack(track.id, (t) => ({ ...withVoice(t, newEffect(type)), name: t.name === current.name || t.name === "Instrument" ? name : t.name }));
    void tap("").catch(say);
  };
  const vsts = usePluginItems(chooseVst, true);
  const step = (by: number) => choose(siblings[(at + by + siblings.length) % siblings.length] ?? current);
  const addFont = () =>
    pickFiles(".sf2", false, ([file]) => {
      if (!file) return;
      setLoading(file.name);
      uploadFont(file, (ratio) => setLoading(`${file.name}, ${Math.round(ratio * 100)}%`))
        .then((font) => {
          toast.success(`${font.name} is ready with ${font.sounds.length} ${font.sounds.length === 1 ? "sound" : "sounds"}`);
          setBrowse(true);
          setStart(font.name);
        })
        .catch(say)
        .finally(() => setLoading(""));
    });
  const drop = (font: StudioSoundFont) => void removeFont(font.id).then(() => toast.success(`${font.name} is gone`), say);
  const items: BrowserItem[] = [
    ...vsts.items,
    ...sounds.map((i) => ({ key: i.id, name: i.name, blurb: i.blurb, group: i.group, pick: () => choose(i) })),
    ...fonts.map((f) => ({ key: f.id, name: f.name, blurb: `${f.sounds.length} ${f.sounds.length === 1 ? "sound" : "sounds"}, ${Math.max(1, Math.round(f.bytes / 1e6))} MB`, group: "My SoundFonts", stay: f.name, pick: () => undefined, remove: () => drop(f) })),
  ];
  const problem = !voice && info && (failed[info.key] ?? (fonts.length > 0 && info.id !== museFont && !info.font ? "That SoundFont is missing" : ""));
  return (
    <div className="flex h-full min-w-0 gap-5 p-4 max-md:flex-col max-md:overflow-y-auto">
      <div className="scrollbar-hide flex w-52 shrink-0 flex-col gap-2.5 overflow-y-auto max-md:w-full max-md:overflow-visible">
        <span className={cn("truncate text-[11px]", problem ? "text-accent-error" : "text-foreground-tertiary")}>{loading ? `Loading ${loading}` : problem || current.category}</span>
        <div className="flex items-stretch gap-1">
          <button type="button" aria-label="Previous instrument" onClick={() => step(-1)} className="flex w-8 items-center justify-center rounded-lg bg-background-glass-thin hover:bg-background-glass-thick">
            <ChevronLeft size={16} />
          </button>
          <button type="button" onClick={() => setBrowse(true)} className="min-h-14 min-w-0 flex-1 rounded-lg px-2 text-sm leading-tight font-bold" style={filled(track.color)}>
            {current.name}
          </button>
          <button type="button" aria-label="Next instrument" onClick={() => step(1)} className="flex w-8 items-center justify-center rounded-lg bg-background-glass-thin hover:bg-background-glass-thick">
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="flex items-end gap-2">
          <Stepper label="Octave" className="flex-1" value={octave} min={0} max={7} step={1} format={String} onChange={(v) => set({ octave: Math.round(v) })} />
          <IconButton label="Play with the computer keyboard" keys="Ctrl+K" active={typing} onClick={() => set({ typing: !typing })}>
            <Keyboard size={17} />
          </IconButton>
        </div>
        <MidiInput className="h-8 w-full" />
        <button type="button" disabled={!!loading} onClick={addFont} className="flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-background-glass-thin text-xs font-medium hover:bg-background-glass-thick disabled:opacity-50">
          <FileUp size={14} /> Load SoundFont
        </button>
        {voice && <WindowButton trackId={track.id} effect={voice} />}
        <p className={cn("text-xs leading-relaxed text-foreground-tertiary", !voice && "max-md:hidden")}>{voice ? "This track plays a VST. Its knobs are also in Effects." : typing ? "The letter keys play notes. Z and X change the octave." : midiHint || "Record keeps what you play. Double click the timeline to draw notes."}</p>
      </div>
      <div ref={ref} className="min-w-0 flex-1 max-md:order-first max-md:h-40 max-md:flex-none">
        <PianoKeys trackId={track.id} from={Math.max(0, first - (octaves > 3 ? 12 : 0))} count={octaves * 12 + 1} typing={typing ? first : null} scale={key === null || kit ? null : scaleNotes(key, scale)} color={track.color} />
      </div>
      {!kit && <ChordPads track={track} octave={octave} />}
      <Browser
        open={browse}
        onClose={() => setBrowse(false)}
        title="Instruments"
        current={current.id}
        start={start}
        removes="SoundFont"
        groups={[...vsts.groups, ...new Set(sounds.map((i) => i.group)), ...(fonts.length > 0 ? ["My SoundFonts"] : [])]}
        items={items}
        action={
          <>
            {vsts.action}
            <button type="button" disabled={!!loading} onClick={addFont} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-background-glass-thick px-3.5 text-sm font-medium hover:bg-background-glass-dense disabled:opacity-50">
              <FileUp size={15} /> {loading ? "Loading" : "Load SoundFont"}
            </button>
          </>
        }
      />
    </div>
  );
}
