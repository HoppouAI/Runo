export const floats = (b: Buffer) => (b.byteOffset % 4 ? new Float32Array(new Uint8Array(b).buffer, 0, b.length >> 2) : new Float32Array(b.buffer, b.byteOffset, b.length >> 2));
export const bytes = (f: Float32Array) => Buffer.from(f.buffer, f.byteOffset, f.byteLength);
