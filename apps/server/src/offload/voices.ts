import { createHash } from "node:crypto";
import { existsSync, mkdirSync, utimesSync } from "node:fs";
import { readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { voiceClipMinutes, voicePitchMax, voiceSeedMax } from "@runo/shared";
import { z } from "zod";
import { paths } from "../config";
import type { AppContext } from "../context";
import { mainDevice } from "../engine/devices";
import { convertVoice } from "../engine/voice-client";
import { voiceSharedPath } from "../setup/runo-manifest";

const keepMs = 7 * 24 * 3600 * 1000;
const mostVoiceBytes = 1024 ** 3;
const mostAudioBytes = (voiceClipMinutes * 60 + 5) * 48000 * 4;
const Knobs = z.object({ pitch: z.number().min(-voicePitchMax).max(voicePitchMax), index: z.number().min(0).max(1), breath: z.number().min(0).max(2), protect: z.number().min(0).max(0.5).default(0.33), loudness: z.number().min(0).max(1).default(0), speaker: z.number().int().min(0).max(1000), seed: z.number().int().min(0).max(voiceSeedMax) });

const file = (id: string) => resolve(paths.servedVoices, `${id}.gguf`);

async function sweep() {
  for (const name of await readdir(paths.servedVoices).catch(() => [])) {
    const path = resolve(paths.servedVoices, name);
    const seen = await stat(path).catch(() => null);
    if (seen && Date.now() - seen.mtimeMs > keepMs) await rm(path, { force: true });
  }
}

export function serveVoices(app: Hono, ctx: AppContext, hooks: { room: () => Promise<void>; touch: () => void }) {
  mkdirSync(paths.servedVoices, { recursive: true });
  void sweep();
  setInterval(() => void sweep(), 6 * 3600 * 1000).unref();

  app.get("/voices/:id{[0-9a-f]{64}}", (c) => c.json({ have: existsSync(file(c.req.param("id"))) }));

  app.put("/voices/:id{[0-9a-f]{64}}", bodyLimit({ maxSize: mostVoiceBytes, onError: (c) => c.json({ error: "That voice is too big" }, 413) }), async (c) => {
    const id = c.req.param("id");
    const voice = Buffer.from(await c.req.arrayBuffer());
    if (createHash("sha256").update(voice).digest("hex") !== id) return c.json({ error: "The voice did not arrive in one piece" }, 503);
    const part = `${file(id)}.${crypto.randomUUID()}.part`;
    await writeFile(part, voice);
    await rename(part, file(id));
    return c.json({ have: true });
  });

  app.get("/voice/status", async (c) => {
    if (!ctx.runo.isReady()) return c.json({});
    const res = await fetch(`${ctx.runo.base()}/voice/status`, { signal: AbortSignal.timeout(3000) }).catch(() => null);
    return c.json(res?.ok ? await res.json() : {});
  });

  app.post("/voice/convert", bodyLimit({ maxSize: mostAudioBytes, onError: (c) => c.json({ error: "That audio is too long" }, 413) }), async (c) => {
    const id = /^[0-9a-f]{64}$/.exec(c.req.query("voice") ?? "")?.[0];
    let raw: unknown = null;
    try {
      raw = JSON.parse(c.req.query("knobs") ?? "");
    } catch {
      raw = null;
    }
    const knobs = Knobs.safeParse(raw);
    if (!id || !knobs.success) return c.json({ error: "That request makes no sense" }, 400);
    if (!existsSync(file(id))) return c.json({ error: "The voice is not on that server anymore" }, 503);
    const pcm = Buffer.from(await c.req.arrayBuffer());
    if (!pcm.length || pcm.length % 4) return c.json({ error: "The audio did not arrive in one piece" }, 503);
    const now = new Date();
    utimesSync(file(id), now, now);
    hooks.touch();
    try {
      await hooks.room();
      await ctx.runo.ensure();
      const device = mainDevice(ctx.settings.server());
      const made = await convertVoice(ctx.runo.base(), pcm, { ...knobs.data, file: file(id), shared: voiceSharedPath(), ...(device ? { device } : {}) }, c.req.raw.signal, hooks.touch);
      return c.body(new Uint8Array(made), 200, { "content-type": "application/octet-stream" });
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 503);
    } finally {
      hooks.touch();
    }
  });
}
