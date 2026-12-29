import type { VoiceFacts } from "./convert";
import { asCount, asMap, asName, clock } from "./facts";
import { readFaiss } from "./faiss";
import { packTensor, writeGguf, type GgufTensor, type GgufValue, type NewTensor } from "./gguf";
import { isTensor, VoiceFileError } from "./pickle";
import type { Floats } from "./pth";

const wrongLayout = () => new VoiceFileError("That RVC voice was made with settings Runo does not support");
const listeners = ["contentvec", "spin-v2"];
const maxTensors = 2000;
const maxSpeakers = 256;

export const isRvc = (root: unknown) => {
  const pkg = asMap(root);
  return !!pkg && Array.isArray(pkg.get("config")) && !!asMap(pkg.get("weight"));
};

function embedderOf(raw: unknown) {
  const name = typeof raw === "string" && raw && raw !== "None" ? raw.slice(0, 40) : "contentvec";
  if (!listeners.includes(name)) throw new VoiceFileError(`That voice was trained with the ${name} embedder. Runo works with contentvec and spin-v2 ones`);
  return name;
}

const wholes = (v: unknown, most: number): number[] => {
  if (!Array.isArray(v) || !v.length || v.length > most || !v.every((n) => Number.isInteger(n) && n > 0 && n < 4096)) throw wrongLayout();
  return v as number[];
};

function rateOf(config: unknown[], sr: unknown) {
  const raw = config.length >= 18 ? config[17] : sr;
  const rate = typeof raw === "string" ? Number.parseInt(raw, 10) * (/k$/i.test(raw) ? 1000 : 1) : Number(raw);
  if (!Number.isInteger(rate) || rate < 16000 || rate > 48000) throw wrongLayout();
  return rate;
}

const tidy = (name: string) => name.replace(".parametrizations.weight.original0", ".weight_g").replace(".parametrizations.weight.original1", ".weight_v");

function vocoderOf(raw: unknown, names: string[]) {
  if (typeof raw === "string" && ["HiFi-GAN", "MRF HiFi-GAN", "RefineGAN"].includes(raw)) return raw;
  if (names.some((n) => n.startsWith("dec.mrfs."))) return "MRF HiFi-GAN";
  return names.some((n) => n.startsWith("dec.downsample_blocks.")) ? "RefineGAN" : "HiFi-GAN";
}

