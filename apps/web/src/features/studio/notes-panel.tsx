import { useLayoutEffect } from "react";
import { maxStudioNotes } from "@runo/shared";
import { LyricsTools } from "./lyrics/lyrics-tools";
import { holdNotesBox,settleNotesCaret } from "./notes-box";
import { Faces } from "./people/faces";
import { OtherCarets, useWritingPeople } from "./people/other-carets";
import { Shell } from "./side-shell";
import { useStudio } from "./studio-store";

const type = "p-4 text-[15px] leading-7 whitespace-pre-wrap wrap-break-word";

function Tools() {
  const people = useWritingPeople();
  return (
    <div className="flex min-w-0 flex-1 items-center justify-end">
      <Writing people={people} />
      <LyricsTools small={people.length > 0} />
    </div>
  );
}

function Writing({ people }: { people: ReturnType<typeof useWritingPeople> }) {
  const typing = people.filter((p) => p.writer.typing).map((p) => p.person.name);
  if (people.length === 0) return null;
  const who = typing.length > 2 ? `${typing.length} people are typing` : typing.length === 2 ? `${typing.join(" and ")} are typing` : typing[0] ? `${typing[0]} is typing` : "";
  return (
    <span className="mr-2 ml-3 flex min-w-0 flex-1 items-center justify-end gap-2.5" aria-live="polite">
      <span className="truncate text-xs text-foreground-tertiary">{who}</span>
      <Faces people={people.map((p) => p.person)} most={3} ring />
    </span>
  );
}

export function NotesPanel() {
  const notes = useStudio((s) => s.doc.notes);
  useLayoutEffect(settleNotesCaret, [notes]);
  return (
    <Shell title="Lyrics and Notes" aside={<Tools />}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="relative min-h-full">
          <div aria-hidden className={`${type} text-transparent`}>
            <OtherCarets text={notes} />
            {"\u200b"}
          </div>
          <textarea
            ref={holdNotesBox}
            aria-label="Lyrics and notes"
            value={notes}
            maxLength={maxStudioNotes}
            onChange={(e) => useStudio.getState().edit((doc) => ({ ...doc, notes: e.target.value }), "notes")}
            placeholder="Write lyrics or anything you want to remember"
            className={`${type} absolute inset-0 size-full resize-none overflow-hidden bg-transparent outline-none placeholder:text-foreground-inactive`}
          />
        </div>
      </div>
    </Shell>
  );
}
