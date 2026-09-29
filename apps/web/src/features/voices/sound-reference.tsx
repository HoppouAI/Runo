import { useState } from "react";
import { AudioLines, Library, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { songArtUrl } from "@/lib/format";
import { useCreateStore } from "@/features/create/create-store";
import { LibraryPicker } from "@/features/create/library-picker";
import { useSong } from "@/features/songs/use-songs";

export const pillClass = "flex h-14 min-w-0 flex-1 items-center justify-center gap-1 rounded-full bg-background-fog-thin p-3 text-sm font-medium text-foreground-primary transition-colors hover:bg-background-fog-thick";

export function SoundReferencePill() {
  const audio = useCreateStore((s) => s.audio);
  const set = useCreateStore((s) => s.set);
  const source = useSong(audio?.songId ?? null).data?.song;
  const [open, setOpen] = useState(false);
  const canUseSource = (audio?.mode === "cover" || audio?.mode === "cover-v2" || audio?.mode === "cover-v3") && !!source?.hasLatent;
  const pick = (song: { id: string; title: string; artSeed: string }) => set({ reference: { songId: song.id, title: song.title, artSeed: song.artSeed }, voiceId: null });
  return (
    <>
      <Menu
        align="center"
        trigger={
          <button type="button" aria-label="Add a sound reference" className={pillClass}>
            <Plus size={16} strokeWidth={2} />
            Sound like
          </button>
        }
        items={[
          { label: "This song, for a closer version", icon: <AudioLines size={16} strokeWidth={1.75} />, disabled: !canUseSource, onClick: () => source && pick(source) },
          { label: "A song from the library", icon: <Library size={16} strokeWidth={1.75} />, onClick: () => setOpen(true) },
        ]}
      />
      <LibraryPicker open={open} onOpenChange={setOpen} onPick={pick} title="Sound like a song" description="The cover borrows the overall sound, timbre and production of the song you pick. Melody and words still come from the source." />
    </>
  );
}

export function SoundReferenceCard() {
  const reference = useCreateStore((s) => s.reference);
  const audio = useCreateStore((s) => s.audio);
  const set = useCreateStore((s) => s.set);
  const [open, setOpen] = useState(false);
  if (!reference) return null;
  const isSource = audio?.songId === reference.songId;
  return (
    <>
      <div className="flex items-center gap-3 rounded-2xl bg-background-fog-thin p-2 pr-3">
        <img src={songArtUrl(reference.artSeed)} alt="" className="size-11 rounded-xl object-cover" />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-foreground-tertiary">Sounds like</p>
          <p className="truncate text-sm font-medium">{isSource ? "This song (closer version)" : reference.title}</p>
        </div>
        <Button variant="tertiary" size="sm" onClick={() => setOpen(true)}>
          Change
        </Button>
        <Button variant="tertiary" size="icon-sm" aria-label="Remove the sound reference" onClick={() => set({ reference: null })}>
          <X size={16} strokeWidth={1.75} />
        </Button>
      </div>
      <LibraryPicker open={open} onOpenChange={setOpen} onPick={(song) => set({ reference: { songId: song.id, title: song.title, artSeed: song.artSeed } })} title="Sound like a song" description="The cover borrows the overall sound, timbre and production of the song you pick. Melody and words still come from the source." />
    </>
  );
}
