import { useNavigate } from "react-router";
import { useCreateStore } from "@/features/create/create-store";
import { VoiceArt } from "./voice-art";
import { useVoice } from "./use-voices";

export function VoiceChip({ voiceId }: { voiceId: string | null }) {
  const navigate = useNavigate();
  const set = useCreateStore((s) => s.set);
  const { voice } = useVoice(voiceId);
  if (!voice) return null;
  return (
    <button
      type="button"
      title={`Made with the voice ${voice.name}. Click to use it in Create.`}
      onClick={() => {
        set({ voiceId: voice.id });
        void navigate("/create");
      }}
      className="inline-flex h-8 max-w-40 min-w-0 items-center gap-1.5 rounded-full bg-background-tertiary pr-3 pl-1 text-xs font-medium text-foreground-primary transition-colors hover:bg-dumbo-200"
    >
      <VoiceArt seed={voice.artSeed} className="size-6" />
      <span className="truncate">{voice.name}</span>
    </button>
  );
}
