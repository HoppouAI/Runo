export const asMap = (v: unknown) => (v instanceof Map ? (v as Map<unknown, unknown>) : null);
export const asCount = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(0xffffffff, Math.round(v))) : 0);
export const asName = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 80) : "");

export function clock(v: unknown) {
  const m = typeof v === "string" ? /^(\d+):(\d+):(\d+)/.exec(v) : null;
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0;
}
