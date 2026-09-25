import { useNavigate } from "react-router";
import { useCreateStore } from "@/features/create/create-store";
import { VoiceBrowser } from "@/features/voices/voice-browser";

export function LibraryVoices() {
  const navigate = useNavigate();
  const voiceId = useCreateStore((s) => s.voiceId);
  const set = useCreateStore((s) => s.set);
  return (
    <div className="flex min-h-0 flex-1 flex-col pt-4 pb-6">
      <p className="mb-3 px-4 text-sm text-foreground-tertiary">A voice keeps the singer of one song so new songs can use it. Pick one to load it into Create.</p>
      <VoiceBrowser
        selectedId={voiceId}
        columns="grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] md:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]"
        className="flex-1"
        onSelect={(v) => {
          set({ voiceId: v.id });
          void navigate("/create");
        }}
      />
    </div>
  );
}
