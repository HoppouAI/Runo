import { create } from "zustand";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { typedTitle, useCreateStore } from "@/features/create/create-store";
import type { FormStore } from "@/features/create/form-scope";
import { navigate } from "@/lib/navigate";
import { kinds } from "./note-text";

type Fill = { title: string; lyrics: string; style: string };
type Aimed = Fill & { form: FormStore };

const useFill = create<{ pending: Aimed | null }>(() => ({ pending: null }));

const listed = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

function clashes({ lyrics, style, form }: Aimed) {
  const s = form.getState();
  const differs = (now: string, next: string) => !!next && !!now.trim() && now.trim() !== next;
  return [...(differs(s.lyrics, lyrics) ? ["lyrics"] : []), ...(differs(s.styles, style) ? ["styles"] : [])];
}

function apply({ title, lyrics, style, form }: Aimed) {
  const s = form.getState();
  const named = !!title && !s.audio && !typedTitle(s).trim();
  s.set({
    mode: "advanced",
    ...(lyrics ? { lyrics: lyrics.slice(0, kinds.lyrics.max), instrumental: false } : {}),
    ...(style ? { styles: style.slice(0, kinds.style.max) } : {}),
    ...(named ? { title, writtenTitle: title } : {}),
  });
  if (form === useCreateStore) void navigate("/create");
  const cut = [...(lyrics.length > kinds.lyrics.max! ? ["lyrics"] : []), ...(style.length > kinds.style.max! ? ["style"] : [])];
  if (cut.length) toast.warning(`The ${listed(cut)} did not fit, so the end was left out`);
  else toast.success(`Filled in ${listed([...(lyrics ? ["Lyrics"] : []), ...(style ? ["Styles"] : []), ...(named ? ["Song Title"] : [])])}`);
}

export function fillCreate(fill: Fill, form: FormStore = useCreateStore) {
  const aimed = { ...fill, form };
  if (clashes(aimed).length) useFill.setState({ pending: aimed });
  else apply(aimed);
}

export function FillDialog() {
  const pending = useFill((s) => s.pending);
  const close = () => useFill.setState({ pending: null });
  const what = pending ? listed(clashes(pending)) : "";
  return (
    <Dialog
      open={pending !== null}
      onOpenChange={(open) => !open && close()}
      title={`Replace your ${what || "text"}?`}
      description="You already have something written there. Using this note replaces it."
      footer={
        <>
          <Button variant="tertiary" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              if (pending) apply(pending);
              close();
            }}
          >
            Replace
          </Button>
        </>
      }
    >
      {null}
    </Dialog>
  );
}
