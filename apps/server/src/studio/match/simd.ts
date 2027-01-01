type Code = number[];
type Local = { get: Code; set: (value: Code) => Code };
type Make = { whole: () => Local; four: () => Local };

const leb = (value: number): Code => {
  const out: Code = [];
  let left = value >>> 0;
  do {
    const part = left & 127;
    left >>>= 7;
    out.push(left ? part | 128 : part);
  } while (left);
  return out;
};
const list = (items: Code[]): Code => [...leb(items.length), ...items.flat()];
const sized = (code: Code): Code => [...leb(code.length), ...code];
const named = (text: string): Code => sized([...Buffer.from(text)]);

const i32 = 0x7f;
const v128 = 0x7b;
const wide = (op: number) => [0xfd, ...leb(op)];
const number = (value: number): Code => {
  const out: Code = [0x41];
  let left = value | 0;
  for (;;) {
    const part = left & 127;
    left >>= 7;
    const last = (left === 0 && !(part & 64)) || (left === -1 && !!(part & 64));
    out.push(last ? part : part | 128);
    if (last) return out;
  }
};
const plus = (a: Code, b: Code) => [...a, ...b, 0x6a];
const minus = (a: Code, b: Code) => [...a, ...b, 0x6b];
const times = (a: Code, by: number) => [...a, ...number(by), 0x6c];
const load = (from: Code, offset = 0) => [...from, ...wide(0), 2, ...leb(offset)];
const spread = (from: Code, offset = 0) => [...from, ...wide(9), 2, ...leb(offset)];
const store = (to: Code, value: Code, offset = 0) => [...to, ...value, ...wide(11), 2, ...leb(offset)];
const add = (a: Code, b: Code) => [...a, ...b, ...wide(228)];
const sub = (a: Code, b: Code) => [...a, ...b, ...wide(229)];
const mul = (a: Code, b: Code) => [...a, ...b, ...wide(230)];
const half = (a: Code) => mul(a, [...wide(12), ...Buffer.from(new Float32Array(4).fill(0.5).buffer)]);
const mix = (a: Code, b: Code, lanes: number[]) => [...a, ...b, ...wide(13), ...lanes.flatMap((l) => [0, 1, 2, 3].map((k) => l * 4 + k))];
const flip = (a: Local) => mix(a.get, a.get, [3, 2, 1, 0]);
const until = (spot: Local, end: Code, by: number, body: Code[]): Code => [0x03, 0x40, ...body.flat(), ...spot.set(plus(spot.get, number(by))), ...spot.get, ...end, 0x49, 0x0d, 0, 0x0b];

type Given = [Code, Code, Code, Code, Code, Code, Code];
function write(params: number, body: (given: Given, make: Make) => Code[]) {
  const kinds: number[] = [];
  const local = (kind: number) => (): Local => {
    const index = leb(params + kinds.push(kind) - 1);
    return { get: [0x20, ...index], set: (value) => [...value, 0x21, ...index] };
  };
  const given = Array.from({ length: params }, (_, i) => [0x20, ...leb(i)]) as Given;
  const code = body(given, { whole: local(i32), four: local(v128) }).flat();
  return { params, code: sized([...list(kinds.map((k) => [1, k])), ...code, 0x0b]) };
}

function butterfly(x: Code[], w: Local[], { four }: Make) {
  const [ar, ai, br, bi, cr, ci, dr, di] = x.map(() => four()) as [Local, Local, Local, Local, Local, Local, Local, Local];
  const [sr, si, tr, ti, ur, ui, vr, vi] = x.map(() => four()) as [Local, Local, Local, Local, Local, Local, Local, Local];
  const [er, ei, fr, fi, gr, gi] = w.map(() => four()) as [Local, Local, Local, Local, Local, Local];
  const before = [
    ...[ar, ai, br, bi, cr, ci, dr, di].map((l, i) => l.set(x[i] as Code)),
    sr.set(add(ar.get, cr.get)), si.set(add(ai.get, ci.get)), tr.set(sub(ar.get, cr.get)), ti.set(sub(ai.get, ci.get)),
    ur.set(add(br.get, dr.get)), ui.set(add(bi.get, di.get)), vr.set(sub(br.get, dr.get)), vi.set(sub(bi.get, di.get)),
    er.set(add(tr.get, vi.get)), ei.set(sub(ti.get, vr.get)), fr.set(sub(sr.get, ur.get)), fi.set(sub(si.get, ui.get)), gr.set(sub(tr.get, vi.get)), gi.set(add(ti.get, vr.get)),
  ];
  const turned = [[er, ei], [fr, fi], [gr, gi]].map(([r, i], k) => {
    const [c, s] = [w[k * 2] as Local, w[k * 2 + 1] as Local];
    return { re: sub(mul((r as Local).get, c.get), mul((i as Local).get, s.get)), im: add(mul((r as Local).get, s.get), mul((i as Local).get, c.get)) };
  });
  return { before: before.flat(), re: [add(sr.get, ur.get), ...turned.map((t) => t.re)], im: [add(si.get, ui.get), ...turned.map((t) => t.im)] };
}

