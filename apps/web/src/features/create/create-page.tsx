import { memo, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { SplitPane } from "@/components/ui/split-pane";
import { SegmentedTabs } from "@/components/ui/tabs";
import { useUi } from "@/app/ui-store";
import { useElementWidth, useIsMobile } from "@/lib/use-mobile";
import { cn } from "@/lib/cn";
import { useMaintenance } from "@/features/maintenance/use-maintenance";
import { useSees } from "@/features/auth/use-parts";
import { CreateForm } from "./create-form";
import { useCreateStore } from "./create-store";
import { SongsPanel } from "./songs-panel";
import { usePageTitle } from "@/lib/use-page-title";

const views = [
  { value: "form" as const, label: "Create" },
  { value: "songs" as const, label: "Songs" },
];

const minForm = 368;
const minSongs = 400;

function GatedForm() {
  const { blocked } = useMaintenance();
  return (
    <div inert={blocked} aria-disabled={blocked || undefined} className={cn("flex h-full min-h-0 flex-col transition-opacity", blocked && "pointer-events-none select-none opacity-40 grayscale")}>
      <CreateForm />
    </div>
  );
}

function CreateTitle() {
  usePageTitle("Create");
  return null;
}

export function KeptCreatePage() {
  const location = useLocation();
  const sees = useSees();
  const here = location.pathname === "/create" && sees("create");
  const [seen, setSeen] = useState(here);
  const setView = useUi((s) => s.setCreateView);
  useEffect(() => {
    if (here) setSeen(true);
  }, [here]);
  useEffect(() => {
    if (here) setView("form");
  }, [here, location.key, setView]);
  if (!seen && !here) return null;
  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", !here && "hidden")}>
      {here && <CreateTitle />}
      <CreatePage />
    </div>
  );
}

const CreatePage = memo(function CreatePage() {
  const workspaceId = useCreateStore((s) => s.workspaceId);
  const width = useUi((s) => s.createFormWidth);
  const setWidth = useUi((s) => s.setCreateFormWidth);
  const view = useUi((s) => s.createView);
  const setView = useUi((s) => s.setCreateView);
  const setTabbed = useUi((s) => s.setCreateTabbed);
  const mobile = useIsMobile();
  const box = useRef<HTMLDivElement>(null);
  const room = useElementWidth(box);
  const tabbed = mobile || (room > 0 && room < minForm + minSongs);
  const formWidth = room > 0 ? Math.max(minForm, Math.min(width, room - minSongs)) : width;
  useEffect(() => setTabbed(tabbed), [tabbed, setTabbed]);

  return (
    <div ref={box} className="flex h-full min-h-0 flex-col">
      {tabbed ? (
        <>
          <SegmentedTabs ariaLabel="Create or songs" value={view} onChange={setView} tabs={views} variant="underline" className="shrink-0 [&>div]:justify-center [&>div>button]:flex-1" />
          <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col">{view === "form" ? <GatedForm /> : <SongsPanel workspaceId={workspaceId} />}</div>
        </>
      ) : (
        <SplitPane width={formWidth} minWidth={minForm} maxWidth={Math.max(minForm, Math.min(720, room - minSongs))} onWidthChange={setWidth} left={<GatedForm />} right={<SongsPanel workspaceId={workspaceId} />} />
      )}
    </div>
  );
});
