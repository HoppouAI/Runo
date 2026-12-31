import { useState } from "react";
import { AudioLines, Drum, MicVocal, Piano, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { closeMidiDialog, makeMidiTracks, useMidiDialog, useMidiSetup } from "./make-midi";
import { guessKind, type MidiKind } from "./midi-tracks";
import { MuteOriginal } from "./mute-original";
import { useClips, type Clips } from "./remake";

const kinds: { value: MidiKind; title: string; body: string; icon: LucideIcon }[] = [
  { value: "notes", title: "One instrument", body: "Piano, guitar, bass, synth. Chords work too.", icon: Piano },
  { value: "voice", title: "A voice", body: "One singer, or anything that plays a single melody.", icon: MicVocal },
  { value: "drums", title: "Drums", body: "Every hit lands on a drum kit you can change.", icon: Drum },
  { value: "mix", title: "A full mix", body: "Sorted into one track per instrument, plus drums.", icon: AudioLines },
];

function KindPicker({ value, onChange }: { value: MidiKind; onChange: (kind: MidiKind) => void }) {
  return (
    <div role="radiogroup" aria-label="What is on this track" className="grid grid-cols-2 gap-2 max-sm:grid-cols-1">
      {kinds.map(({ value: kind, title, body, icon: Icon }) => {
        const on = kind === value;
        return (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(kind)}
            className={cn("flex items-start gap-3 rounded-xl p-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-foreground-primary", on ? "bg-background-glass-dense ring-1 ring-foreground-primary/60" : "bg-background-fog-thin hover:bg-background-glass-thick")}
          >
            <Icon size={18} className={cn("mt-0.5 shrink-0", on ? "text-accent-brand" : "text-foreground-tertiary")} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-medium">{title}</span>
              <span className="text-xs leading-relaxed text-foreground-tertiary">{body}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function MidiForm({ clips }: { clips: Clips }) {
  const { track, alone, title } = useClips(clips);
  const { data: setup } = useMidiSetup();
  const [kind, setKind] = useState<MidiKind>(() => guessKind(track?.name ?? "", alone && clips.ids.length === 1));
  const [mute, setMute] = useState(alone);
  const listens = kind !== "voice";
  const blocked = listens && !!setup && !(setup.installed && setup.engine);
  const start = () => {
    closeMidiDialog();
    void makeMidiTracks(clips, kind, mute);
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && closeMidiDialog()}
      title="Turn Into MIDI"
      description={title}
      className="max-h-[90dvh] max-w-xl"
      footer={
        <>
          <Button variant="tertiary" onClick={closeMidiDialog}>
            Cancel
          </Button>
          <Button variant="aura" onClick={start} disabled={blocked || !track}>
            Make Notes
          </Button>
        </>
      }
    >
      <div className="-mx-1 flex min-h-0 flex-col gap-4 overflow-y-auto px-1 pt-1">
        <KindPicker value={kind} onChange={setKind} />
        {blocked && (
          <p role="status" className="px-1 text-xs leading-relaxed text-accent-error">
            {setup.installed ? "The engine is not running, or too old for this. Run Setup again to update it." : "The note listener is not installed. Staff can download it in Settings, under Stem splitting."}
          </p>
        )}
        <MuteOriginal alone={alone} hint="Then you only hear the notes. Unmute it any time to compare." checked={mute} onChange={setMute} />
        <p className="px-1 text-xs leading-relaxed text-foreground-tertiary">
          {kind === "mix" ? "Splitting the song into stems first and turning each one into MIDI usually comes out cleaner. " : ""}
          Notes keep the timing they were played with. To put them on the grid, right click the new clip and pick Quantize.
        </p>
      </div>
    </Dialog>
  );
}

export function StudioMidiDialog() {
  const clips = useMidiDialog();
  return clips.ids.length > 0 ? <MidiForm key={clips.ids.join()} clips={clips} /> : null;
}
