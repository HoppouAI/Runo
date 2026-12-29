export class VoiceFileError extends Error {}

type Storage = { kind: string; key: string };
export type Tensor = { storage: Storage; offset: number; shape: number[]; stride: number[] };

const broken = () => new VoiceFileError("That file is damaged or was not saved by PyTorch");
const mark = Symbol("mark");

export const isTensor = (v: unknown): v is Tensor => !!v && typeof v === "object" && "storage" in v && "stride" in v;

class Named {
  constructor(readonly name: string) {}
}

function call(fn: unknown, args: unknown): unknown {
  const name = fn instanceof Named ? fn.name : "";
  const list = Array.isArray(args) ? args : [];
  if (name === "collections.OrderedDict") return new Map();
  if (name === "torch._utils._rebuild_tensor_v2") return { storage: list[0], offset: list[1], shape: list[2], stride: list[3] };
  if (name === "torch._utils._rebuild_parameter") return list[0];
  return null;
}

export function readPickle(data: Buffer): unknown {
  let at = 0;
  const stack: unknown[] = [];
  const memo = new Map<number, unknown>();
  const take = (n: number) => {
    if (n < 0 || at + n > data.length) throw broken();
    at += n;
    return data.subarray(at - n, at);
  };
  const u8 = () => take(1).readUInt8();
  const u32 = () => take(4).readUInt32LE();
  const text = (n: number) => take(n).toString("utf8");
  const line = () => {
    const end = data.indexOf(10, at);
    if (end < 0) throw broken();
    const out = data.toString("utf8", at, end);
    at = end + 1;
    return out;
  };
  const pop = () => {
    if (!stack.length) throw broken();
    return stack.pop();
  };
  const toMark = () => {
    const from = stack.lastIndexOf(mark);
    if (from < 0) throw broken();
    const items = stack.splice(from);
    items.shift();
    return items;
  };
  const top = () => stack[stack.length - 1];
  const fill = (pairs: unknown[]) => {
    const target = top();
    if (target instanceof Map) for (let i = 0; i + 1 < pairs.length; i += 2) target.set(pairs[i], pairs[i + 1]);
  };
  const extend = (items: unknown[]) => {
    const target = top();
    if (Array.isArray(target)) target.push(...items);
  };
  const long = (n: number) => {
    let out = 0n;
    const bytes = take(n);
    for (let i = n - 1; i >= 0; i--) out = (out << 8n) | BigInt(bytes[i] as number);
    if (n && (bytes[n - 1] as number) & 0x80) out -= 1n << BigInt(n * 8);
    return Number(out);
  };
  const persistent = (id: unknown): Storage => {
    const [what, kind, key] = Array.isArray(id) ? id : [];
    if (what !== "storage" || !(kind instanceof Named)) throw broken();
    return { kind: kind.name, key: String(key) };
  };

  for (;;) {
    const op = u8();
    switch (op) {
      case 0x80: u8(); break;
      case 0x95: take(8); break;
      case 0x2e: return pop();
      case 0x28: stack.push(mark); break;
      case 0x30: pop(); break;
      case 0x31: toMark(); break;
      case 0x4e: stack.push(null); break;
      case 0x88: stack.push(true); break;
      case 0x89: stack.push(false); break;
      case 0x4b: stack.push(u8()); break;
      case 0x4d: stack.push(take(2).readUInt16LE()); break;
      case 0x4a: stack.push(take(4).readInt32LE()); break;
      case 0x8a: stack.push(long(u8())); break;
      case 0x47: stack.push(take(8).readDoubleBE()); break;
      case 0x58: stack.push(text(u32())); break;
      case 0x8c: stack.push(text(u8())); break;
      case 0x43: stack.push(take(u8())); break;
      case 0x42: stack.push(take(u32())); break;
      case 0x5d: stack.push([]); break;
      case 0x7d: stack.push(new Map()); break;
      case 0x29: stack.push([]); break;
      case 0x8f: stack.push([]); break;
      case 0x85: stack.push([pop()]); break;
      case 0x86: { const b = pop(); stack.push([pop(), b]); break; }
      case 0x87: { const c = pop(); const b = pop(); stack.push([pop(), b, c]); break; }
      case 0x74: stack.push(toMark()); break;
      case 0x6c: stack.push(toMark()); break;
      case 0x64: { const pairs = toMark(); stack.push(new Map()); fill(pairs); break; }
      case 0x61: { const v = pop(); extend([v]); break; }
      case 0x65: extend(toMark()); break;
      case 0x90: extend(toMark()); break;
      case 0x73: { const v = pop(); const k = pop(); fill([k, v]); break; }
      case 0x75: fill(toMark()); break;
      case 0x71: memo.set(u8(), top()); break;
      case 0x72: memo.set(u32(), top()); break;
      case 0x94: memo.set(memo.size, top()); break;
      case 0x68: stack.push(memo.get(u8())); break;
      case 0x6a: stack.push(memo.get(u32())); break;
      case 0x63: { const from = line(); stack.push(new Named(`${from}.${line()}`)); break; }
      case 0x93: { const name = pop(); stack.push(new Named(`${String(pop())}.${String(name)}`)); break; }
      case 0x52: { const args = pop(); stack.push(call(pop(), args)); break; }
      case 0x81: { const args = pop(); stack.push(call(pop(), args)); break; }
      case 0x62: pop(); break;
      case 0x51: stack.push(persistent(pop())); break;
      default: throw broken();
    }
  }
}
