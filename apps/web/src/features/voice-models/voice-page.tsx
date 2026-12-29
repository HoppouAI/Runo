import { useEffect, useRef, useState } from "react";
import { useMatch, useNavigate } from "react-router";
import { SplitPane } from "@/components/ui/split-pane";
import { SegmentedTabs } from "@/components/ui/tabs";
import { useUi } from "@/app/ui-store";
import { cn } from "@/lib/cn";
import { useElementWidth, useIsMobile } from "@/lib/use-mobile";
import { usePageTitle } from "@/lib/use-page-title";
import { useCreateStore } from "@/features/create/create-store";
import { useMaintenance } from "@/features/maintenance/use-maintenance";
import { BulkBar } from "@/features/songs/bulk-bar";
import { SongList } from "@/features/songs/song-list";
import { SongToolbar, useSongListState } from "@/features/songs/song-toolbar";
import { TrainForm } from "@/features/voice-training/train-form";
import { TrainList } from "@/features/voice-training/train-list";
import { useTrainStore } from "@/features/voice-training/train-store";
import { useCanTrain, useVoiceTrainings } from "@/features/voice-training/use-voice-training";
import { VoiceBrowser } from "./voice-browser";
import { VoiceForm } from "./voice-form";
import { useVoiceStore } from "./voice-store";

const panels = [
  { value: "songs" as const, label: "Conversions" },
  { value: "voices" as const, label: "My Voices" },
];
const trainingPanel = { value: "training" as const, label: "Training" };
type PanelName = (typeof panels)[number]["value"] | "training";

function usePanels(train: boolean) {
  const trained = (useVoiceTrainings().data?.trainings.length ?? 0) > 0;
  const canTrain = useCanTrain();
  return train || trained || canTrain ? [...panels, trainingPanel] : panels;
}

const minForm = 368;
const minSongs = 400;

function Conversions() {
  const workspaceId = useCreateStore((s) => s.workspaceId);
  const { state, extra, update, setPage, loadMore } = useSongListState({ flags: ["voices"] });
  return (
    <>
      <SongToolbar state={state} onChange={update} onPage={setPage} shownPage={state.page + extra} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <SongList query={{ workspaceId, ...state, pageSize: 50 }} extra={extra} onLoadMore={loadMore} emptyTitle="Nothing converted yet" emptyBody="Pick a voice and some audio, press Convert, and the result shows up here." onPageOverflow={() => setPage(1)} />
      </div>
      <BulkBar />
    </>
  );
}

function Voices({ onPicked }: { onPicked?: () => void }) {
  const voiceId = useVoiceStore((s) => s.voiceId);
  const set = useVoiceStore((s) => s.set);
  const canTrain = useCanTrain();
  const fresh = useTrainStore((s) => s.fresh);
  const navigate = useNavigate();
  const train = () => {
    fresh();
    void navigate("/voice/train");
  };
  const pick = (id: string) => {
    set({ voiceId: id });
    onPicked?.();
  };
  return <VoiceBrowser onTrain={canTrain ? train : undefined} selectedId={voiceId} onSelect={(v) => pick(v.id)} columns="grid-cols-[repeat(auto-fill,minmax(17rem,1fr))]" className="flex-1 pt-4" />;
}

function PanelBody({ panel, onPicked }: { panel: PanelName; onPicked?: () => void }) {
  if (panel === "songs") return <Conversions />;
  return panel === "voices" ? <Voices onPicked={onPicked} /> : <TrainList />;
}

function Panel({ train }: { train: boolean }) {
  const tabs = usePanels(train);
  const wanted = useVoiceStore((s) => s.panel);
  const set = useVoiceStore((s) => s.set);
  const panel = tabs.some((t) => t.value === wanted) ? wanted : "songs";
  return (
    <div className="relative flex h-full min-w-0 flex-col">
      <SegmentedTabs variant="underline" ariaLabel="Conversions or voices" value={panel} onChange={(v) => set({ panel: v })} tabs={tabs} className="shrink-0 px-2 pt-3" />
      <PanelBody panel={panel} />
    </div>
  );
}

function Form({ train, onSent, onManage }: { train: boolean; onSent: () => void; onManage: () => void }) {
  const { blocked } = useMaintenance();
  return (
    <div inert={blocked} aria-disabled={blocked || undefined} className={cn("flex h-full min-h-0 flex-col transition-opacity", blocked && "pointer-events-none opacity-40 grayscale select-none")}>
      {train ? <TrainForm onSent={onSent} /> : <VoiceForm onSent={onSent} onManage={onManage} />}
    </div>
  );
}

export function VoicePage() {
  const train = !!useMatch("/voice/train");
  usePageTitle(train ? "Train a Voice" : "Voice Conversion");
  const views = [{ value: "form" as const, label: train ? "Train" : "Convert" }, ...usePanels(train)];
  const setPanel = useVoiceStore((s) => s.set);
  const width = useUi((s) => s.createFormWidth);
  const setWidth = useUi((s) => s.setCreateFormWidth);
  const [view, setView] = useState<"form" | PanelName>("form");
  useEffect(() => {
    setView("form");
    if (train) setPanel({ panel: "training" });
  }, [train, setPanel]);
  const mobile = useIsMobile();
  const box = useRef<HTMLDivElement>(null);
  const room = useElementWidth(box);
  const tabbed = mobile || (room > 0 && room < minForm + minSongs);
  const formWidth = room > 0 ? Math.max(minForm, Math.min(width, room - minSongs)) : width;

  return (
    <div ref={box} className="flex min-h-0 flex-1 flex-col">
      {tabbed ? (
        <>
          <SegmentedTabs ariaLabel="Voice conversion sections" value={view} onChange={setView} tabs={views} variant="underline" className="shrink-0 [&>div]:justify-center [&>div>button]:flex-1" />
          <div className="relative mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col">{view === "form" ? <Form train={train} onSent={() => setView(train ? "training" : "songs")} onManage={() => setView("voices")} /> : <PanelBody panel={view} onPicked={() => setView("form")} />}</div>
        </>
      ) : (
        <SplitPane width={formWidth} minWidth={minForm} maxWidth={Math.max(minForm, Math.min(720, room - minSongs))} onWidthChange={setWidth} left={<Form train={train} onSent={() => setPanel({ panel: train ? "training" : "songs" })} onManage={() => setPanel({ panel: "voices" })} />} right={<Panel train={train} />} />
      )}
    </div>
  );
}
