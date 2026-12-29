import { useState } from "react";
import { ChevronDown, Download, Loader2, MicVocal } from "lucide-react";
import { voicePitchFile, voiceSetupProblem, voiceSharedFile, type VoiceModel } from "@runo/shared";
import { Button, buttonClass } from "@/components/ui/button";
import { DialogClose, DialogShell } from "@/components/ui/dialog";
import { Link } from "react-router";
import { useIsStaff } from "@/features/auth/use-auth";
import { fileGb, useFileDownload } from "@/features/settings/use-file-download";
import { useConverterFiles, useVoiceModel, useVoiceModels } from "./use-voice-models";
import { VoiceBrowser } from "./voice-browser";
import { VoiceFace, voiceFacts } from "./voice-card";

export function useRvcLacks(voice: VoiceModel | null) {
  return !!useVoiceModels().data?.rvcProblem && voice?.kind === "rvc";
}

export function VoiceSetupNotice({ voice }: { voice: VoiceModel | null }) {
  const list = useVoiceModels();
  const staff = useIsStaff();
  const missing = useConverterFiles();
  const problem = list.data?.rvcProblem ?? "";
  const lacks = useRvcLacks(voice);
  const files = lacks || missing.some((f) => f.path === voiceSharedFile) ? missing : missing.filter((f) => f.path === voicePitchFile);
  const { download, onDownload } = useFileDownload().card("the voice converter", files);
  const setup = list.data?.setup ?? "ready";
  const better = setup === "ready";
  if (better && lacks && !files.length) return <div className="rounded-2xl bg-background-fog-thin p-4 text-sm">{staff ? `${problem}.` : "RVC voices are not set up on this server yet, ask staff to add them."}</div>;
  if (better && !lacks && (!staff || !files.length || files.some((f) => f.path === voiceSharedFile))) return null;
  const size = fileGb(files.map((f) => f.path));
  const get = better || setup === "model";
  const percent = download?.bytes ? Math.round((download.received / download.bytes) * 100) : 0;
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-background-fog-thin p-4 text-sm">
      <p>{!staff ? (lacks && better ? "RVC voices are not set up on this server yet, ask staff to add them." : "Voice conversion is not set up on this server yet, ask staff to add it.") : lacks && better ? `RVC voices need another model first, ${size}. All of them use it.` : better ? `There is a better pitch model for this, ${size}. It catches notes the current one misses, which come out as noise now.` : setup === "model" ? `Voice conversion needs its models first, ${size}. Every voice uses them.` : `${voiceSetupProblem[setup]}.`}</p>
      {staff && get && (
        <Button variant="primary" size="sm" onClick={onDownload} disabled={!!download} className="self-start">
          {download ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} strokeWidth={2} />}
          {download ? `Downloading ${percent}%` : "Download"}
        </Button>
      )}
      {staff && !get && (
        <Link to="/setup" className={buttonClass("primary", "sm", "pill", "self-start")}>
          Open Setup
        </Link>
      )}
    </div>
  );
}

export function VoiceField({ voiceId, onChange }: { voiceId: string | null; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const voice = useVoiceModel(voiceId);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-3 rounded-2xl bg-background-fog-thin p-3 text-left transition-colors outline-none hover:bg-background-fog-thick focus-visible:ring-2 focus-visible:ring-border-focus/60">
        {voice ? (
          <VoiceFace id={voice.id} className="size-14" />
        ) : (
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-background-glass-thick text-foreground-tertiary">
            <MicVocal size={22} strokeWidth={1.75} />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-xs text-foreground-tertiary">Voice</span>
          <span className="truncate text-base font-medium text-foreground-primary">{voice?.name ?? "Pick a voice"}</span>
          <span className="truncate text-xs tabular-nums text-foreground-tertiary">{voice ? voiceFacts(voice) : "The one the vocals get turned into"}</span>
        </span>
        <ChevronDown size={18} strokeWidth={1.75} className="mr-1 shrink-0 text-foreground-tertiary" />
      </button>
      <DialogShell open={open} onOpenChange={setOpen} label="Pick a voice" className="h-[min(40rem,85dvh)] max-w-2xl rounded-2xl">
        <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3">
          <div className="flex flex-col">
            <h2 className="text-lg font-medium">Pick a voice</h2>
            <p className="text-xs text-foreground-tertiary">HSVC and RVC voices both work. Only you can see the ones you upload.</p>
          </div>
          <DialogClose />
        </div>
        <VoiceBrowser
          selectedId={voice?.id ?? null}
          onSelect={(v) => {
            onChange(v.id);
            setOpen(false);
          }}
          columns="grid-cols-1 sm:grid-cols-2"
          className="flex-1"
        />
      </DialogShell>
    </>
  );
}
