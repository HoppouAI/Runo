import { useRef, useState } from "react";
import { Menu } from "@base-ui/react/menu";
import { Check, ChevronDown, Dumbbell, LayoutGrid, Star, Upload } from "lucide-react";
import { useNavigate } from "react-router";
import type { VoiceModel } from "@runo/shared";
import { chevronFlip, MenuArrow, menuItemClass } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { useTrainStore } from "@/features/voice-training/train-store";
import { useCanTrain } from "@/features/voice-training/use-voice-training";
import { useVoiceModels } from "./use-voice-models";
import { useAddVoices, useSending, voiceAccept } from "./voice-browser";
import { VoiceFace, voiceFacts } from "./voice-card";

type Props = { voiceId: string | null; onChange: (id: string) => void; onManage: () => void };

function VoiceItem({ voice, picked, onPick }: { voice: VoiceModel; picked: boolean; onPick: () => void }) {
  return (
    <Menu.Item onClick={onPick} label={voice.name} className="flex cursor-default items-center gap-3 rounded-lg px-2.5 py-2 text-sm outline-none select-none data-highlighted:bg-background-glass-thick">
      <VoiceFace id={voice.id} className="size-9" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-1.5 text-foreground-primary">
          <span className="truncate">{voice.name}</span>
          {voice.favorite && <Star size={11} fill="currentColor" strokeWidth={0} className="shrink-0 text-accent-brand" aria-label="Favorite" />}
        </span>
        <span className="truncate text-xs text-foreground-tertiary tabular-nums">{voiceFacts(voice)}</span>
      </span>
      {picked && <Check size={15} strokeWidth={2.5} className="shrink-0 text-accent-brand" />}
    </Menu.Item>
  );
}

export function VoicePicker({ voiceId, onChange, onManage }: Props) {
  const list = useVoiceModels();
  const canTrain = useCanTrain();
  const navigate = useNavigate();
  const fresh = useTrainStore((s) => s.fresh);
  const train = () => {
    fresh();
    void navigate("/voice/train");
  };
  const add = useAddVoices();
  const sending = useSending();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const voices = list.data?.voices ?? [];
  const voice = voices.find((v) => v.id === voiceId);
  const sorted = [...voices.filter((v) => v.favorite), ...voices.filter((v) => !v.favorite)];
  const take = async (files: File[]) => {
    const made = files.length ? await add(files) : null;
    if (made) onChange(made.id);
  };
  const actions = [
    ...(canTrain ? [{ label: "Train a New Voice", icon: Dumbbell, onClick: train }] : []),
    { label: "Upload a Voice", icon: Upload, onClick: () => input.current?.click() },
    ...(voices.length ? [{ label: "Manage My Voices", icon: LayoutGrid, onClick: onManage }] : []),
  ];

  return (
    <>
      <Menu.Root open={open} onOpenChange={setOpen}>
        <Menu.Trigger aria-label="Voice" className="group inline-flex h-10 max-w-56 min-w-0 items-center gap-2 rounded-full bg-transparent pr-4 text-xs font-medium text-foreground-primary glass-border outline-none select-none hover:bg-background-glass-thin focus-visible:ring-2 focus-visible:ring-border-focus/60 max-md:pr-3">
          {voice ? <VoiceFace id={voice.id} className="ml-1.5 size-7" /> : <span className="w-2 shrink-0" />}
          <span className="truncate tabular-nums">{sending.name ? `Uploading ${Math.round((sending.transfer?.ratio ?? 0) * 100)}%` : (voice?.name ?? "Pick a Voice")}</span>
          <ChevronDown size={14} className={cn("shrink-0 text-foreground-tertiary", chevronFlip)} />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner align="end" sideOffset={10} className="z-50 outline-none">
            <Menu.Popup className="popup flex max-h-(--available-height) w-76 flex-col p-1">
              <MenuArrow />
              <div className="min-h-0 max-h-96 overflow-y-auto">
                {sorted.map((v) => (
                  <VoiceItem key={v.id} voice={v} picked={v.id === voice?.id} onPick={() => onChange(v.id)} />
                ))}
                {voices.length === 0 && <p className="px-2.5 py-3 text-sm text-foreground-tertiary">{list.isPending ? "Loading voices" : "No voices yet. HSVC and RVC ones work, and only you can see yours."}</p>}
              </div>
              <Menu.Separator className="mx-2 my-1 h-px shrink-0 bg-border-primary" />
              {actions.map((a) => (
                <Menu.Item key={a.label} onClick={a.onClick} className={cn(menuItemClass, "shrink-0")}>
                  <a.icon size={16} strokeWidth={1.75} className="text-foreground-tertiary" />
                  {a.label}
                </Menu.Item>
              ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <input ref={input} type="file" accept={voiceAccept} multiple className="hidden" onChange={(e) => void take(Array.from(e.target.files ?? [])).finally(() => input.current && (input.current.value = ""))} />
    </>
  );
}

export function FirstVoice() {
  const list = useVoiceModels();
  const canTrain = useCanTrain();
  if (list.isPending || (list.data?.voices.length ?? 0) > 0) return null;
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-background-fog-thin p-4 text-sm">
      <p>You need a voice first</p>
      <p className="text-xs text-foreground-tertiary">{canTrain ? "Train one from recordings, or upload one made with HSVC or RVC. Both are in the voice menu at the top." : "Upload one made with HSVC or RVC from the voice menu at the top."}</p>
    </div>
  );
}