export function fromRvc(root: unknown, floats: (value: unknown, what: string) => Floats, indexFile: Buffer | null, fallback: string): { facts: VoiceFacts; parts: Buffer[] } {
  const pkg = asMap(root) as Map<unknown, unknown>;
  const config = pkg.get("config") as unknown[];
  const weights = [...(asMap(pkg.get("weight")) as Map<unknown, unknown>)].flatMap(([name, value]) => (typeof name === "string" && isTensor(value) && !name.startsWith("enc_q.") && !name.endsWith("num_batches_tracked") ? [[tidy(name), value] as const] : []));
  if (config.length < 17 || weights.length < 50 || weights.length > maxTensors) throw wrongLayout();
  const shapes = new Map<string, number[]>();
  const tensors: NewTensor[] = weights.map(([name, value]) => {
    if (name.length > 100 || !/^[\w.]+$/.test(name) || shapes.has(name)) throw wrongLayout();
    const { shape, data } = floats(value, name);
    if (!data.length || shape.length > 4) throw wrongLayout();
    if (data.some((v) => !Number.isFinite(v))) throw new VoiceFileError("That voice has broken numbers in it, the training went wrong. Try an earlier save");
    shapes.set(name, shape);
    const half = shape.length > 1;
    return { name, dims: shape.length ? [...shape].reverse() : [1], half, body: packTensor(data, half) };
  });
  const width = shapes.get("enc_p.emb_phone.weight")?.[1];
  if (width !== 768 && width !== 256) throw wrongLayout();
  const rate = rateOf(config, pkg.get("sr"));
  const rates = wholes(config[12], 6);
  if (rates.reduce((a, b) => a * b, 1) * 100 !== rate) throw wrongLayout();
  const dilations = Array.isArray(config[11]) ? config[11].map((row) => wholes(row, 4)) : [];
  const embedder = embedderOf(pkg.get("embedder_model"));
  const speakers = Math.min(maxSpeakers, shapes.get("emb_g.weight")?.[0] ?? 1, Math.max(1, asCount(pkg.get("speakers_id"))));
  const facts: VoiceFacts = { kind: "rvc", name: asName(pkg.get("model_name")) || fallback, speakers: speakers > 1 ? Array.from({ length: speakers }, (_, i) => `Singer ${i + 1}`) : ["voice"], indexed: false, epoch: asCount(pkg.get("epoch")), step: asCount(pkg.get("step")), trainedOn: clock(pkg.get("dataset_length")) };
  const count = (value: number): GgufValue => ({ type: "u32", value });
  const text = (value: string): GgufValue => ({ type: "text", value });
  const list = (value: number[]): GgufValue => ({ type: "ints", value });
  const whole = (i: number) => {
    const v = Number(config[i]);
    if (!Number.isInteger(v) || v < 0 || v > 65536) throw wrongLayout();
    return count(v);
  };
  const meta: [string, GgufValue][] = [
    ["general.name", text(facts.name)], ["rvc.kind", text("voice")], ["rvc.model_name", text(facts.name)],
    ["rvc.inter_channels", whole(2)], ["rvc.hidden_channels", whole(3)], ["rvc.filter_channels", whole(4)], ["rvc.n_heads", whole(5)], ["rvc.n_layers", whole(6)], ["rvc.kernel_size", whole(7)],
    ["rvc.resblock_kernel_sizes", list(wholes(config[10], 4))], ["rvc.resblock_dilation_sizes", list(dilations.flat())], ["rvc.upsample_rates", list(rates)], ["rvc.upsample_initial_channel", whole(13)], ["rvc.upsample_kernel_sizes", list(wholes(config[14], 6))],
    ["rvc.spk_embed_dim", count(shapes.get("emb_g.weight")?.[0] ?? 0)], ["rvc.gin_channels", whole(16)], ["rvc.sample_rate", count(rate)],
    ["rvc.f0", count(shapes.has("enc_p.emb_pitch.weight") ? 1 : 0)], ["rvc.version", text(width === 256 ? "v1" : "v2")], ["rvc.vocoder", text(vocoderOf(pkg.get("vocoder"), [...shapes.keys()]))], ["rvc.embedder", text(embedder)],
    ["rvc.speakers", count(speakers)], ["rvc.epoch", count(facts.epoch)], ["rvc.step", count(facts.step)],
  ];
  if (indexFile) {
    const index = readFaiss(indexFile);
    if (index.width !== width) throw new VoiceFileError("That .index belongs to a different voice, one is RVC v1 and the other v2");
    meta.push(["rvc.index.dim", count(width)], ["rvc.index.ntotal", count(index.count)], ["rvc.index.nlist", count(index.lists)], ["rvc.index.nprobe", count(index.probes)], ["rvc.index.metric", count(1)]);
    const add = (name: string, dims: number[], body: Buffer | null, whole = false) => body && tensors.push({ name: `index.${name}`, dims, half: false, whole, body });
    add("centroids", [width, index.lists], index.centroids);
    add("list_offsets", [index.lists + 1], index.offsets, true);
    add("vectors", [width, index.count], index.vectors);
    add("ids", [index.count], index.ids, true);
    facts.indexed = true;
  }
  return { facts, parts: writeGguf("rvc", meta, tensors) };
}

export function checkRvc(meta: Map<string, unknown>, tensors: GgufTensor[]): VoiceFacts {
  if (meta.get("rvc.kind") !== "voice") throw new VoiceFileError("That is a model RVC voices are made with, not a voice");
  const dims = (name: string) => tensors.find((t) => t.name === name)?.dims ?? [];
  const width = dims("enc_p.emb_phone.weight")[0];
  if (width !== (meta.get("rvc.version") === "v1" ? 256 : 768) || tensors.length > maxTensors) throw wrongLayout();
  embedderOf(meta.get("rvc.embedder"));
  const speakers = Math.min(maxSpeakers, Math.max(1, asCount(meta.get("rvc.speakers"))));
  const indexed = meta.has("rvc.index.dim");
  if (indexed && (meta.get("rvc.index.dim") !== width || dims("index.vectors")[0] !== width || dims("index.vectors")[1] !== meta.get("rvc.index.ntotal"))) throw wrongLayout();
  return { kind: "rvc", name: asName(meta.get("rvc.model_name")) || asName(meta.get("general.name")), speakers: speakers > 1 ? Array.from({ length: speakers }, (_, i) => `Singer ${i + 1}`) : ["voice"], indexed, epoch: asCount(meta.get("rvc.epoch")), step: asCount(meta.get("rvc.step")), trainedOn: 0 };
}
