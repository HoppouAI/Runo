import { z } from "zod";

export const pluginPrefix = "vst:";
export const maxPluginState = 400_000;
export const pluginRate = 48000;
export const pluginBlock = 1024;
export const maxPluginSeconds = 30 * 60;

export type StudioPluginKnob = { key: string; label: string; unit: string; value: number; menu: boolean; texts: string[] };
export type StudioPluginInfo = { id: string; name: string; maker: string; category: string; instrument: boolean };
export type StudioPlugin = StudioPluginInfo & { params: StudioPluginKnob[] };
export type StudioPluginLibrary = {
  stage: "off" | "installing" | "scanning" | "ready";
  error: string;
  plugins: StudioPluginInfo[];
  broken: string[];
  folders: string[];
  added: string[];
  windows: boolean;
  manage: boolean;
};

const unit = z.number().min(0).max(1);
const settings = z.record(z.string().max(40), unit);
const state = z.string().max(maxPluginState).default("");

export const StudioPluginRun = z.object({
  id: z.string().max(40),
  frames: z.number().int().min(1).max(maxPluginSeconds * pluginRate),
  values: settings.default({}),
  state,
  rides: z.record(z.string().max(40), z.array(unit).max(100_000)).default({}),
  notes: z.array(z.tuple([z.number().min(0), z.number().min(0), z.number().int().min(0).max(127), z.number().int().min(1).max(127)])).max(50_000).default([]),
});
export type StudioPluginRun = z.output<typeof StudioPluginRun>;

export const StudioPluginOpen = z.object({ id: z.string().max(40), values: settings.default({}), state });
export type StudioPluginOpen = z.input<typeof StudioPluginOpen>;
export const StudioPluginTurn = z.object({ values: settings });
export const StudioPluginFolder = z.object({ path: z.string().trim().min(1).max(1000) });
export const maxPluginFiles = 3000;
export const StudioPluginUpload = z.object({ chunkId: z.string().max(80), files: z.array(z.object({ path: z.string().min(1).max(400), size: z.number().int().min(0) })).min(1).max(maxPluginFiles) });
export type StudioPluginUpload = z.output<typeof StudioPluginUpload>;
export type StudioPluginWindow = { id: string; open: boolean; values: Record<string, number>; state: string | null; error: string };

export function packPluginRun(run: StudioPluginRun, audio: Float32Array | null) {
  const head = new TextEncoder().encode(JSON.stringify(run));
  const skip = 4 + Math.ceil(head.length / 4) * 4;
  const out = new Uint8Array(skip + (audio?.byteLength ?? 0));
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.fill(32, 4, skip);
  out.set(head, 4);
  if (audio) out.set(new Uint8Array(audio.buffer, audio.byteOffset, audio.byteLength), skip);
  return out;
}

export function unpackPluginRun(bytes: Uint8Array) {
  if (bytes.length < 4) return null;
  const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  const skip = 4 + Math.ceil(size / 4) * 4;
  if (skip > bytes.length) return null;
  try {
    return { head: JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + size))) as unknown, audio: bytes.subarray(skip) };
  } catch {
    return null;
  }
}
