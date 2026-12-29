export type Cell = { dims: number[]; half: boolean };

export const voiceShape = { hidden: 384, enc: 8, dec: 4, spec: 4, content: 768, narrow: 256, erb: 256, bins: 1025, protos: 16, specWidth: 64, specBins: 128, out: 15 } as const;

export function voiceLayout(speakers: number, indexRows: number) {
  const s = voiceShape;
  const cells = new Map<string, Cell>();
  const full = (name: string, ...dims: number[]) => cells.set(name, { dims, half: false });
  const half = (name: string, ...dims: number[]) => cells.set(name, { dims, half: true });
  const linear = (name: string, from: number, to: number) => (half(`${name}.weight`, from, to), full(`${name}.bias`, to));
  const norm = (name: string, size: number) => (full(`${name}.weight`, size), full(`${name}.bias`, size));
  const block = (name: string, kernel: number) => {
    full(`${name}.gamma`, s.hidden);
    full(`${name}.dwconv.weight`, kernel, 1, 1, s.hidden);
    full(`${name}.dwconv.bias`, s.hidden);
    norm(`${name}.norm`, s.hidden);
    linear(`${name}.film`, s.narrow, s.hidden * 2);
    linear(`${name}.pw1`, s.hidden, s.hidden * 4);
    linear(`${name}.pw2`, s.hidden * 2, s.hidden);
  };
  full("timbre_bank.global_emb", s.narrow, speakers);
  full("timbre_bank.proto_values", s.narrow * s.protos, speakers);
  full("timbre_bank.proto_keys", s.narrow, s.protos);
  norm("content_norm", s.content);
  linear("content_down.0", s.content, s.narrow);
  norm("content_down.1", s.narrow);
  linear("content_up", s.narrow, s.hidden);
  linear("prosody_proj.0", 19, s.hidden / 2);
  linear("prosody_proj.2", s.hidden / 2, s.hidden);
  norm("in_norm", s.hidden);
  linear("timbre_bank.q_proj", s.hidden, s.narrow);
  linear("timbre_bank.out_proj", s.narrow, s.hidden);
  for (let i = 0; i < s.enc; i++) block(`enc_blocks.${i}`, 7);
  for (let i = 0; i < s.dec; i++) block(`dec_1d_blocks.${i}`, 5);
  linear("latent_to_2d", s.hidden, s.specWidth * s.specBins);
  full("src_to_2d.weight", 3, 3, 5, s.specWidth);
  full("src_to_2d.bias", s.specWidth);
  for (let i = 0; i < s.spec; i++) {
    const name = `spec_2d_blocks.${i}`;
    full(`${name}.gamma`, s.specWidth);
    full(`${name}.dw.weight`, 7, 3, 1, s.specWidth);
    full(`${name}.dw.bias`, s.specWidth);
    norm(`${name}.norm`, s.specWidth);
    linear(`${name}.film`, s.narrow, s.specWidth * 2);
    linear(`${name}.pw1`, s.specWidth, s.specWidth * 2);
    linear(`${name}.pw2`, s.specWidth, s.specWidth);
  }
  linear("head_1d", s.hidden, s.erb * s.out);
  linear("head_2d", s.specWidth, s.out);
  full("w_erb", s.erb, s.bins);
  full("w_minphase", s.erb, s.bins);
  full("freq_coords", s.specBins, 2);
  if (indexRows > 0) {
    half("index.bank", s.content, indexRows);
    half("index.unit", s.content, indexRows);
  }
  return cells;
}
