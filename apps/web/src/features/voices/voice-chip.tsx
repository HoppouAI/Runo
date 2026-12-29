import { navigate } from "@/lib/navigate";
import { useCreateStore } from "@/features/create/create-store";
import { useSees } from "@/features/auth/use-parts";
import { VoiceArt } from "./voice-art";
import { useVoice } from "./use-voices";

export function VoiceChip({ voiceId }: { voiceId: string | null }) {
  const set = useCreateStore((s) => s.set);
  const { voice } = useVoice(voiceId);
  const canCreate = useSees()("create");
  if (!voice || !canCreate) return null;
  return (
    <button
      type="button"
      title={`Made with the voice ${voice.name}. Click to use it in Create.`}
      onClick={() => {
        set({ voiceId: voice.id });
        void navigate("/create");
      }}
      className="inline-flex h-8 max-w-40 min-w-0 items-center gap-1.5 rounded-full bg-background-tertiary pr-3 pl-1 text-xs font-medium text-foreground-primary transition-colors hover:bg-ink-200"
    >
      <VoiceArt seed={voice.artSeed} className="size-6" />
      <span className="truncate">{voice.name}</span>
    </button>
  );
}
