import { useEffect, useState } from "react";
import { AudioLines, FolderOpen, Library, Waves, X } from "lucide-react";
import type { StudioMatchTune, StudioTrack } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Menu, type MenuItemSpec } from "@/components/ui/menu";
import { SwitchRow } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { LibraryPicker } from "@/features/create/library-picker";
import { MissingModels, useSeparator, useStemModels } from "@/features/stems/split-picker";
import { pickFiles, say } from "./actions";
import { IconButton } from "./controls";
import { closeMatch, matchEffects, recordingsOf, stopMatches, useMatch, useMatchSetup, type Reference } from "./match-effects";
import { remakeable } from "./remake";
import { openReverbDialog } from "./reverb-dialog";
import { useStudio } from "./studio-store";

const row = "flex h-12 w-full items-center gap-3 px-4 text-left text-sm font-medium outline-none hover:bg-background-glass-thick focus-visible:bg-background-glass-thick [&>svg]:size-4.5 [&>svg]:text-foreground-tertiary";
const plainName = (name: string) => name.replace(/\.[^.]+$/, "").trim() || "that file";
const vocalWords = /vocal|acapella|a cappella|voice|\bdry\b|stem/i;

const tuned = (tune: StudioMatchTune | null) => (tune?.use === "tune" ? ` and pitch correction at ${Math.round(tune.amount * 100)}%` : "");

type Pick = (reference: Reference, song: boolean) => void;

function PickReference({ trackId, onPick }: { trackId: string; onPick: Pick }) {
  const [browse, setBrowse] = useState(false);
  const tracks = (): MenuItemSpec[] => {
    const others = useStudio.getState().doc.tracks.filter((t) => t.id !== trackId && recordingsOf(t).length > 0);
    if (others.length === 0) return [{ label: "No other tracks with recordings", disabled: true, onClick: () => undefined }];
    return others.map((t) => ({ label: t.name, icon: <span className="block size-3.5 rounded-full" style={{ background: t.color }} />, onClick: () => onPick({ kind: "track", trackId: t.id, name: t.name }, false) }));
  };
  return (
    <section aria-label="Sound like" className="flex flex-col divide-y divide-border-primary overflow-hidden rounded-2xl bg-background-fog-thin">
      <Menu
        align="start"
        items={tracks}
        trigger={
          <button type="button" className={row}>
            <AudioLines /> A track in this project
          </button>
        }
      />
      <button type="button" onClick={() => setBrowse(true)} className={row}>
        <Library /> A song from your library
      </button>
      <button type="button" onClick={() => pickFiles("audio/*,.flac,.wav,.mp3,.ogg,.m4a", false, ([file]) => file && onPick({ kind: "file", file, name: plainName(file.name) }, !vocalWords.test(file.name)))} className={row}>
        <FolderOpen /> A file from this device
      </button>
      <LibraryPicker audioOnly open={browse} onOpenChange={setBrowse} onPick={(s) => onPick({ kind: "song", id: s.id, name: s.title }, !vocalWords.test(s.title))} title="Pick a song to sound like" />
    </section>
  );
}

function MatchForm({ track }: { track: StudioTrack }) {
  const setup = useMatchSetup();
  const separator = useSeparator();
  const { ready, fission, removes } = useStemModels();
  const canSplit = ready || !!fission?.small || !!fission?.large;
  const [reference, setReference] = useState<Reference | null>(null);
  const [song, setSong] = useState(false);
  const [tune, setTune] = useState(true);
  const [follow, setFollow] = useState(true);

  const start = async () => {
    if (!reference) return;
    closeMatch();
    const { selectTrack, set } = useStudio.getState();
    selectTrack(track.id);
    set({ bottom: "effects" });
    try {
      const result = await matchEffects(track.id, reference, { separator: song ? separator : null, tune, follow });
      if (result) toast.success(`${track.name} has the new effects${tuned(result.tune)}${result.parts.length ? ", with keyframes where the sound changes" : ""}. Strength in the Effects panel turns the effects up or down`);
    } catch (err) {
      say(err);
    }
  };
  const dry = () => {
    closeMatch();
    openReverbDialog(track);
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && closeMatch()}
      title="Match Vocal Effects"
      description={track.name}
      className="max-w-lg"
      footer={
        <>
          <Button variant="tertiary" onClick={closeMatch}>
            Cancel
          </Button>
          <Button variant="aura" onClick={() => void start()} disabled={!reference || (song && !canSplit)}>
            {reference ? "Match" : "Pick a vocal"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="px-1 text-sm text-foreground-secondary">Pick a vocal you like the sound of. Runo works out its EQ, compression, width, echo and reverb, then builds that on this track with normal effects you can change. It usually takes about a minute and you can keep working.</p>
        {reference ? (
          <section aria-label="Sound like" className="flex items-center gap-3 rounded-2xl bg-background-fog-thin p-3 pl-4">
            <AudioLines size={18} className="shrink-0 text-foreground-tertiary" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{reference.name}</span>
            <IconButton label="Pick something else" onClick={() => setReference(null)}>
              <X size={16} />
            </IconButton>
          </section>
        ) : (
          <PickReference
            trackId={track.id}
            onPick={(picked, full) => {
              setReference(picked);
              setSong(full);
            }}
          />
        )}
        {reference && (
          <div className="px-1">
            <SwitchRow title="It's a full song" body="Splits the vocal out first. Leave this off when it is already only the vocal." label="It's a full song" checked={song} onChange={setSong} />
            {song && !canSplit && <MissingModels separator={separator} />}
            <SwitchRow title="Match the auto-tune" body="Turns on Pitch Correction when the other vocal is tuned tighter than this one. Works on one voice at a time, not on stacked harmonies." label="Match the auto-tune" checked={tune} onChange={setTune} />
            <SwitchRow title="Follow changes in the song" body="Gives parts that sound different their own settings, with keyframes where they start and end. Only works when both vocals sing the same song at the same time." label="Follow changes in the song" checked={follow} onChange={setFollow} />
          </div>
        )}
        <div className="flex items-center justify-between gap-4 px-1">
          <span className="text-xs text-foreground-tertiary">Works best when this track is dry. Reverb that is already in the recording adds up with the new one.</span>
          <Button variant="tertiary" onClick={dry} disabled={!Object.values(removes).includes(true) || remakeable(track).length === 0}>
            <Waves size={16} /> Remove Reverb and Echo
          </Button>
        </div>
        {(track.effects.length > 0 || (tune && track.tune.on)) && <p className="px-1 text-xs text-foreground-tertiary">This replaces the {track.effects.length > 0 ? "effects" : "pitch correction"} on the track. Undo brings it all back.</p>}
        {setup.data && !setup.data.listens && <p className="px-1 text-xs text-foreground-tertiary">{setup.data.engine ? "Runo can only measure the sound right now. Staff can download the effect listener in Settings, under Stem splitting, so it hears effects too." : "Runo can only measure the sound right now, the engine is not running or is too old to listen for effects."}</p>}
      </div>
    </Dialog>
  );
}

export function StudioMatchDialog() {
  const trackId = useMatch((s) => s.trackId);
  const track = useStudio((s) => s.doc.tracks.find((t) => t.id === trackId));
  useEffect(() => stopMatches, []);
  return track ? <MatchForm key={track.id} track={track} /> : null;
}
