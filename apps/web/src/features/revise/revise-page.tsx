import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowUp, ChevronLeft, Loader2, WandSparkles } from "lucide-react";
import { reviseIdeas } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/panel";
import { SegmentedTabs } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { useIsStaff } from "@/features/auth/use-auth";
import { ChipRow } from "@/features/create/text-cards";
import { useReviseSession, useRevise } from "@/features/score/use-score";
import { ProposalCard } from "./proposal-card";
import { VersionList } from "./version-list";
import { usePageTitle } from "@/lib/use-page-title";

type Pane = "versions" | "edits";

const panes: { value: Pane; label: string }[] = [
  { value: "versions", label: "Versions" },
  { value: "edits", label: "Edits" },
];

export function RevisePage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const staff = useIsStaff();
  const session = useReviseSession(id);
  const revise = useRevise(id);
  const [baseId, setBaseId] = useState("");
  const [feedback, setFeedback] = useState("");
  const [pane, setPane] = useState<Pane>("edits");
  const [asked, setAsked] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const data = session.data;
  const versions = useMemo(() => data?.versions ?? [], [data]);
  const revisions = useMemo(() => data?.revisions ?? [], [data]);
  usePageTitle(versions[0] ? `Revise ${versions[0].song.title}` : "Revise");
  const latest = [...versions].reverse().find((v) => v.song.status === "done")?.song.id ?? versions[0]?.song.id ?? "";
  const base = versions.find((v) => v.song.id === (baseId || latest))?.song ?? null;

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [revisions.length, revise.isPending]);

  if (session.isPending) return <div className="h-full rounded-xl bg-background-secondary" />;
  if (session.isError || !data) return <EmptyState title="Nothing to revise" body={session.error?.message ?? "That song was not found."} action={<Link to="/library">Back to library</Link>} />;
  if (versions[0] && versions[0].song.modelTier !== "yue2") return <EmptyState title="Only YuE2 songs can be revised" body="The agent edits the score YuE2 sings from, other models do not have one." />;

  const label = (songId: string | null) => {
    const i = versions.findIndex((v) => v.song.id === songId);
    return i >= 0 ? `v${i + 1}` : "an older version";
  };
  const send = () => {
    const text = feedback.trim();
    if (!text || !base || revise.isPending) return;
    setAsked(text);
    revise.mutate(
      { songId: base.id, feedback: text },
      {
        onSuccess: () => setFeedback(""),
        onError: (err) => toast.error(err.message),
      },
    );
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };
  const root = versions[0]?.song;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl bg-background-secondary">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border-primary px-4 py-3">
        <Button variant="tertiary" size="sm" onClick={() => void navigate(-1)}>
          <ChevronLeft size={16} strokeWidth={2} />
          Back
        </Button>
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="truncate font-display font-bold text-2xl leading-tight">{root?.title ?? "Revise"}</h1>
          <p className="truncate text-xs text-foreground-tertiary">Tell the agent what to change, check what it rewrote, then render the next version with YuE2.</p>
        </div>
        <SegmentedTabs ariaLabel="Revise view" value={pane} onChange={setPane} tabs={panes} className="w-full lg:hidden" />
      </div>
      <div className="flex min-h-0 flex-1">
        <aside className={cn("min-h-0 w-full shrink-0 overflow-y-auto border-border-primary p-3 lg:block lg:w-80 lg:border-r", pane === "versions" ? "block" : "hidden")}>
          <p className="px-2 pb-2 text-xs text-foreground-tertiary">The checked version is what the next edit starts from.</p>
          <VersionList versions={versions} revisions={revisions} baseId={base?.id ?? ""} onBase={(next) => {
              setBaseId(next);
              setPane("edits");
            }} />
        </aside>
        <section className={cn("min-h-0 min-w-0 flex-1 flex-col lg:flex", pane === "edits" ? "flex" : "hidden")}>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {revisions.length === 0 && !revise.isPending && (
              <div className="mx-auto flex max-w-lg flex-col items-center gap-2 py-10 text-center">
                <WandSparkles size={22} strokeWidth={1.5} className="text-foreground-tertiary" />
                <p className="font-display font-bold text-2xl">What should change?</p>
                <p className="text-sm text-foreground-tertiary">Ask for new chords, a solo, a different genre, other words or a new language. The agent rewrites the score, style and lyrics, and nothing renders until you say so.</p>
              </div>
            )}
            <ol className="mx-auto flex max-w-3xl flex-col gap-6">
              {revisions.map((r) => (
                <ProposalCard key={r.id} revision={r} base={versions.find((v) => v.song.id === r.baseId)?.song ?? null} sessionId={id} label={label} />
              ))}
              {revise.isPending && (
                <li className="flex flex-col gap-3">
                  <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-background-tertiary px-4 py-2.5 text-sm wrap-anywhere">{asked}</div>
                  <div className="flex items-center gap-2 rounded-2xl rounded-bl-md bg-background-fog-thin p-4 text-sm text-foreground-tertiary">
                    <Loader2 size={15} className="animate-spin" />
                    The agent is reading the score and rewriting it, big edits can take a minute
                  </div>
                </li>
              )}
            </ol>
            <div ref={end} />
          </div>
          <div className="shrink-0 border-t border-border-primary p-3">
            {!data.agentReady ? (
              <p className="rounded-xl bg-background-fog-thin px-4 py-3 text-sm text-foreground-tertiary">
                The score agent is not set up on this server yet.{" "}
                {staff ? (
                  <Link to="/settings/integrations" className="text-foreground-primary underline">
                    Add it under Settings, Integrations
                  </Link>
                ) : (
                  "Ask staff to add it under Settings, Integrations."
                )}
              </p>
            ) : (
              <div className="mx-auto flex max-w-3xl flex-col gap-2">
                {revisions.length === 0 && <ChipRow items={reviseIdeas} onPick={setFeedback} />}
                <div className="flex items-end gap-2 rounded-2xl bg-background-fog-thin p-2 pl-4">
                  <textarea
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    onKeyDown={onKey}
                    rows={2}
                    maxLength={4000}
                    placeholder={base ? `What should change in ${label(base.id)}?` : "Waiting for a finished version"}
                    aria-label="What should change"
                    className="max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2 text-sm outline-none placeholder:text-background-fog-dense"
                  />
                  <Button variant={feedback.trim() ? "aura" : "standard"} size="icon" aria-label="Send to the agent" onClick={send} disabled={!feedback.trim() || !base || base.status !== "done" || revise.isPending}>
                    <ArrowUp size={18} strokeWidth={2} />
                  </Button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
