import { memo, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { SegmentedTabs } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { useSees } from "@/features/auth/use-parts";
import { useSelection } from "@/features/songs/selection-store";
import { LibrarySongs } from "./library-songs";
import { LibraryPlaylists } from "./library-playlists";
import { LibraryWorkspaces } from "./library-workspaces";
import { LibraryVoices } from "./library-voices";
import { LibraryLoras } from "./library-loras";
import { LibraryStyles } from "./library-styles";
import { LibraryHistory } from "./library-history";
import { LibraryUploadButton } from "./library-upload-button";
import { usePageTitle } from "@/lib/use-page-title";

const tabs = [
  { value: "songs", label: "Songs" },
  { value: "playlists", label: "Playlists" },
  { value: "workspaces", label: "Workspaces" },
  { value: "voices", label: "Voices" },
  { value: "loras", label: "LoRAs" },
  { value: "styles", label: "Styles" },
  { value: "history", label: "History" },
] as const;

const forCreate: readonly string[] = ["workspaces", "voices", "styles"];

const KeptSongs = memo(() => <LibrarySongs />);

type Tab = (typeof tabs)[number]["value"] | "trash";

export function LibraryPage() {
  const params = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const clear = useSelection((s) => s.clear);
  const sees = useSees();
  const shown = sees("create") ? tabs : tabs.filter((t) => !forCreate.includes(t.value));
  const tab: Tab = shown.some((t) => t.value === params.tab) || params.tab === "trash" ? (params.tab as Tab) : "songs";
  const go = (next: Tab) => void navigate(next === "songs" ? "/library" : `/library/${next}`);
  usePageTitle(tab === "songs" ? "Library" : tab === "trash" ? "Trash" : `${tabs.find((t) => t.value === tab)?.label ?? "Library"} | Library`);

  const [songsSeen, setSongsSeen] = useState(tab === "songs");
  if (tab === "songs" && !songsSeen) setSongsSeen(true);

  useEffect(() => {
    clear();
    return clear;
  }, [tab, clear]);

  return (
    <Panel className="h-full">
      <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center">
        <h1 className="ml-6 py-4 text-3xl font-semibold tracking-tight">Library</h1>
        <div className="mr-6 flex items-center gap-2 py-4">
          <LibraryUploadButton />
          <Button variant={tab === "trash" ? "primary" : "secondary"} size="icon-lg" aria-label="Trash" aria-pressed={tab === "trash"} onClick={() => go(tab === "trash" ? "songs" : "trash")}>
            <Trash2 size={18} strokeWidth={1.75} />
          </Button>
        </div>
        <div className={cn("col-span-2 px-4", tab === "trash" && "hidden")}>
          <SegmentedTabs variant="underline" ariaLabel="Library sections" value={tab === "trash" ? "songs" : tab} onChange={go} tabs={[...shown]} />
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {songsSeen && (
          <div className={cn("flex min-h-0 flex-1 flex-col", tab !== "songs" && "hidden")}>
            <KeptSongs />
          </div>
        )}
        {tab === "trash" && <LibrarySongs trash />}
        {tab === "playlists" && <LibraryPlaylists />}
        {tab === "workspaces" && <LibraryWorkspaces />}
        {tab === "history" && <LibraryHistory />}
        {tab === "voices" && <LibraryVoices />}
        {tab === "loras" && <LibraryLoras />}
        {tab === "styles" && <LibraryStyles />}
      </div>
    </Panel>
  );
}