const woven = (rows: Code[], to: Code, { four }: Make) => {
  const [a, b, c, d, e, f, g, h] = Array.from({ length: 8 }, () => four()) as [Local, Local, Local, Local, Local, Local, Local, Local];
  return [
    ...[a, b, c, d].map((l, i) => l.set(rows[i] as Code)),
    e.set(mix(a.get, b.get, [0, 4, 1, 5])), f.set(mix(a.get, b.get, [2, 6, 3, 7])), g.set(mix(c.get, d.get, [0, 4, 1, 5])), h.set(mix(c.get, d.get, [2, 6, 3, 7])),
    store(to, mix(e.get, g.get, [0, 1, 4, 5])), store(to, mix(e.get, g.get, [2, 3, 6, 7]), 16), store(to, mix(f.get, h.get, [0, 1, 4, 5]), 32), store(to, mix(f.get, h.get, [2, 3, 6, 7]), 48),
  ].flat();
};

const first = write(6, ([xr, xi, yr, yi, turns, gap], make) => {
  const [spot, out] = [make.whole(), make.whole()];
  const w = Array.from({ length: 6 }, () => make.four());
  const x = [0, 1, 2, 3].flatMap((k) => [xr, xi].map((from) => load(plus(plus(from, spot.get), times(gap, k)))));
  const { before, re, im } = butterfly(x, w, make);
  return [until(spot, gap, 16, [...w.map((l, i) => l.set(load(plus(plus(turns, spot.get), times(gap, i))))), before, out.set(times(spot.get, 4)), woven(re, plus(yr, out.get), make), woven(im, plus(yi, out.get), make)])];
});

const quarters = write(7, ([xr, xi, yr, yi, turns, gap, stride], make) => {
  const [from, spot, end, out, turn] = [make.whole(), make.whole(), make.whole(), make.whole(), make.whole()];
  const w = Array.from({ length: 6 }, () => make.four());
  const x = [0, 1, 2, 3].flatMap((k) => [xr, xi].map((at) => load(plus(plus(at, spot.get), times(gap, k)))));
  const { before, re, im } = butterfly(x, w, make);
  const to = (base: Code, k: number) => plus(plus(base, out.get), times(stride, k));
  return [
    turn.set(turns),
    [0x03, 0x40],
    ...w.map((l, i) => l.set(spread(turn.get, i * 4))),
    spot.set(from.get), end.set(plus(from.get, stride)), out.set(times(from.get, 4)),
    until(spot, end.get, 16, [before, ...[0, 1, 2, 3].flatMap((k) => [store(to(yr, k), re[k] as Code), store(to(yi, k), im[k] as Code)]), out.set(plus(out.get, number(16)))]),
    turn.set(plus(turn.get, number(24))), from.set(end.get),
    [...from.get, ...gap, 0x49, 0x0d, 0, 0x0b],
  ];
});

const halves = write(5, ([xr, xi, yr, yi, gap], { whole, four }) => {
  const [spot, a, b] = [whole(), four(), four()];
  return [until(spot, gap, 16, [[xr, yr], [xi, yi]].flatMap(([from, to]) => {
    const [x, y] = [plus(from as Code, spot.get), plus(to as Code, spot.get)];
    return [a.set(load(x)), b.set(load(plus(x, gap))), store(y, add(a.get, b.get)), store(plus(y, gap), sub(a.get, b.get))];
  }))];
});

