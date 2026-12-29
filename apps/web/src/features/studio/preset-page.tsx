import { useState } from "react";
import { Link, useParams } from "react-router";
import { buttonClass, Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/toaster";
import { AuthGate } from "@/features/auth/auth-gate";
import { Frame } from "@/features/auth/login-page";
import { usePageTitle } from "@/lib/use-page-title";
import { say } from "./actions";
import { Face } from "./people/faces";
import { addSharedPreset, effectNames, useSharedPreset } from "./presets";

function Preset({ token }: { token: string }) {
  const { data, error } = useSharedPreset(token);
  const [added, setAdded] = useState("");
  const [busy, setBusy] = useState(false);
  usePageTitle(data ? data.name : "Effect preset");
  const add = () => {
    setBusy(true);
    void addSharedPreset(token)
      .then((preset) => setAdded(preset.name), say)
      .finally(() => setBusy(false));
  };
  const toStudio = (
    <Link to="/studio" className={buttonClass("primary", "lg", "pill", "w-full")}>
      Go to Studio
    </Link>
  );
  if (error) {
    return (
      <Frame name="">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-lg font-medium">This preset link doesn't work</h1>
          <p className="text-sm text-foreground-tertiary">It was turned off, or the preset was deleted. Ask for a new one.</p>
        </div>
        {toStudio}
      </Frame>
    );
  }
  if (!data) return <Frame name="">{<p className="text-sm text-foreground-tertiary">Opening the preset</p>}</Frame>;
  if (added || data.mine) {
    return (
      <Frame name="">
        <div className="flex w-full flex-col gap-1.5">
          <h1 className="text-lg font-medium wrap-anywhere">{added ? `${added} is in My Presets` : `${data.name} is your own preset`}</h1>
          <p className="text-sm text-foreground-tertiary">{added ? "To use it, open a project, pick a track and click the preset name in Effects." : "Send this link to someone to share it with them."}</p>
        </div>
        {toStudio}
      </Frame>
    );
  }
  return (
    <Frame name="">
      <div className="flex w-full flex-col items-center gap-3">
        <Face person={data.by} className="size-12 text-lg" />
        <h1 className="text-lg font-medium wrap-anywhere">
          {data.by.name} shared {data.name} with you
        </h1>
        {data.blurb && <p className="text-sm wrap-anywhere text-foreground-secondary">{data.blurb}</p>}
        <p className="text-sm text-foreground-tertiary">A Studio effect preset with {effectNames(data.effects).join(", ")}.</p>
      </div>
      <Button variant="primary" size="lg" className="w-full" disabled={busy} onClick={add}>
        Add to My Presets
      </Button>
    </Frame>
  );
}

export function StudioPresetPage() {
  const { token = "" } = useParams();
  return (
    <AuthGate>
      <Preset token={token} />
      <Toaster />
    </AuthGate>
  );
}
