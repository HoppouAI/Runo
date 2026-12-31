import { useEffect, useState } from "react";
import { Check, CircleAlert, RotateCw, X } from "lucide-react";
import { maxLinkMinutes, maxLinks } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { IconButton } from "./controls";
import { dropLink, forgetLinks, importLinks, readLinks, retryLink, useLinks, useLinksGoing, type LinkItem } from "./link-import";
import { useStudio } from "./studio-store";

const short = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

function LinkRow({ item }: { item: LinkItem }) {
  const { key, url, title, doing, progress, state, error } = item;
  const percent = Math.round(progress * 100);
  return (
    <li className="flex items-center gap-3 rounded-xl bg-background-fog-thin py-2 pr-2 pl-3.5">
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-sm font-medium" title={url}>
          {title || short(url)}
        </span>
        {state === "going" && (
          <span role="progressbar" aria-label={title || short(url)} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-1 overflow-hidden rounded-full bg-background-glass-thick">
            <span className="block h-full rounded-full bg-accent-brand transition-[width] duration-300" style={{ width: `${percent}%` }} />
          </span>
        )}
        <span className={cn("text-xs tabular-nums", state === "failed" ? "text-accent-error" : "text-foreground-tertiary")}>{state === "failed" ? error : state === "done" ? "Added on a new track" : progress > 0 ? `${doing}, ${percent}%` : doing}</span>
      </span>
      {state === "done" && <Check size={17} className="mx-2 shrink-0 text-accent-success" />}
      {state === "failed" && (
        <>
          <CircleAlert size={17} className="shrink-0 text-accent-error" />
          <IconButton label="Try again" onClick={() => retryLink(key)}>
            <RotateCw size={15} />
          </IconButton>
        </>
      )}
      {state !== "done" && (
        <IconButton label={state === "going" ? "Stop" : "Remove"} onClick={() => dropLink(key)}>
          <X size={16} />
        </IconButton>
      )}
    </li>
  );
}

export function LinkDialog({ close }: { close: () => void }) {
  const [text, setText] = useState("");
  const projectId = useStudio((s) => s.projectId);
  const items = useLinks((s) => s.items).filter((i) => i.projectId === projectId);
  const { links, bad, extra } = readLinks(text);
  const going = items.some((i) => i.state === "going");
  const typed = text.trim() !== "";
  useEffect(() => {
    useLinks.setState({ open: true });
    return () => {
      useLinks.setState({ open: false });
      forgetLinks();
    };
  }, []);
  const start = () => {
    if (links.length === 0) return;
    forgetLinks();
    importLinks(links);
    setText("");
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && close()}
      title="Import Audio From URL"
      description="YouTube, SoundCloud, Bandcamp, a direct link to an audio file, and most other sites with something to play."
      className="max-h-[90dvh] max-w-lg"
      footer={
        <>
          <Button variant="tertiary" onClick={close}>
            {items.length > 0 ? "Close" : "Cancel"}
          </Button>
          <Button variant="aura" disabled={links.length === 0} onClick={start}>
            {links.length > 1 ? `Import ${links.length} Links` : "Import"}
          </Button>
        </>
      }
    >
      <div className="-mx-1 flex min-h-0 flex-col gap-3 overflow-y-auto px-1 pt-1 pb-0.5">
        <Textarea
          autoFocus
          aria-label="Links"
          spellCheck={false}
          placeholder="Paste a link, or several with one on each line"
          className="shrink-0 wrap-anywhere"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            start();
          }}
        />
        <p role="status" className={cn("px-1 text-xs leading-relaxed", typed && bad > 0 ? "text-accent-error" : "text-foreground-tertiary")}>
          {typed && bad > 0
            ? links.length === 0
              ? "That does not look like a link."
              : `${bad} of these ${bad === 1 ? "does" : "do"} not look like a link and will be skipped.`
            : extra > 0
              ? `Only the first ${maxLinks} get imported at once.`
              : `Each link lands on its own track at the playhead, up to ${maxLinkMinutes} minutes long. Playlists give you the first one.`}
        </p>
        {items.length > 0 && (
          <ul className="flex flex-col gap-2">
            {items.map((item) => (
              <LinkRow key={item.key} item={item} />
            ))}
          </ul>
        )}
        {going && <p className="px-1 text-xs text-foreground-tertiary">You can close this and keep working, they show up when they are ready.</p>}
      </div>
    </Dialog>
  );
}

export function LinkNote() {
  const going = useLinksGoing();
  if (going.length === 0) return null;
  const percent = Math.round((going.reduce((sum, i) => sum + i.progress, 0) / going.length) * 100);
  const label = going.length > 1 ? `Importing ${going.length} links` : `Importing ${going[0]?.title || "a link"}`;
  return (
    <span className="flex min-w-0 items-center gap-2 text-xs text-foreground-secondary" role="status">
      <span className="truncate">{label}</span>
      <span className="shrink-0 tabular-nums">{percent}%</span>
    </span>
  );
}
