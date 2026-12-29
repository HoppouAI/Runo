import { useState, type DragEvent, type FormEvent } from "react";
import { AudioLines, Folder, LoaderCircle, Piano, RefreshCw, TriangleAlert, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { pickFiles, say } from "../actions";
import { refreshPlugins, usePlugins } from "../engine/plugin-host";
import { addPluginFolder, addPlugins, dropPluginFolder, pickPluginFolder, pluginDrops, pluginFile, type PluginDrop } from "../engine/plugin-library";

const heading = "text-[13px] font-semibold text-foreground-secondary";
const row = "flex min-h-10 items-center gap-2.5 px-3 py-1.5 text-sm";

export function PluginManager({ close }: { close: () => void }) {
  const { stage, plugins, broken, folders, added, windows } = usePlugins();
  const [adding, setAdding] = useState("");
  const [over, setOver] = useState(false);
  const busy = stage === "installing" || stage === "scanning";
  const add = (drops: PluginDrop[]) => void addPlugins(drops, setAdding).catch(say);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOver(false);
    const drops = pluginDrops(e.dataTransfer);
    if (drops.length > 0) add(drops);
    else say(new Error("Drop a .vst3 plugin here"));
  };
  return (
    <Dialog open onOpenChange={(o) => !o && close()} title="VST plugins" description="Studio uses the 64 bit VST3 plugins on the computer that runs Runo." className="h-[min(44rem,90dvh)] max-w-5xl">
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-6 max-md:flex max-md:flex-col max-md:gap-5 max-md:overflow-y-auto max-md:[scrollbar-width:none]">
        <div className="flex min-h-0 flex-col gap-5 md:overflow-y-auto md:[scrollbar-width:none]">
          {windows && (
            <div
              data-audio-drop
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setOver(true);
              }}
              onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
              onDrop={drop}
              className={cn("flex shrink-0 items-center justify-between gap-3 rounded-xl border border-dashed border-border-primary p-4 max-md:flex-col", over && "border-accent-brand bg-background-glass-thin")}
            >
              <span className="flex min-w-0 items-center gap-3 text-sm">
                {adding ? <LoaderCircle size={18} className="shrink-0 animate-spin" /> : <Upload size={18} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary" />}
                <span className="wrap-anywhere">{adding || "Drop a .vst3 here to add it"}</span>
              </span>
              <Button size="sm" variant="standard" disabled={!!adding} onClick={() => pickFiles(".vst3", true, (files) => add(files.map(pluginFile)))}>
                Pick a file
              </Button>
            </div>
          )}
          <section className="flex shrink-0 flex-col gap-2">
            <h3 className={heading}>Folders</h3>
            <div className="divide-y divide-border-primary rounded-xl bg-background-glass-thin">
              {folders.map((path) => (
                <div key={path} className={row}>
                  <Folder size={16} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary" />
                  <span className="min-w-0 flex-1 wrap-anywhere select-text">{path}</span>
                  {windows && added.includes(path) && (
                    <Button size="icon-xs" variant="ghost" aria-label={`Stop looking in ${path}`} title="Stop looking here. The folder itself stays." onClick={() => void dropPluginFolder(path).catch(say)}>
                      <X size={15} />
                    </Button>
                  )}
                </div>
              ))}
            </div>
            {windows && <AddFolder />}
          </section>
        </div>
        <section className="flex min-h-0 flex-col gap-2 max-md:shrink-0">
          <div className="flex h-8 shrink-0 items-center justify-between gap-3">
            <h3 className={heading}>{plugins.length === 0 ? "Plugins" : `Plugins, ${plugins.length}`}</h3>
            <Button size="xs" variant="standard" disabled={busy} onClick={() => void refreshPlugins().catch(say)}>
              <RefreshCw size={14} className={busy ? "animate-spin" : undefined} /> {stage === "installing" ? "Setting up" : busy ? "Looking" : "Look again"}
            </Button>
          </div>
          <div className="min-h-0 divide-y divide-border-primary overflow-y-auto rounded-xl bg-background-glass-thin [scrollbar-width:thin]">
            {plugins.map(({ id, name, maker, instrument }) => {
              const Icon = instrument ? Piano : AudioLines;
              return (
                <div key={id} className={row}>
                  <Icon size={16} strokeWidth={1.75} className="shrink-0 text-foreground-tertiary" />
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                  <span className="shrink-0 truncate text-xs text-foreground-tertiary">{[maker, instrument ? "Instrument" : "Effect"].filter(Boolean).join(", ")}</span>
                </div>
              );
            })}
            {broken.map((text) => (
              <div key={text} className={cn(row, "text-accent-error")}>
                <TriangleAlert size={16} strokeWidth={1.75} className="shrink-0" />
                <span className="min-w-0 flex-1 wrap-anywhere">{text}</span>
              </div>
            ))}
            {plugins.length + broken.length === 0 && <p className="px-3 py-6 text-center text-sm text-foreground-tertiary">{busy ? "Looking for plugins" : "No VST3 plugins in these folders yet"}</p>}
          </div>
        </section>
      </div>
    </Dialog>
  );
}

function AddFolder() {
  const [path, setPath] = useState("");
  const [picking, setPicking] = useState(false);
  const ready = usePlugins((s) => s.stage !== "off");
  const add = (folder: string) => addPluginFolder(folder).then(() => setPath(""));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (path.trim()) void add(path.trim()).catch(say);
  };
  const browse = () => {
    setPicking(true);
    pickPluginFolder()
      .then((folder) => (folder ? add(folder) : undefined))
      .catch(say)
      .finally(() => setPicking(false));
  };
  return (
    <form onSubmit={submit} className="flex items-center gap-2 max-md:flex-wrap">
      <Input aria-label="Folder to add" value={path} onChange={(e) => setPath(e.target.value)} placeholder="Type or paste a folder" className="min-w-0 flex-1" />
      <Button type="submit" size="sm" variant="standard" disabled={!path.trim()}>
        Add
      </Button>
      {ready && (
        <Button type="button" size="sm" variant="standard" disabled={picking} title="Opens a folder window on this computer" onClick={browse}>
          {picking ? "Pick it in the window" : "Browse"}
        </Button>
      )}
    </form>
  );
}
