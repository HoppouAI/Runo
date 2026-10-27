import { useNavigate, useParams } from "react-router";
import { SegmentedTabs } from "@/components/ui/tabs";
import { LoraBrowser } from "./lora-browser";
import { MergePanel } from "./merge-panel";
import { usePageTitle } from "@/lib/use-page-title";

const tabs = [
  { value: "manage", label: "Manage" },
  { value: "merge", label: "Merge" },
] as const;

type Tab = (typeof tabs)[number]["value"];

export function LoraLabPage() {
  const params = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const tab: Tab = tabs.some((t) => t.value === params.tab) ? (params.tab as Tab) : "manage";
  const go = (next: string) => navigate(next === "manage" ? "/lora-lab" : `/lora-lab/${next}`);
  usePageTitle("LoRA Lab");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-3 px-4 pt-5">
        <div className="flex flex-col gap-1">
          <h1 className="font-display font-bold text-3xl text-foreground-primary">LoRA Lab</h1>
          <p className="max-w-2xl text-sm text-foreground-tertiary">Keep your LoRAs tidy and blend them into new ones. Right click any card for its options, or use the star to pin the ones you reach for most.</p>
        </div>
        <SegmentedTabs variant="underline" ariaLabel="LoRA Lab sections" value={tab} onChange={go} tabs={[...tabs]} />
      </div>
      {tab === "manage" ? <LoraBrowser columns="grid-cols-[repeat(auto-fill,minmax(18rem,1fr))]" className="min-h-0 flex-1 pt-4" /> : <MergePanel />}
    </div>
  );
}
