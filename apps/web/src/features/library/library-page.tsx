import { useEffect } from "react";
import { useNavigate, useParams } from "react-router";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, Panel } from "@/components/ui/panel";
import { SegmentedTabs } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { useSelection } from "@/features/songs/selection-store";
import { LibrarySongs } from "./library-songs";
import { LibraryPlaylists } from "./library-playlists";
import { LibraryWorkspaces } from "./library-workspaces";
import { LibraryHistory } from "./library-history";

const tabs = [
  { value: "songs", label: "Songs" },
  { value: "playlists", label: "Playlists" },
  { value: "workspaces", label: "Workspaces" },
  { value: "voices", label: "Voices" },
  { value: "lyrics", label: "Lyrics" },
  { value: "styles", label: "Styles" },
  { value: "history", label: "History" },
] as const;

type Tab = (typeof tabs)[number]["value"] | "trash";

export function LibraryPage() {
  const params = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const clear = useSelection((s) => s.clear);
  const tab: Tab = tabs.some((t) => t.value === params.tab) || params.tab === "trash" ? (params.tab as Tab) : "songs";
  const go = (next: Tab) => void navigate(next === "songs" ? "/library" : `/library/${next}`);

  useEffect(() => {
    clear();
    return clear;
  }, [tab, clear]);

  return (
    <Panel className="h-full">
      <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center">
        <h1 className="ml-6 py-4 text-3xl font-semibold tracking-tight">Library</h1>
        <div className="mr-6 flex items-center gap-2 py-4">
          <Button variant="secondary" size="lg" className="px-4 py-2.5 text-xs" onClick={() => void navigate("/create")}>
            <Plus size={16} strokeWidth={2} />
            Audio
          </Button>
          <Button variant={tab === "trash" ? "primary" : "secondary"} size="icon-lg" aria-label="Trash" aria-pressed={tab === "trash"} onClick={() => go(tab === "trash" ? "songs" : "trash")}>
            <Trash2 size={18} strokeWidth={1.75} />
          </Button>
        </div>
        <div className={cn("col-span-2 px-4", tab === "trash" && "hidden")}>
          <SegmentedTabs variant="underline" ariaLabel="Library sections" value={tab === "trash" ? "songs" : tab} onChange={go} tabs={[...tabs]} />
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {tab === "songs" && <LibrarySongs />}
        {tab === "trash" && <LibrarySongs trash />}
        {tab === "playlists" && <LibraryPlaylists />}
        {tab === "workspaces" && <LibraryWorkspaces />}
        {tab === "history" && <LibraryHistory />}
        {tab === "voices" && <EmptyState title="Voices" body="Save a voice from any song and reuse it on new ones. Coming in the audio update." />}
        {tab === "lyrics" && <EmptyState title="Lyrics" body="Keep lyric drafts here and drop them into the Create form. Coming soon." />}
        {tab === "styles" && <EmptyState title="Styles" body="Save style prompts you like and reuse them with one click. Coming soon." />}
      </div>
    </Panel>
  );
}
