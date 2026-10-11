import { vaeFile, type Settings } from "@opensuno/shared";
import { useEngineStatus } from "@/features/engine/use-engine";
import { ModelCard } from "./model-card";

type Props = { settings: Settings; update: (patch: Partial<Settings>) => void };

const original = `${vaeFile}.gguf`;

export function vaeTitle(file: string) {
  if (!file || file === original) return "Original";
  const name = file.replace(/\.gguf$/i, "").replace(/-(BF16|F16|F32|Q8_0)$/i, "");
  if (name.toLowerCase() === "scragvae") return "ScragVAE";
  const merge = name.match(/^scragvae\+regrind(50)?$/i);
  if (merge) return merge[1] ? "ScragVAE + Regrind, half" : "ScragVAE + Regrind";
  const regrind = name.match(/regrind_v(\w+?)(_blend50)?$/i);
  if (regrind) return `Regrind v${regrind[1]!.toLowerCase()}${regrind[2] ? ", half strength" : ""}`;
  return name;
}

function vaeBlurb(file: string) {
  if (file === original) return "The decoder ACE-Step ships with";
  if (/scragvae\+regrind50/i.test(file)) return "ScragVAE with half of Regrind's hum and fizz cleanup mixed in";
  if (/scragvae\+regrind/i.test(file)) return "ScragVAE with all of Regrind's hum and fizz cleanup mixed in";
  if (/scrag/i.test(file)) return "Community retrained decoder, aims for brighter highs and crisper transients";
  if (/regrind/i.test(file)) return /blend50/i.test(file) ? "Regrind mixed half and half with the original, gentler cleanup" : "Community retrained decoder that goes after the background hum and fizz";
  return "Extra decoder found in your models folder";
}

export function VaeSection({ settings, update }: Props) {
  const { data } = useEngineStatus();
  const found = data?.models.vae ?? [];
  const current = settings.vaeModel || original;
  const files = [original, ...found.filter((f) => f !== original)];
  if (!files.includes(current)) files.push(current);
  if (files.length < 2) return null;

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h2 className="text-base font-medium text-foreground-primary">Decoder</h2>
        <p className="text-xs text-foreground-tertiary">
          Turns what the sound model makes into actual audio. Every model and LoRA works with any decoder, so you can swap freely and compare.
        </p>
      </header>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {files.map((file) => (
          <ModelCard
            key={file}
            title={vaeTitle(file)}
            blurb={vaeBlurb(file)}
            meta={file}
            selected={current === file}
            installed={file === original || found.includes(file)}
            onClick={() => update({ vaeModel: file === original ? "" : file })}
          />
        ))}
      </div>
    </section>
  );
}
