import { z } from "zod";
import { RemoveKind } from "./stems";

export const voiceSharedFile = "common/hsvc-shared.gguf";
export const voicePitchFile = "common/hsvc-rmvpe.gguf";
export const voiceContentFile = "common/rvc-contentvec.gguf";
export const voiceFiles = [
  { path: voiceSharedFile, label: "Voice converter" },
  { path: voicePitchFile, label: "Voice pitch model" },
  { path: voiceContentFile, label: "RVC content model" },
];
export const voicePitchMax = 24;
export const voiceClipMinutes = 10;
export const voiceSeedMax = 0xffffffff;

export const VoiceKind = z.enum(["hsvc", "rvc"]);
export type VoiceKind = z.infer<typeof VoiceKind>;
export const voiceKindLabel: Record<VoiceKind, string> = { hsvc: "HSVC", rvc: "RVC" };

export const VoiceModel = z.object({
  id: z.string(),
  kind: VoiceKind.default("hsvc"),
  name: z.string(),
  notes: z.string().default(""),
  speakers: z.array(z.string()).default([]),
  indexed: z.boolean().default(false),
  epoch: z.number().default(0),
  step: z.number().default(0),
  trainedOn: z.number().default(0),
  bytes: z.number().default(0),
  favorite: z.boolean().default(false),
  uses: z.number().default(0),
  createdAt: z.string(),
});
export type VoiceModel = z.infer<typeof VoiceModel>;

export const VoiceSetup = z.enum(["ready", "engine", "update", "model"]);
export type VoiceSetup = z.infer<typeof VoiceSetup>;

export type VoiceModelList = { voices: VoiceModel[]; setup: VoiceSetup; missing: string[]; rvcProblem: string };

export const voiceSetupProblem: Record<VoiceSetup, string> = {
  ready: "",
  engine: "Finish setup first, the engine is not installed",
  update: "Your engine is too old for voice conversion, run Setup again to update it",
  model: "The voice converter is not downloaded yet, get it from the Voice Conversion page or in Settings",
};

export const VoiceModelPatch = z.object({ name: z.string().trim().min(1).max(80), notes: z.string().trim().max(500), favorite: z.boolean() }).partial();
export type VoiceModelPatch = z.infer<typeof VoiceModelPatch>;

export const VoiceModelUpload = z.object({ chunkId: z.string().min(1), indexId: z.string().min(1).optional() });

export const VoiceSettings = z.object({
  pitch: z.number().min(-voicePitchMax).max(voicePitchMax).default(0),
  index: z.number().int().min(0).max(100).default(0),
  rvcIndex: z.number().int().min(0).max(100).default(75),
  protect: z.number().int().min(0).max(100).default(34),
  loudness: z.number().int().min(0).max(100).default(0),
  breath: z.number().int().min(0).max(200).default(100),
  speaker: z.number().int().min(0).max(1000).default(0),
  seed: z.number().int().min(-1).max(voiceSeedMax).default(-1),
});
export type VoiceSettings = z.infer<typeof VoiceSettings>;
export const defaultVoiceSettings: VoiceSettings = VoiceSettings.parse({});

export const voiceTuned = (s: VoiceSettings) => (Object.keys(defaultVoiceSettings) as (keyof VoiceSettings)[]).some((k) => k !== "pitch" && s[k] !== defaultVoiceSettings[k]);

export const fitVoice = (s: VoiceSettings, voice: Pick<VoiceModel, "indexed" | "speakers">): VoiceSettings => ({ ...s, ...(voice.indexed ? {} : { index: 0, rvcIndex: 0 }), speaker: Math.min(s.speaker, Math.max(0, voice.speakers.length - 1)) });

export const VoiceSource = z.enum(["vocals", "song"]);
export type VoiceSource = z.infer<typeof VoiceSource>;

export const VoiceConvertRequest = z.object({
  voiceId: z.string().min(1),
  songId: z.string().min(1),
  source: VoiceSource.default("vocals"),
  music: z.boolean().default(true),
  leadOnly: z.boolean().default(false),
  dry: z.boolean().default(false),
  title: z.string().trim().max(120).default(""),
  workspaceId: z.string().default("default"),
  settings: VoiceSettings.prefault({}),
});
export type VoiceConvertRequest = z.input<typeof VoiceConvertRequest>;

const StudioRemake = z.object({
  projectId: z.string().min(1).max(64),
  name: z.string().trim().max(160).default(""),
  assetIds: z.array(z.string().min(1).max(64)).min(1).max(20),
  seconds: z.number().min(0).max(100_000).default(0),
});
export type StudioRemake = z.input<typeof StudioRemake>;

export const StudioVoiceRequest = StudioRemake.extend({ voiceId: z.string().min(1), dry: z.boolean().default(false), settings: VoiceSettings.prefault({}) });
export type StudioVoiceRequest = z.input<typeof StudioVoiceRequest>;

export const StudioDryRequest = StudioRemake.extend({ reverb: z.boolean().default(false), remove: RemoveKind.default("reverb") });
export type StudioDryRequest = z.input<typeof StudioDryRequest>;

export const voicePitchText = (pitch: number) => (pitch === 0 ? "Same key" : pitch % 12 === 0 ? `${Math.abs(pitch) / 12 === 1 ? "An octave" : `${Math.abs(pitch) / 12} octaves`} ${pitch > 0 ? "up" : "down"}` : `${pitch > 0 ? "+" : ""}${pitch} semitone${Math.abs(pitch) === 1 ? "" : "s"}`);
