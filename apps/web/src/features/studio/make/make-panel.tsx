import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SegmentedTabs } from "@/components/ui/tabs";
import { useCreateStore } from "@/features/create/create-store";
import { useIsStaff } from "@/features/auth/use-auth";
import { useFlashStatus } from "@/features/engine/use-engine";
import { useCreate } from "@/features/songs/use-songs";
import { say } from "../actions";
import { Shell } from "../side-shell";
import { useStudio } from "../studio-store";
import { useMake, type MakeKind, type MakeTab } from "./make-store";
import { FollowPick, MainOptions, MoreOptions, useHears } from "./options";
import { lacking, makeRequest } from "./request";
import { Results, useProjectRuns } from "./results";
import { SourceCard, useSourceSong } from "./source-card";
import { IdeaBox, LyricsBox, StyleBox } from "./words";

function NotInstalled() {
  const staff = useIsStaff();
  return (
    <p className="rounded-xl bg-background-tertiary px-3 py-2.5 text-[13px] text-foreground-secondary">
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

function Form({ kind }: { kind: MakeKind }) {
  const draft = useMake((s) => s[kind]);
  const change = useMake((s) => s.change);
  const { source, song, ready } = useSourceSong();
  const easy = kind === "song" && draft.easy;
  return (
    <>
      {kind === "cover" && <SourceCard />}
      {kind === "cover" && <FollowPick draft={draft} />}
      {easy ? (
        <IdeaBox />
      ) : (
        <>
          <StyleBox key={`style ${kind}`} kind={kind} draft={draft} original={kind === "cover" && ready ? song : null} />
          <LyricsBox key={`lyrics ${kind}`} kind={kind} draft={draft} heard={kind === "cover" && ready && song?.kind === "upload" && !source?.words} />
        </>
      )}
      {kind === "song" && (
        <button type="button" onClick={() => change("song", { easy: !easy })} className="-mt-1 self-start px-1 text-xs font-medium text-accent-brand hover:underline">
          {easy ? "Write the style and lyrics myself" : "Just describe it instead"}
        </button>
      )}
      <MainOptions kind={kind} draft={draft} />
      <MoreOptions kind={kind} draft={draft} />
    </>
  );
}

function GenerateBar({ kind }: { kind: MakeKind }) {
  const draft = useMake((s) => s[kind]);
  const projectId = useStudio((s) => s.projectId);
  const { source, ready, problem } = useSourceSong();
  const missing = useFlashStatus().data?.state === "missing";
  const hears = useHears();
  const create = useCreate();
  const cover = kind === "cover";
  const waiting = cover ? (!source ? "Pick what to cover" : problem ? "Pick something else" : ready ? "" : "Getting it ready") : "";
  const blocked = waiting || lacking(kind, draft);
  const start = () => {
    const { doc } = useStudio.getState();
    const { workspaceId } = useCreateStore.getState();
    create.mutate(makeRequest(kind, draft, { doc, workspaceId, sourceId: cover ? (source?.songId ?? null) : null, hears }), {
      onSuccess: ({ job, songs }) => {
        useMake.getState().addRun({ jobId: job.id, projectId, songIds: songs.map((s) => s.id), kind, start: cover ? (source?.start ?? null) : null, muteTrack: cover ? (source?.muteTrack ?? "") : "", at: Date.now() });
        useMake.setState({ tab: "results" });
      },
      onError: say,
    });
  };
  return (
    <div className="shrink-0 border-t border-border-primary p-3">
      <Button variant={blocked ? "standard" : "aura"} className="w-full" disabled={!!blocked || missing || create.isPending} onClick={start}>
        <Sparkles size={17} /> {create.isPending ? "Sending" : blocked || (cover ? "Generate cover" : "Generate song")}
      </Button>
    </div>
  );
}

export function MakePanel() {
  const tab = useMake((s) => s.tab);
  const missing = useFlashStatus().data?.state === "missing";
  const count = useProjectRuns().reduce((sum, r) => sum + r.songIds.length, 0);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [tab]);
  const tabs: { value: MakeTab; label: string }[] = [
    { value: "song", label: "New song" },
    { value: "cover", label: "Cover" },
    { value: "results", label: count > 0 ? `Results (${count})` : "Results" },
  ];
  return (
    <Shell title="Generate">
      <SegmentedTabs variant="underline" ariaLabel="What to generate" value={tab} onChange={(next) => useMake.setState({ tab: next })} tabs={tabs} className="shrink-0 [&_[role=tab]]:h-10 [&_[role=tab]]:flex-1 [&_[role=tab]]:px-2 [&_[role=tab]]:text-[13px]" />
      <div ref={body} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 *:shrink-0">
        {missing && tab !== "results" && <NotInstalled />}
        {tab === "results" ? <Results /> : <Form key={tab} kind={tab} />}
      </div>
      {tab !== "results" && <GenerateBar key={tab} kind={tab} />}
    </Shell>
  );
}
