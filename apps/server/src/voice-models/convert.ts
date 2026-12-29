import { packTensor, readGguf, writeGguf, type GgufValue } from "./gguf";
import { voiceLayout, voiceShape } from "./layout";
import { VoiceFileError } from "./pickle";
import { openPth, type Floats } from "./pth";
import { filterTables, frequencyCoords } from "./tables";

export type VoiceFacts = { name: string; speakers: string[]; indexed: boolean; epoch: number; step: number; trainedOn: number };

const maxSpeakers = 512;
const maxIndex = 65536;
const wrongLayout = () => new VoiceFileError("That voice was made with a different HSVC version, Runo needs one trained with HSVC v5 at 48 kHz");

const asMap = (v: unknown) => (v instanceof Map ? (v as Map<unknown, unknown>) : null);
const asCount = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(0xffffffff, Math.round(v))) : 0);
const asName = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 80) : "");

function clock(v: unknown) {
  const m = typeof v === "string" ? /^(\d+):(\d+):(\d+)/.exec(v) : null;
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0;
}

function swapLast({ shape, data }: Floats): Floats {
  const [a, b, h, w] = shape as [number, number, number, number];
  const out = new Float32Array(data.length);
  for (let i = 0; i < a * b; i++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[i * h * w + x * h + y] = data[i * h * w + y * w + x] as number;
  return { shape: [a, b, w, h], data: out };
}

function rows({ shape, data }: Floats, ids: number[]): Floats {
  const width = shape[1] ?? 0;
  if (shape.length !== 2 || ids.some((i) => i >= (shape[0] ?? 0))) throw wrongLayout();
  const out = new Float32Array(ids.length * width);
  ids.forEach((id, i) => out.set(data.subarray(id * width, (id + 1) * width), i * width));
  return { shape: [ids.length, width], data: out };
}

function indexBank(index: Map<unknown, unknown>, floats: (v: unknown, what: string) => Floats) {
  const width = voiceShape.content;
  const bank = floats(index.get("vectors_int8") ?? index.get("vectors_fp16"), "index");
  const count = bank.shape[0] ?? 0;
  if (bank.shape.length !== 2 || bank.shape[1] !== width || count < 1 || count > maxIndex) throw wrongLayout();
  if (index.has("vectors_int8")) {
    const scales = floats(index.get("scales"), "index scale").data;
    if (scales.length !== count) throw wrongLayout();
    for (let i = 0; i < bank.data.length; i++) bank.data[i] = (bank.data[i] as number) * (scales[Math.floor(i / width)] as number);
  }
  const unit = new Float32Array(bank.data.length);
  for (let r = 0; r < count; r++) {
    let sum = 0;
    for (let i = r * width; i < (r + 1) * width; i++) sum += (bank.data[i] as number) ** 2;
    const size = Math.max(1e-12, Math.sqrt(sum));
    for (let i = r * width; i < (r + 1) * width; i++) unit[i] = (bank.data[i] as number) / size;
  }
  return { count, bank: bank.data, unit };
}

export function fromPth(file: Buffer): { facts: VoiceFacts; parts: Buffer[] } {
  const { root, floats } = openPth(file);
  const pkg = asMap(root);
  const cfg = asMap(pkg?.get("config"));
  if (!pkg || pkg.get("architecture") !== "hsvc" || !cfg) {
    const rvc = pkg && Array.isArray(pkg.get("config")) && pkg.has("weight");
    throw new VoiceFileError(rvc ? "That is an RVC voice. Runo converts with HSVC, so it needs a voice trained in HSVC" : "That is not a finished HSVC voice. Use the .pth HSVC saves in the voice's own log folder");
  }
  const s = voiceShape;
  const expect: [string, unknown][] = [["sample_rate", 48000], ["hidden_dim", s.hidden], ["n_enc_layers", s.enc], ["n_dec_1d_layers", s.dec], ["n_spec_2d_layers", s.spec], ["n_erb_bands", s.erb], ["erb_2d_bins", s.specBins], ["n_fft_dec", 2048], ["win_dec", 960], ["spec_2d_causal_norm", true]];
  if (expect.some(([key, want]) => cfg.get(key) !== want) || cfg.get("use_spec_res")) throw wrongLayout();
  const embedder = pkg.get("embedder_model") ?? cfg.get("embedder_model");
  if (typeof embedder === "string" && embedder !== "spin-v2") throw new VoiceFileError(`That voice was trained with the ${embedder.slice(0, 40)} embedder, Runo only converts SpIn v2 voices`);
  const weights = asMap(pkg.get("weight"));
  if (!weights) throw wrongLayout();
  const named = [...(asMap(pkg.get("speaker_map")) ?? new Map())].map(([name, id]) => ({ name: String(name).slice(0, 80), id: Number(id) })).sort((a, b) => a.id - b.id);
  const speakers = named.length ? named : [{ name: "voice", id: 0 }];
  if (speakers.length > maxSpeakers || speakers.some((v) => !Number.isInteger(v.id) || v.id < 0)) throw wrongLayout();
  const ids = speakers.map((v) => v.id);
  const index = asMap(pkg.get("feature_index"));
  const found = index ? indexBank(index, floats) : null;
  const { erb, phase } = filterTables(s.erb, 2048, 960);
  const made: Record<string, Float32Array> = { w_erb: erb, w_minphase: phase, freq_coords: frequencyCoords(s.specBins), ...(found ? { "index.bank": found.bank, "index.unit": found.unit } : {}) };
  const tensors = [...voiceLayout(ids.length, found?.count ?? 0)].map(([name, cell]) => {
    const own = made[name];
    let data = own;
    if (!data) {
      const table = name === "timbre_bank.global_emb" || name === "timbre_bank.proto_values";
      let part = floats(weights.get(table ? `${name}.weight` : name), name);
      if (table) part = rows(part, ids);
      else if (name.endsWith(".dw.weight") || name === "src_to_2d.weight") part = part.shape.length === 4 ? swapLast(part) : part;
      const shape = name.endsWith(".gamma") ? [part.data.length] : name.endsWith(".dwconv.weight") ? [part.shape[0], part.shape[1], 1, part.shape[2]] : cell.half ? [part.shape[0], part.data.length / (part.shape[0] || 1)] : part.shape;
      if ([...shape].reverse().join() !== cell.dims.join()) throw wrongLayout();
      data = part.data;
    }
    if (data.some((v) => !Number.isFinite(v))) throw new VoiceFileError("That voice has broken numbers in it, the training went wrong. Try an earlier save");
    return { name, dims: cell.dims, half: cell.half, body: packTensor(data, cell.half) };
  });
  const number = (key: string) => Number(cfg.get(key));
  const [quiet, slope, top] = [number("silence_thresh_db"), number("silence_slope_db"), number("nyquist_ratio") * 24000];
  if (!Number.isFinite(quiet) || !(slope > 0) || !(top > 0 && top <= 24000)) throw wrongLayout();
  const facts: VoiceFacts = { name: asName(pkg.get("model_name")), speakers: speakers.map((v) => v.name), indexed: !!found, epoch: asCount(pkg.get("epoch")), step: asCount(pkg.get("step")), trainedOn: clock(pkg.get("dataset_length")) };
  const count = (value: number): GgufValue => ({ type: "u32", value });
  const real = (value: number): GgufValue => ({ type: "f32", value });
  const parts = writeGguf("hsvc-voice", [["hsvc.name", { type: "text", value: facts.name }], ["hsvc.speakers", { type: "texts", value: facts.speakers }], ["hsvc.hidden", count(s.hidden)], ["hsvc.enc_layers", count(s.enc)], ["hsvc.dec_layers", count(s.dec)], ["hsvc.spec_layers", count(s.spec)], ["hsvc.silence_thresh", real(quiet)], ["hsvc.silence_slope", real(slope)], ["hsvc.top_hz", real(top)], ["hsvc.epoch", count(facts.epoch)], ["hsvc.step", count(facts.step)]], tensors);
  return { facts, parts };
}

export function checkGguf(file: Buffer): VoiceFacts {
  const { meta, tensors } = readGguf(file);
  if (meta.get("general.architecture") !== "hsvc-voice") throw new VoiceFileError(meta.get("general.architecture") === "hsvc-shared" ? "That is the shared model every voice uses, not a voice" : "That .gguf is not an HSVC voice");
  const s = voiceShape;
  const names = meta.get("hsvc.speakers");
  const speakers = Array.isArray(names) ? names.map((n) => String(n).slice(0, 80)) : [];
  const bank = tensors.find((t) => t.name === "index.bank")?.dims[1] ?? 0;
  if (!speakers.length || speakers.length > maxSpeakers || bank > maxIndex) throw wrongLayout();
  const layout = voiceLayout(speakers.length, bank);
  const fits = tensors.length === layout.size && tensors.every((t) => layout.get(t.name)?.half === t.half && layout.get(t.name)?.dims.join() === t.dims.join());
  const sizes = meta.get("hsvc.hidden") === s.hidden && meta.get("hsvc.enc_layers") === s.enc && meta.get("hsvc.dec_layers") === s.dec && meta.get("hsvc.spec_layers") === s.spec;
  const top = Number(meta.get("hsvc.top_hz"));
  if (!fits || !sizes || !Number.isFinite(Number(meta.get("hsvc.silence_thresh"))) || !(Number(meta.get("hsvc.silence_slope")) > 0) || !(top > 0 && top <= 24000)) throw wrongLayout();
  if (typeof meta.get("hsvc.epoch") !== "number" || typeof meta.get("hsvc.step") !== "number") throw wrongLayout();
  return { name: asName(meta.get("hsvc.name")), speakers, indexed: bank > 0, epoch: asCount(meta.get("hsvc.epoch")), step: asCount(meta.get("hsvc.step")), trainedOn: 0 };
}
