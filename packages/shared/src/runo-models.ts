import { z } from "zod";

export const runoModelBytes: Record<string, number> = {
  "acestep-v15-xl-hoppouai-fast-v1-Q8_0.gguf": 5305828768,
  "acestep-v15-xl-hoppouai-v1-Q8_0.gguf": 5305828768,
  "acestep-v15-xl-hoppouai-v2-Q8_0.gguf": 5305829088,
  "acestep-v15-xl-turbostudio-Q8_0.gguf": 5305828800,
  "common/flash-audiotok-v1-f16.gguf": 868580032,
  "common/sheetsage2-f16.gguf": 1357653312,
  "common/sheetsage2-refined-f16.gguf": 1417371584,
  "common/yue2-audiotok-f16.gguf": 1209265792,
  "common/yue2-audiotok-wannabe-v3-f16.gguf": 868580096,
  "common/lyrics-ctc-f16.gguf": 1167527776,
  "common/hsvc-shared.gguf": 211164640,
  "common/hsvc-rmvpe.gguf": 182032416,
  "common/rvc-contentvec.gguf": 207234944,
  "common/studio-afx-rep.gguf": 159882336,
  "common/studio-fx-encoder.gguf": 169129024,
  "rvc/rvc-base-original-32k.gguf": 216640096,
  "rvc/rvc-base-original-40k.gguf": 215796320,
  "rvc/rvc-base-original-48k.gguf": 218155616,
  "rvc/rvc-base-titan-32k.gguf": 216640096,
  "rvc/rvc-base-titan-40k.gguf": 215796320,
  "rvc/rvc-base-titan-48k.gguf": 218155616,
  "rvc/rvc-base-ov2super-32k.gguf": 216640064,
  "rvc/rvc-base-ov2super-40k.gguf": 215796288,
  "flash/audiotok-proj.gguf": 34637312,
  "flash/decoder.gguf": 724317600,
  "flash/dit.gguf": 5930142496,
  "flash/drafter-Q8_0.gguf": 1188973824,
  "flash/encoder.gguf": 191639488,
  "flash/encoder-ms2.gguf": 82113600,
  "flash/hissyfilter.gguf": 950688,
  "flash/lm-Q4_K_M.gguf": 1547020160,
  "flash/lm-Q8_0.gguf": 2293199008,
  "flash/lm-audiotok.gguf": 4119343648,
  "flash/lm-audiotok-Q8_0.gguf": 2293199008,
  "flash/audiotok-lora.safetensors": 125070624,
  "flash/lm-king-balance-Q4_K_M.gguf": 1547020128,
  "flash/lm-king-balance-Q8_0.gguf": 2293198976,
  "flash/lm-king-balance.gguf": 4119343616,
  "flash/lm-king-diverse-Q4_K_M.gguf": 1547020160,
  "flash/lm-king-diverse-Q8_0.gguf": 2293199008,
  "flash/lm-king-diverse.gguf": 4119343648,
  "flash/lm.gguf": 4119343648,
  "flash/translator.gguf": 85589600,
  "yue2/yue2-3b-q8_0.gguf": 3807465536,
  "yue2/yue2-ftw-4.6b-q8_0.gguf": 4877374880,
  "yue2/yue2-vae-f16.gguf": 265381536,
  "yue2/yue2-vae-legacy-f16.gguf": 265381536,
  "stem-fission-small-F16.gguf": 889184576,
  "stem-fission-large-F16.gguf": 2073724288,
  "stem-fission-dereverb-F16.gguf": 1820221856,
  "bs-roformer-vocals-viperx1297-F16.gguf": 320243680,
  "bs-roformer-karaoke-becruily-F16.gguf": 102482912,
  "bs-roformer-sw6-jarredou-F16.gguf": 350421376,
  "bs-roformer-dereverb-anvuew-F16.gguf": 102482912,
};

export const runoFileBytes = (path: string) => runoModelBytes[path] ?? 0;

export const RunoFilesBody = z.object({
  files: z
    .array(z.object({ path: z.string().regex(/^((common|flash|yue2|rvc)\/|stem-fission-|bs-roformer-)[\w.+-]+\.gguf$/), label: z.string().min(1).max(80) }))
    .min(1)
    .max(20),
});
export type RunoFilesBody = z.infer<typeof RunoFilesBody>;
