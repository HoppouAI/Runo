import { LoraBrowser } from "@/features/loras/lora-browser";

export function LibraryLoras() {
  return (
    <div className="flex min-h-0 flex-1 flex-col pt-4 pb-6">
      <p className="mb-3 px-4 text-sm text-foreground-tertiary">LoRAs are small add-ons for the sound models. Grab some from the Recommended tab or add your own, then pick one under More Options on Create. Each fits one model family: the 2B models (Fast, Quality, Studio), the XL ones, or Flash.</p>
      <LoraBrowser columns="grid-cols-[repeat(auto-fill,minmax(18rem,1fr))]" className="flex-1" />
    </div>
  );
}
