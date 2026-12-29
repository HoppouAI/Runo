import type { z } from "zod";
import type { StudioPluginOpen, StudioPluginWindow } from "@runo/shared";
import { maxPluginState } from "@runo/shared";
import { newId } from "../../db/database";
import { PluginProcess } from "./host";
import { pluginLibrary } from "./library";

const mostOpen = 6;
const forgottenMs = 20_000;

type Open = StudioPluginWindow & { process: PluginProcess; seenAt: number };
const open = new Map<string, Open>();

const viewOf = ({ id, open: on, values, state, error }: Open): StudioPluginWindow => ({ id, open: on, values, state, error });

async function follow(item: Open, spec: object) {
  const { process } = item;
  const hello = await process.hello();
  if (hello.ready) process.send(spec);
  while (item.open) {
    const news = hello.ready ? await process.next() : hello;
    if (news.moved) item.values = { ...item.values, ...(news.moved as Record<string, number>) };
    if (news.closed) {
      const state = String(news.state ?? "");
      item.values = news.values as Record<string, number>;
      item.state = state.length <= maxPluginState ? state : null;
      if (item.state === null) item.error = "This plugin holds more than a project can store, so only its knobs were kept";
      item.open = false;
    }
    if (news.ok === false) {
      item.error = news.error ?? "The window did not open";
      item.open = false;
    }
  }
}

export function openWindow(body: z.output<typeof StudioPluginOpen>): StudioPluginWindow {
  const found = pluginLibrary().file(body.id);
  if (!found) throw new Error("That plugin is not on this server");
  if ([...open.values()].filter((w) => w.open).length >= mostOpen) throw new Error("Close one of the other plugin windows first");
  const item: Open = { id: newId(), open: true, values: {}, state: null, error: "", process: new PluginProcess(), seenAt: Date.now() };
  open.set(item.id, item);
  void follow(item, { job: "window", path: found.path, name: found.pick, values: body.values, state: body.state });
  return viewOf(item);
}

export function windowState(id: string) {
  const item = open.get(id);
  if (!item) return null;
  item.seenAt = Date.now();
  return viewOf(item);
}

export function turnKnobs(id: string, values: Record<string, number>) {
  const item = open.get(id);
  if (!item) return null;
  item.values = { ...item.values, ...values };
  if (item.open) item.process.send({ turn: values });
  return viewOf(item);
}

export function closeWindow(id: string) {
  open.get(id)?.process.send(null);
}

export async function pickFolder() {
  const process = new PluginProcess();
  try {
    const hello = await process.hello();
    if (!hello.ready) throw new Error(hello.error || "The folder picker did not open");
    process.send({ job: "folder" });
    const picked = await process.next();
    if (!picked.ok) throw new Error("The folder picker did not open, type the folder instead");
    return String(picked.folder ?? "");
  } finally {
    process.stop();
  }
}

setInterval(() => {
  for (const item of open.values()) {
    if (Date.now() - item.seenAt < forgottenMs) continue;
    item.process.stop();
    open.delete(item.id);
  }
}, 5000).unref();
