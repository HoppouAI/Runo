import { z } from "zod";

export const connectorPath = "/mcp";
export const connectorKeyLimit = 20;

export type ConnectorTool<H> = {
  name: string;
  title: string;
  description: string;
  input: z.ZodObject;
  read: boolean;
  danger: boolean;
  outside: boolean;
  player: boolean;
  run: (args: Record<string, unknown>, host: H) => unknown;
};

type ToolSpec<S extends z.ZodRawShape, H> = {
  name: string;
  title: string;
  description: string;
  input: S;
  read?: boolean;
  danger?: boolean;
  outside?: boolean;
  player?: boolean;
  run: (args: z.output<z.ZodObject<S>>, host: H) => unknown;
};

export function connectorTool<S extends z.ZodRawShape, H>({ input, read = false, danger = false, outside = false, player = false, run, ...rest }: ToolSpec<S, H>): ConnectorTool<H> {
  return { ...rest, read, danger, outside, player, input: z.strictObject(input), run: run as ConnectorTool<H>["run"] };
}

export class ConnectorError extends Error {}

export const songIdPattern = /^[\w-]{1,80}$/;
export const idField = (what: string) => z.string().regex(songIdPattern, "That is not an id").describe(what);

export const ConnectorAccess = z.enum(["full", "read"]);
export type ConnectorAccess = z.infer<typeof ConnectorAccess>;

export const ConnectorKeyCreate = z.object({ name: z.string().trim().min(1, "Give the key a name").max(60), access: ConnectorAccess.default("full") });
export type ConnectorKeyCreate = z.infer<typeof ConnectorKeyCreate>;

export const ConnectorGrant = z.object({
  id: z.string(),
  kind: z.enum(["app", "key"]),
  name: z.string(),
  access: ConnectorAccess,
  hint: z.string(),
  createdAt: z.string(),
  lastUsedAt: z.string().nullable(),
});
export type ConnectorGrant = z.infer<typeof ConnectorGrant>;

export type ConnectorState = { on: boolean; url: string; publicUrl: string; open: boolean; studio: boolean; grants: ConnectorGrant[] };
export type ConnectorNewKey = { key: string; grant: ConnectorGrant };

const text = z.string().max(2000);

export const ConnectorAsk = z.object({
  response_type: text.default(""),
  client_id: text.default(""),
  redirect_uri: text.default(""),
  code_challenge: text.default(""),
  code_challenge_method: text.default(""),
  state: text.default(""),
  scope: text.default(""),
  resource: text.default(""),
});
export type ConnectorAsk = z.infer<typeof ConnectorAsk>;

export type ConnectorAskView = { valid: boolean; reason: string; app: string; host: string; local: boolean };

export const ConnectorAnswer = z.object({ ask: ConnectorAsk, allow: z.boolean(), access: ConnectorAccess.default("full") });
export type ConnectorAnswer = z.input<typeof ConnectorAnswer>;
