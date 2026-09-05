import type { LoraFamily } from "@opensuno/shared";

export type CatalogEntry = {
  key: string;
  name: string;
  author: string;
  family: LoraFamily;
  about: string;
  trigger?: string;
  strength?: string;
  source: string;
  ids: string[];
  mb: number;
};

const wild = "https://huggingface.co/Wildminder/ace-step-loras/tree/main";
const anna = "https://huggingface.co/annahahn/ace-step-1.5-comfy-loras/resolve/main/loras";
const annaAbout = "Unlabelled training checkpoint from a ComfyUI archive, the file name is all the author left. Last saved step of its run.";
const raspy = "ACE-Step-v1.5-raspy-vocal-and-instrumental-5-LoRAs";

export const loraCatalog: CatalogEntry[] = [
  { key: "chinese-new-year", name: "Chinese New Year", author: "ACE-Step", family: "2b", about: "The official sample LoRA. Festive Chinese folk with traditional instruments and female vocals, trained on 12 songs.", source: "ACE-Step/ACE-Step-v1.5-chinese-new-year-LoRA", ids: ["ACE-Step-v1.5-chinese-new-year-LoRA"], mb: 84 },
  { key: "raspy-vocals", name: "Raspy Vocals and Instruments", author: "DisturbingTheField", family: "2b", about: "Five LoRAs in one: hoarse male vocals, a varied instrument pack, and three merges of the two at different ratios.", strength: "20 to 70%", source: "DisturbingTheField/ACE-Step-v1.5-raspy-vocal-and-instrumental-5-LoRAs", ids: [raspy, `${raspy} male_vocals`, `${raspy} instrumental`, `${raspy} voc_06_inst_14`, `${raspy} voc_14_inst_06`], mb: 840 },
  { key: "ambient-dream", name: "Ambient Dream", author: "DisturbingTheField", family: "2b", about: "Pure ambient instrumentals trained on ten tracks. Made for ambient, not pop or rock.", trigger: "ambient_dream1", source: "DisturbingTheField/ACE-Step-v1.5-ambient_dream1-LoRA", ids: ["ACE-Step-v1.5-ambient_dream1-LoRA"], mb: 84 },
  { key: "acoustic-guitar", name: "Acoustic Guitar and Merge", author: "DisturbingTheField", family: "2b", about: "Fingerstyle acoustic guitar, plus a three way merge with the raspy vocal and instrument LoRAs.", strength: "20 to 70%", source: "DisturbingTheField/ACE-Step-v1.5-acoustic-guitar-and-a-merge-LoRA", ids: ["ACE-Step-v1.5-acoustic-guitar-and-a-merge-LoRA", "ACE-Step-v1.5-acoustic-guitar-and-a-merge-LoRA vocal_instrument_merge"], mb: 336 },
  { key: "drumnbass", name: "Drum and Bass", author: "worstplayer", family: "2b", about: "Fast drum and bass breakbeats in four versions. v3 is the author's pick, drum_solo does drums only.", trigger: "drum solo (drum_solo file)", source: "worstplayer/acestep15_drumnbass_lora", ids: ["drumnbass.safetensors", "drumnbass-v2.safetensors", "drumnbass_v3.safetensors", "drumnbass_drum_solo.safetensors"], mb: 378 },
  { key: "eurobeat", name: "Super Eurobeat", author: "tarn59", family: "2b", about: "Eurobeat.", trigger: "Eurobeats", source: "tarn59/super_eurobeats_ACE_STEP-1.5-lora", ids: ["super_eurobeats_ACE_STEP-1.5-lora.safetensors"], mb: 168 },
  { key: "rain-techno", name: "Rain Techno", author: "tarn59", family: "2b", about: "Melancholic techno and trance with rain samples.", trigger: "Rain techno", source: "tarn59/ACE-STEP-1.5v-rain-techno-lora", ids: ["ACE-STEP-1.5v-rain-techno-lora.safetensors"], mb: 168 },
  { key: "symphonic-metal", name: "Symphonic Metal", author: "6san", family: "2b", about: "Progressive and symphonic death metal that follows the caption tightly. Comes with a second copy baked at half strength.", source: "6san/symphonic_metal_lora_for_ace-step_v15", ids: ["symphonic_metal_lora_for_ace-step_v15", "symphonic_metal_lora_for_ace-step_v15 comfy_Strength_0.5"], mb: 404 },
  { key: "dark-cybertrance", name: "Dark Cybertrance", author: "2600A", family: "2b", about: "EBM and dark cyber trance with an aggressive industrial edge, happiest between 142 and 162 BPM.", trigger: "Dark_Cyber_Trance, EBM, industrial electronic", strength: "70 to 100%", source: "https://huggingface.co/2600A/ace-step-v1-5-turbo-lora-dark-cybertrance-v0-71/tree/main/epoch_620_loss_0.0741/adapter", ids: ["ace-step-v1-5-turbo-lora-dark-cybertrance-v0-71"], mb: 168 },
  { key: "synthpop", name: "Synthpop", author: "You-chan", family: "2b", about: "Synthpop. No notes from the author.", source: "You-chan/synthpop-ace-step-lora", ids: ["synthpop-ace-step-lora"], mb: 84 },
  { key: "naija", name: "Naija Legacy Rhythms v2", author: "David-A-Amoo", family: "2b", about: "Afrobeats and classic Nigerian styles, trained on 31 hours of tracks.", trigger: "afroNaijaOldaStyle", strength: "70%", source: "David-A-Amoo/ACE-Step-1.5-Naija-Legacy-Rhythms-LoRA-v2", ids: ["ACE-Step-1.5-Naija-Legacy-Rhythms-LoRA-v2"], mb: 168 },
  { key: "pl-test", name: "Polish Test", author: "Gregniuki", family: "2b", about: "Polish language test run. No notes from the author.", source: "Gregniuki/ACE-Step-v1.5-pl-test-LoRA", ids: ["ACE-Step-v1.5-pl-test-LoRA"], mb: 168 },
  { key: "cryda", name: "Cryda", author: "duckdbot", family: "2b", about: "No notes from the author.", source: "duckdbot/acestep-lora-cryda", ids: ["acestep-lora-cryda"], mb: 168 },
  { key: "daft-punk", name: "Daft Punk", author: "NebSH", family: "2b", about: "Daft Punk style. Six checkpoints from 200 to 1000 epochs plus a standard adapter, try a few and keep the one that fits.", source: `${wild}/daft-punk`, ids: ["daft-punk-200epoch", "daft-punk-400epoch", "daft-punk-600epoch", "daft-punk-800epoch", "daft-punk-1000epoch", "daft-punk-adapter"], mb: 504 },
  { key: "melodysheep", name: "MelodySheep", author: "Dream Making", family: "2b", about: "MelodySheep style, work in progress checkpoint at epoch 500.", source: `${wild}/m3l0dysh33p`, ids: ["ace-step-loras m3l0dysh33p"], mb: 84 },
  { key: "monstercat-edm", name: "Monstercat EDM", author: "SensualDiffusion", family: "2b", about: "Monstercat style EDM, a first attempt that needs prompt work. The author runs it on Fast with shift 3, strength 100% and section tags in the lyrics.", trigger: "mstrct", strength: "100%", source: `${wild}/monstercat-edm`, ids: ["ace-step-loras monstercat-edm"], mb: 168 },
  { key: "nevermind", name: "Nevermind", author: "Vérole", family: "2b", about: "Nirvana's Nevermind album sound.", trigger: "nevermind", source: `${wild}/nevermind`, ids: ["ace-step-loras nevermind"], mb: 84 },
  { key: "prodigy", name: "The Prodigy", author: "Vérole", family: "2b", about: "The Prodigy style.", source: `${wild}/prodigy`, ids: ["ace-step-loras prodigy"], mb: 42 },
  { key: "progressive-techno", name: "Progressive Techno", author: "Helikaon23s", family: "2b", about: "Laid back instrumental progressive techno that ebbs and flows, trained on an hour of acid, progressive and dub permutations. Goes leftfield fast when you add lyrics. The author likes Studio at 75 steps.", trigger: "JVS", source: "https://huggingface.co/Wildminder/ace-step-loras/resolve/main/progressive-techno/progressive-techno-ag-xl-turbo-best.safetensors", ids: ["progressive-techno-ag-xl-turbo-best"], mb: 312 },
  { key: "french-rap-iam", name: "French Rap (IAM)", author: "Vérole", family: "2b", about: "French rap in the style of the group IAM.", source: `${wild}/french-rap-iam`, ids: ["ace-step-loras french-rap-iam"], mb: 84 },
  { key: "riddim-dnb", name: "Riddim, DnB, Underground", author: "Vérole", family: "2b", about: "Riddim, drum and bass and underground bass music.", source: `${wild}/riddim-dnb-underground`, ids: ["ace-step-loras riddim-dnb-underground"], mb: 84 },
  { key: "hip-hop-anti-bleed", name: "Hip Hop Anti Bleed", author: "RebootTech", family: "2b", about: "A six sample test LoRA on the Turbo model, made to push back genre bleed into hip hop.", source: `${wild}/hip-hop-anti-bleed-turbo`, ids: ["ace-step-loras hip-hop-anti-bleed-turbo"], mb: 42 },
  { key: "xl-music", name: "Accompaniment Boost", author: "rtikw", family: "xl", about: "Differential LoRA from DiffSynth-Studio that strengthens the backing track and accompaniment. Trained on XL Quality.", source: "rtikw/acestep15xlsft-lora-music", ids: ["acestep15xlsft-lora-music.safetensors"], mb: 304 },
  { key: "xl-piano", name: "Piano Boost", author: "rtikw", family: "xl", about: "Differential LoRA from DiffSynth-Studio that brings the piano forward. Trained on XL Quality.", source: "rtikw/acestep15xlsft-lora-piano", ids: ["acestep15xlsft-lora-piano.safetensors"], mb: 304 },
  { key: "xl-drums", name: "Drums Boost", author: "rtikw", family: "xl", about: "Differential LoRA from DiffSynth-Studio that brings the drums and percussion forward. Trained on XL Quality.", source: "rtikw/acestep15xlsft-lora-drums", ids: ["acestep15xlsft-lora-drums.safetensors"], mb: 304 },
  { key: "xl-guitar", name: "Guitar Boost", author: "rtikw", family: "xl", about: "Differential LoRA from DiffSynth-Studio that brings guitar and electric guitar forward. Trained on XL Quality.", source: "rtikw/acestep15xlsft-lora-guitar", ids: ["acestep15xlsft-lora-guitar.safetensors"], mb: 304 },
  { key: "anna-bp-vep2", name: "bp-vep2", author: "annahahn", family: "xl", about: annaAbout, source: `${anna}/bp-vep2_000002700.safetensors`, ids: ["bp-vep2_000002700.safetensors"], mb: 76 },
  { key: "anna-deejayz", name: "deejayz7", author: "annahahn", family: "xl", about: annaAbout, source: `${anna}/deejayz7_000004250.safetensors`, ids: ["deejayz7_000004250.safetensors"], mb: 152 },
  { key: "anna-indo-h", name: "indo-h", author: "annahahn", family: "xl", about: annaAbout, source: `${anna}/indo-h_000004800.safetensors`, ids: ["indo-h_000004800.safetensors"], mb: 152 },
  { key: "anna-johnnypianoman", name: "johnnypianoman", author: "annahahn", family: "xl", about: annaAbout, source: `${anna}/johnnypianoman-400.safetensors`, ids: ["johnnypianoman-400.safetensors"], mb: 608 },
  { key: "anna-mongolialong", name: "mongolialong11", author: "annahahn", family: "xl", about: annaAbout, source: `${anna}/mongolialong11_000003800.safetensors`, ids: ["mongolialong11_000003800.safetensors"], mb: 152 },
  { key: "anna-tak-piano1", name: "tak-piano1", author: "annahahn", family: "xl", about: annaAbout, source: `${anna}/tak-piano1_000002800.safetensors`, ids: ["tak-piano1_000002800.safetensors"], mb: 152 },
  { key: "anna-taktak-piano2", name: "taktak-piano2", author: "annahahn", family: "xl", about: annaAbout, source: `${anna}/taktak-piano2-400.safetensors`, ids: ["taktak-piano2-400.safetensors"], mb: 608 },
  { key: "anna-taktak-piano3", name: "taktak-piano3", author: "annahahn", family: "xl", about: annaAbout, source: `${anna}/taktak-piano3_000003000.safetensors`, ids: ["taktak-piano3_000003000.safetensors"], mb: 152 },
  { key: "anna-vaj-bayon2", name: "vaj-bayon2", author: "annahahn", family: "xl", about: annaAbout, source: `${anna}/vaj-bayon2_000002700.safetensors`, ids: ["vaj-bayon2_000002700.safetensors"], mb: 71 },
  { key: "anna-vaj-jazz2", name: "vaj-jazz2", author: "annahahn", family: "xl", about: annaAbout, source: `${anna}/vaj-jazz2_000002900.safetensors`, ids: ["vaj-jazz2_000002900.safetensors"], mb: 76 },
];
