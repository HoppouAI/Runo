import { existsSync } from "node:fs";
import { ZodError } from "zod";
import { ConnectorError, type Job, type Song, type StudioAsset, type StudioExported, type StudioExportState, type StudioHeard, type StudioHeardVoice, type StudioHost, type StudioMidiState, type StudioMixPart, studioRefusals, type StudioProject, type StudioRight, type StudioSource, type StudioSplitStart } from "@runo/shared";
import { measureLoudness, toMonoPcm } from "../audio/ffmpeg";
import { assetPath, studioSplitState } from "../engine/studio-split";
import { studioExports } from "../studio/exports";
import { copyProject, throwAway } from "../studio/keep";
import { listenTo } from "../studio/listen";
import { studioMidi } from "../studio/midi-jobs";
import type { Host } from "./host";

const lengths = new Map<string, number>();
const lengthRate = 8000;
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const gone = (what: string): never => {
  throw new ConnectorError(`There is no ${what} with that id`);
};

export function studioHost(host: Host): StudioHost {
  const { ctx, user } = host;
  const page = (id: string) => `${host.base}/studio/${id}`;
  const tell = (project: StudioProject, label: string) => {
    ctx.events.emit({ type: "studio", projectId: project.id, rev: project.rev, label, gone: false }, ctx.studio.people.everyone(project.id));
    return project;
  };

  const need = (id: string, right: StudioRight) => {
    if (ctx.studio.can(id) && !ctx.studio.may(id, right)) throw new ConnectorError(studioRefusals[right]);
  };

  const fileOf = (id: string) => {
    const asset = ctx.studio.asset(id);
    const path = asset && assetPath(asset);
    return asset && path && existsSync(path) ? { asset, path } : gone("Studio sound");
  };

  const source = async (id: string): Promise<StudioSource> => {
    const { asset, path } = fileOf(id);
    const seconds = lengths.get(id) ?? (await toMonoPcm(path, lengthRate)).length / 2 / lengthRate;
    lengths.set(id, seconds);
    return { id, name: asset.name, seconds };
  };

  const render = async (inner: Host, wish: { doc: StudioProject["doc"]; parts: Parameters<StudioHost["measure"]>[1] }, tellOn: (ratio: number) => void) => {
    const first = await inner.api<StudioExportState>("POST", "/studio/exports", { doc: { ...wish.doc, notes: "" }, parts: wish.parts });
    for (let state = first; ; ) {
      if (state.stage === "failed") throw new ConnectorError(state.error || "The export did not work");
      if (state.stage === "done") return first.id;
      if (inner.signal.aborted) {
        studioExports().drop(first.id, user.id);
        throw new ConnectorError("Cancelled");
      }
      tellOn(state.progress);
      await nap(500);
      state = await inner.api<StudioExportState>("GET", `/studio/exports/${first.id}`);
    }
  };

  return {
    base: host.base,
    page,
    projects: () => ctx.studio.list(),
    project: (id) => ctx.studio.get(id) ?? gone("Studio project"),
    create: (title, doc) => ctx.studio.create(title, doc),
    edit: (id, label, change) => {
      need(id, "edit");
      try {
        return tell(ctx.studio.change(id, change, { source: "connector", label: label.slice(0, 200) }) ?? gone("Studio project"), label);
      } catch (err) {
        if (!(err instanceof ZodError)) throw err;
        const [first] = err.issues;
        throw new ConnectorError(`That would not fit in a project, nothing was changed: ${first?.path.join(" ") ?? ""} ${first?.message ?? ""}`);
      }
    },
    rename: (id, title) => {
      need(id, "edit");
      const saved = ctx.studio.save(id, { title });
      if (!saved || saved === "changed") return gone("Studio project");
      ctx.events.emit({ type: "studio", projectId: id, rev: saved.rev, label: "Renamed", gone: false }, ctx.studio.people.everyone(id));
    },
    duplicate: async (id) => {
      need(id, "copy");
      return copyProject(ctx, ctx.studio.get(id) ?? gone("Studio project"));
    },
    remove: async (id) => {
      if (!ctx.studio.get(id)) return gone("Studio project");
      if (!throwAway(ctx, id)) throw new ConnectorError("Someone shared that project, only its owner can delete it");
    },
    history: (id) => ctx.studio.history(id),
    undo: (id, steps) => {
      need(id, "edit");
      const done = ctx.studio.undo(id, steps) ?? gone("Studio project");
      if (done.labels.length > 0) tell(done.project, "Undo");
      return done;
    },
    asset: source,
    song: async (id) => {
      const { song } = await host.api<{ song: Song }>("GET", `/songs/${id}`);
      const asset = await host.api<StudioAsset>("POST", "/studio/assets/from-song", { songId: id });
      const { title, bpm, keyscale, timesignature, lyrics, instrumental } = song;
      return { ...(await source(asset.id)), title, bpm, keyscale, timesignature, lyrics, instrumental };
    },
    split: (assetId, wish) => host.api<StudioSplitStart>("POST", `/studio/assets/${assetId}/separate`, wish),
    settleSplit: (projectId, jobId, settle) => {
      const watch = async () => {
        for (;;) {
          await nap(2000);
          const { stage, ready } = studioSplitState(ctx, jobId);
          if (stage !== "done" && stage !== "failed" && stage !== "cancelled") continue;
          const project = ctx.studio.change(projectId, (doc) => settle(doc, stage === "done", ready));
          if (project) tell(project, "Stems");
          return;
        }
      };
      void watch().catch((err: unknown) => console.error("studio split did not settle", err));
    },
    settle: (label, work) => host.settle(label, (inner) => work(studioHost(inner))),
    export: async ({ doc, parts, title, library }) => {
      const id = await render(host, { doc, parts }, (ratio) => host.progress("Rendering", ratio));
      if (!library) return { files: parts.map((p, i) => ({ name: `${p.name}.wav`, link: host.link("api", `/studio/exports/${id}/files/${i}`, `${p.name}.wav`, 1) })) } satisfies StudioExported;
      const { chunkId } = await host.api<{ chunkId: string }>("POST", `/studio/exports/${id}/chunk`);
      const made = await host.api<{ song: Song; job: Job }>("POST", "/uploads/chunked", { chunkId, title, skipAnalysis: true, normalize: false });
      studioExports().drop(id, user.id);
      return { files: [], song: { id: made.song.id, job: made.job.id } };
    },
    hear: (id, from, to) => listenTo<StudioHeard>({ path: fileOf(id).path, want: "sound", from, to }),
    hearVoice: (id) => listenTo<StudioHeardVoice>({ path: fileOf(id).path, want: "voice" }),
    hearNotes: async (wish) => {
      let state = await host.api<StudioMidiState>("POST", "/studio/midi", wish);
      const { id } = state;
      try {
        while (state.stage === "waiting" || state.stage === "running") {
          if (host.signal.aborted) throw new ConnectorError("Cancelled");
          host.progress("Finding notes", state.progress);
          await nap(400);
          state = await host.api<StudioMidiState>("GET", `/studio/midi/${id}`);
        }
      } finally {
        studioMidi().drop(id, user.id);
      }
      if (state.stage === "failed") throw new ConnectorError(state.error || "The notes could not be found");
      return state.tracks;
    },
    measure: async (doc, parts) => {
      const id = await render(host, { doc, parts }, (ratio) => host.progress("Listening to the mix", ratio * 0.8));
      try {
        const barSeconds = (doc.beatsPerBar * 60) / doc.bpm;
        return await Promise.all(
          parts.map(async (part, i): Promise<StudioMixPart> => {
            const file = studioExports().file(id, user.id, i);
            if (!file) throw new ConnectorError("The render was lost, try again");
            const [mix, loud] = await Promise.all([listenTo<Omit<StudioMixPart, "name" | "lufs" | "peakDb">>({ path: file.path, want: "mix", barSeconds }, false), measureLoudness(file.path)]);
            const round = (x: number) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : -100);
            return { name: part.name, lufs: round(loud.lufs), peakDb: round(loud.peak), ...mix };
          }),
        );
      } finally {
        studioExports().drop(id, user.id);
      }
    },
  };
}
