import { useMemo } from "react";
import { Link } from "react-router";
import { Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SegmentedTabs } from "@/components/ui/tabs";
import { isDirty, modeTabs } from "@/features/create/create-store";
import { FormScope, useForm, useFormStore } from "@/features/create/form-scope";
import { LyricsCard } from "@/features/create/lyrics-card";
import { MoreOptionsCard } from "@/features/create/more-options";
import { StylesCard } from "@/features/create/styles-card";
import { DescriptionCard } from "@/features/create/text-cards";
import { TitleRows } from "@/features/create/title-rows";
import { useIsStaff } from "@/features/auth/use-auth";
import { useFlashStatus } from "@/features/engine/use-engine";
import { useSettings } from "@/features/setup/use-setup";
import { useCreate } from "@/features/songs/use-songs";
import { VoiceSlot } from "@/features/voices/voice-slot";
import { cn } from "@/lib/cn";
import { say } from "../actions";
import { Shell } from "../side-shell";
import { useStudio } from "../studio-store";
import { forms, useMake, type MakeKind, type MakeTab } from "./make-store";
import { FollowPick, ProjectCard, useClipCount, useMatch } from "./project-card";
import { lacking, makeRequest } from "./request";
import { Results, useProjectRuns } from "./results";
import { dropSource } from "./source";
import { SourceCard, useSourceSong } from "./source-card";
import { noRoom, songsStarted } from "./start";

function NotInstalled() {
  const staff = useIsStaff();
  return (
    <p className="rounded-2xl bg-background-fog-thin px-4 py-3 text-sm text-foreground-secondary">
      Generating needs ACE Music Flash, and this server doesn't have it yet.{" "}
      {staff ? (
        <Link to="/setup" className="font-medium text-accent-brand hover:underline">
          Add it in Setup
        </Link>
      ) : (
        "Ask staff to add it."
      )}
    </p>
  );
}

function ByEar() {
  const lyrics = useForm((s) => s.lyrics);
  const filled = useMake((s) => s.filledWords);
  const { source, song, ready } = useSourceSong();
  if (!ready || song?.kind !== "upload" || source?.words || !lyrics || lyrics !== filled) return null;
  return <p className="-mt-2 px-1 text-xs text-foreground-tertiary">Runo wrote these words down by ear, so check them before you create.</p>;
}

function Form({ kind }: { kind: MakeKind }) {
  const mode = useForm((s) => s.mode);
  const set = useForm((s) => s.set);
  const simple = kind === "song" && mode === "simple";
  return (
    <>
      {kind === "cover" ? (
        <>
          <SourceCard />
          <FollowPick />
        </>
      ) : (
        <>
          <SegmentedTabs ariaLabel="Form mode" value={mode} onChange={(v) => set({ mode: v })} tabs={modeTabs} />
          <VoiceSlot />
        </>
      )}
      {simple ? (
        <DescriptionCard />
      ) : (
        <>
          <LyricsCard />
          {kind === "cover" && <ByEar />}
          <StylesCard />
        </>
      )}
      <ProjectCard kind={kind} />
      <MoreOptionsCard />
      <TitleRows />
    </>
  );
}

function CreateBar({ kind }: { kind: MakeKind }) {
  const store = useFormStore();
  const form = useForm((s) => s);
  const { source, song, ready, problem } = useSourceSong();
  const missing = useFlashStatus().data?.state === "missing";
  const voicePick = !!useSettings().data?.flash.voicePick;
  const clips = useClipCount();
  const match = useMatch(kind);
  const create = useCreate();
  const cover = kind === "cover";
  const waiting = !cover ? "" : !source ? "Pick what to cover" : problem ? "Pick something else" : ready && form.audio ? "" : "Getting it ready";
  const blocked = waiting || lacking(form);
  const dirty = isDirty(form) || (cover && !!source);

  const clear = () => {
    if (cover) dropSource();
    store.getState().reset();
  };

  const start = () => {
    const { doc, projectId } = useStudio.getState();
    const full = noRoom(clips);
    if (full) return say(new Error(full));
    const { title, duration } = form;
    create.mutate(makeRequest(kind, form, { doc, projectId, match, clips, voicePick, score: source?.score }), {
      onSuccess: ({ job, songs }) => {
        store.getState().set({ title: "" });
        songsStarted({ job, songs, projectId, kind, title, seconds: duration || (cover ? (song?.duration ?? 0) : 0), match, source: cover ? source : null });
      },
      onError: say,
    });
  };

  return (
    <div className="flex shrink-0 items-center gap-4 overflow-hidden p-4">
      <Button variant="standard" size="icon-lg" aria-label="Clear all form inputs" onClick={clear} disabled={!dirty} className={cn("text-foreground-inactive transition-[opacity,margin] duration-300", dirty ? "opacity-100" : "-ml-16 opacity-0")}>
        <Trash2 size={18} strokeWidth={1.75} />
      </Button>
      <Button variant={blocked ? "standard" : "aura"} size="lg" className={cn("flex-1 p-3", blocked && "text-foreground-inactive")} disabled={!!blocked || missing || create.isPending} onClick={start}>
        <Sparkles size={18} strokeWidth={2} />
        {create.isPending ? "Sending..." : blocked || "Create"}
      </Button>
    </div>
  );
}

function Maker({ kind }: { kind: MakeKind }) {
  const match = useMatch(kind);
  const scope = useMemo(() => ({ store: forms[kind], tier: "flash" as const, hidden: ["clips" as const, "follow" as const, ...(match ? ["tempo" as const] : [])] }), [kind, match]);
  const missing = useFlashStatus().data?.state === "missing";
  return (
    <FormScope value={scope}>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 *:shrink-0">
        {missing && <NotInstalled />}
        <Form kind={kind} />
      </div>
      <CreateBar kind={kind} />
    </FormScope>
  );
}

export function MakePanel() {
  const tab = useMake((s) => s.tab);
  const count = useProjectRuns().reduce((sum, r) => sum + r.songIds.length, 0);
  const tabs: { value: MakeTab; label: string }[] = [
    { value: "song", label: "New song" },
    { value: "cover", label: "Cover" },
    { value: "results", label: count > 0 ? `Results (${count})` : "Results" },
  ];
  return (
    <Shell title="Generate" className="w-100 bg-background-primary">
      <SegmentedTabs variant="underline" ariaLabel="What to generate" value={tab} onChange={(next) => useMake.setState({ tab: next })} tabs={tabs} className="shrink-0 [&_[role=tab]]:flex-1 [&_[role=tab]]:px-2" />
      {tab === "results" ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <Results />
        </div>
      ) : (
        <Maker key={tab} kind={tab} />
      )}
    </Shell>
  );
}
