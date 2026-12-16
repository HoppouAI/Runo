import { useState } from "react";
import { defaultShareOptions, type ShareOptions, type SongSummary } from "@runo/shared";
import { Copy, Link2, RefreshCw } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SwitchRow } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { useResetShare, useSaveShare, useShareUrl, useSongShare, useStopShare } from "./use-share";

export async function copyText(text: string) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.append(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  if (!ok) throw new Error("Could not copy, select the link and copy it by hand");
}

const rows: { key: keyof ShareOptions; title: string; body: string }[] = [
  { key: "allowDownload", title: "Allow downloads", body: "Anyone with the link can save the MP3" },
  { key: "allowRemix", title: "Allow remixing", body: "People signed in to this Runo server can copy it into their library and make covers of it" },
  { key: "showPrompt", title: "Show styles and lyrics", body: "Turn off to share only the audio, title and art" },
  { key: "showOrigin", title: "Show remix origin", body: "Shows the song this one was made from, linked if that one is shared too" },
];

export function ShareDialog({ song, open, onOpenChange }: { song: SongSummary; open: boolean; onOpenChange: (open: boolean) => void }) {
  const share = useSongShare(song.id, open);
  const save = useSaveShare(song.id);
  const reset = useResetShare(song.id);
  const stop = useStopShare(song.id);
  const shareUrl = useShareUrl();
  const [draft, setDraft] = useState<ShareOptions>(defaultShareOptions);
  const current = share.data ?? null;
  const options = current ?? draft;
  const url = current ? shareUrl(current.token) : "";
  const busy = save.isPending || reset.isPending || stop.isPending;

  const toggle = (key: keyof ShareOptions, value: boolean) => {
    if (!current) return setDraft((d) => ({ ...d, [key]: value }));
    save.mutate({ [key]: value }, { onError: (err) => toast.error(err.message) });
  };
  const copy = (link: string) => void copyText(link).then(() => toast.success("Link copied"), (err: Error) => toast.error(err.message));
  const create = () => save.mutate(draft, { onSuccess: (s) => copy(shareUrl(s.token)), onError: (err) => toast.error(err.message) });

  const footer = current ? (
    <>
      <Button variant="danger" size="sm" disabled={busy} onClick={() => stop.mutate(undefined, { onSuccess: () => toast.info("Sharing stopped, the link no longer works"), onError: (err) => toast.error(err.message) })} className="mr-auto">
        Stop Sharing
      </Button>
      <Button variant="standard" size="sm" disabled={busy} onClick={() => reset.mutate(undefined, { onSuccess: (s) => copy(shareUrl(s.token)), onError: (err) => toast.error(err.message) })}>
        <RefreshCw size={14} strokeWidth={1.75} />
        New Link
      </Button>
      <Button variant="primary" size="sm" onClick={() => copy(url)}>
        <Copy size={14} strokeWidth={1.75} />
        Copy Link
      </Button>
    </>
  ) : (
    <Button variant="primary" size="sm" disabled={busy || share.isPending || song.status !== "done"} onClick={create}>
      <Link2 size={14} strokeWidth={1.75} />
      Create Link
    </Button>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={`Share ${song.title}`} description={current ? "Anyone with this link can listen, no account needed." : "Makes a link anyone can open to listen, no account needed."} footer={footer}>
      {current && <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Share link" className="font-mono text-xs" />}
      <div className="flex flex-col divide-y divide-border-primary">
        {rows.map((r) => (
          <SwitchRow key={r.key} title={r.title} body={r.body} label={r.title} checked={options[r.key]} disabled={busy} onChange={(v) => toggle(r.key, v)} />
        ))}
      </div>
      {current && <p className="text-xs text-foreground-tertiary">New Link replaces this address, anyone holding the old one loses access.</p>}
    </Dialog>
  );
}
