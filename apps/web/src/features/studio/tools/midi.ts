import { z } from "zod";
import { connectorTool, type StudioHost } from "@runo/shared";
import { partsFrom, withMidi } from "../midi-tracks";
import { secondsPerBeat } from "../model";
import { maxTracks } from "../split-doc";
import { clipField, fail, findClip, projectField } from "./spec";
import { applied } from "./view";

const modes = { instrument: "notes", drums: "drums", full_mix: "mix" } as const;

export const midiTools = [
  connectorTool({
    name: "studio_audio_to_midi",
    title: "Turn a recording into MIDI",
    description:
      "Listen to an audio clip and write its notes on new instrument tracks right below it. instrument: one instrument, chords work. drums: every hit on a drum kit. full_mix: one track per instrument plus drums in a new folder, stems done one by one usually come out cleaner. For a single voice use studio_vocals_to_notes.",
    input: {
      project: projectField,
      clip: clipField,
      what: z.enum(["instrument", "drums", "full_mix"]).describe("What is in the recording"),
      mute_original: z.boolean().default(false).describe("Mute the track the clip is on"),
    },
    run: (a, host: StudioHost) => {
      const { region } = findClip(host.project(a.project).doc, a.clip);
      const { assetId } = region;
      if (region.kind !== "audio" || !assetId) return fail(`"${region.name}" is not audio`);
      return host.settle(`Finding notes in ${region.name}`, async (inner) => {
        const mode = modes[a.what];
        const [heard, source] = await Promise.all([inner.hearNotes({ assetId, mode }), inner.asset(assetId)]);
        return applied(inner, a.project, `MIDI from ${region.name}`, (doc) => {
          const { region: now, track } = findClip(doc, region.id);
          if (now.assetId !== assetId) return fail("That clip was changed while listening, try again");
          if (doc.tracks.length >= maxTracks) return fail(`A project can have ${maxTracks} tracks`);
          const parts = partsFrom([now], new Map([[assetId, heard]]), secondsPerBeat(doc.bpm), () => source.seconds);
          if (parts.length === 0) return fail("No notes were heard in that clip");
          return withMidi(doc, track.id, parts, { kind: mode, mute: a.mute_original }).doc;
        });
      });
    },
  }),
];
