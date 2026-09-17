import { useEffect } from "react";
import { useNavigate, useParams } from "react-router";
import { PageTitle, Panel } from "@/components/ui/panel";
import { SegmentedTabs } from "@/components/ui/tabs";
import { StartSection } from "./sections/start";
import { CreateSection } from "./sections/create";
import { CoversSection } from "./sections/covers";
import { LibrarySection } from "./sections/library";
import { PlayerSection } from "./sections/player";
import { VoicesSection } from "./sections/voices";
import { ModelsSection } from "./sections/models";
import { SettingsSection } from "./sections/settings";
import { FaqSection } from "./sections/faq";

const tabs = [
  { value: "start", label: "Start here" },
  { value: "create", label: "Create" },
  { value: "covers", label: "Covers and edits" },
  { value: "library", label: "Library" },
  { value: "player", label: "Player" },
  { value: "voices", label: "Voices" },
  { value: "models", label: "Models" },
  { value: "settings", label: "Settings" },
  { value: "faq", label: "FAQ" },
] as const;

type GuideTab = (typeof tabs)[number]["value"];

const sections: Record<GuideTab, () => React.JSX.Element> = {
  start: StartSection,
  create: CreateSection,
  covers: CoversSection,
  library: LibrarySection,
  player: PlayerSection,
  voices: VoicesSection,
  models: ModelsSection,
  settings: SettingsSection,
  faq: FaqSection,
};

export function GuidePage() {
  const params = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const known = tabs.some((t) => t.value === params.tab);
  const active: GuideTab = known ? (params.tab as GuideTab) : "start";
  const Section = sections[active];

  useEffect(() => {
    if (params.tab && !known) void navigate("/guide", { replace: true });
  }, [params.tab, known, navigate]);

  const go = (next: GuideTab) => void navigate(next === "start" ? "/guide" : `/guide/${next}`);

  return (
    <Panel className="h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-8">
        <header className="flex flex-col gap-1">
          <PageTitle>Guide</PageTitle>
          <p className="text-sm text-foreground-tertiary">How every part of OpenSuno works, and how to get the most out of it.</p>
        </header>
        <SegmentedTabs variant="underline" ariaLabel="Guide sections" value={active} onChange={go} tabs={[...tabs]} />
        <div key={active} className="flex flex-col gap-6 animate-fade-in">
          <Section />
        </div>
      </div>
    </Panel>
  );
}