const multiply = write(7, ([re, im, ar, ai, br, bi, bytes], { whole, four }) => {
  const [spot, x, y, u, v] = [whole(), four(), four(), four(), four()];
  const near = (base: Code) => plus(base, spot.get);
  return [until(spot, bytes, 16, [
    x.set(load(near(ar))), y.set(load(near(ai))), u.set(load(near(br))), v.set(load(near(bi))),
    store(near(re), add(load(near(re)), sub(mul(x.get, u.get), mul(y.get, v.get)))),
    store(near(im), add(load(near(im)), add(mul(x.get, v.get), mul(y.get, u.get)))),
  ])];
});

const split = write(7, ([re, im, lr, li, rr, ri, size], { whole, four }) => {
  const [spot, back, kr, ki, mr, mi] = [whole(), whole(), four(), four(), four(), four()];
  const near = (base: Code) => plus(base, spot.get);
  return [until(spot, [...size, 0x41, 1, 0x76], 16, [
    back.set(minus(size, spot.get)),
    kr.set(load(near(re), 4)), ki.set(load(near(im), 4)), mr.set(load(minus(plus(re, back.get), number(16)))), mi.set(load(minus(plus(im, back.get), number(16)))),
    mr.set(flip(mr)), mi.set(flip(mi)),
    store(near(lr), half(add(kr.get, mr.get)), 4), store(near(li), half(sub(ki.get, mi.get)), 4), store(near(rr), half(add(ki.get, mi.get)), 4), store(near(ri), half(sub(mr.get, kr.get)), 4),
  ])];
});

const join = write(7, ([re, im, lr, li, rr, ri, size], { whole, four }) => {
  const [spot, back, a, c, d, e, x] = [whole(), whole(), four(), four(), four(), four(), four()];
  const near = (base: Code) => plus(base, spot.get);
  const far = (base: Code) => minus(plus(base, back.get), number(16));
  const none = [...wide(12), ...Array.from({ length: 16 }, () => 0)];
  return [until(spot, [...size, 0x41, 1, 0x76], 16, [
    back.set(minus(size, spot.get)),
    a.set(load(near(lr), 4)), c.set(load(near(li), 4)), d.set(load(near(rr), 4)), e.set(load(near(ri), 4)),
    x.set(add(a.get, e.get)), store(far(re), flip(x)), x.set(sub(c.get, d.get)), store(far(im), flip(x)),
    store(near(re), sub(a.get, e.get), 4), store(near(im), sub(none, add(c.get, d.get)), 4),
  ])];
});

const all = { first, quarters, halves, multiply, split, join };
type Run = (...pointers: number[]) => void;
type Memory = { buffer: ArrayBuffer; grow: (pages: number) => number };
declare const WebAssembly: { Memory: new (size: { initial: number }) => Memory; Module: new (bytes: Uint8Array) => object; Instance: new (module: object, given: { m: { m: Memory } }) => { exports: unknown } };

function build() {
  const made = Object.values(all);
  const section = (id: number, code: Code) => [id, ...sized(code)];
  const bytes = [
    0, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
    ...section(1, list(made.map(({ params }) => [0x60, ...list(Array.from({ length: params }, () => [i32])), 0]))),
    ...section(2, list([[...named("m"), ...named("m"), 2, 0, 1]])),
    ...section(3, list(made.map((_, i) => leb(i)))),
    ...section(7, list(Object.keys(all).map((name, i) => [...named(name), 0, ...leb(i)]))),
    ...section(10, list(made.map(({ code }) => code))),
  ];
  const memory = new WebAssembly.Memory({ initial: 64 });
  const { exports } = new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(bytes)), { m: { m: memory } });
  return { memory, run: exports as Record<keyof typeof all, Run> };
}

export const { memory, run } = build();
let used = 64;

export function take(floats: number) {
  const spot = used;
  used += Math.ceil((floats + 8) / 16) * 64;
  const short = used - memory.buffer.byteLength;
  if (short > 0) memory.grow(Math.ceil(Math.max(short, 1 << 22) / 65536));
  return spot;
}

export const mark = () => used;
export const giveBack = (spot: number) => {
  used = spot;
};
export const view = (spot: number, floats: number) => new Float32Array(memory.buffer, spot, floats);
