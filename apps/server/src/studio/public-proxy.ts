import { lookup } from "node:dns/promises";
import { createServer, request, type IncomingMessage, type ServerResponse } from "node:http";
import { BlockList, connect, isIP, type AddressInfo, type Socket } from "node:net";
import type { Duplex } from "node:stream";

const privateNets: [string, number][] = [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4]];
const closed = new BlockList();
for (const [net, bits] of privateNets) closed.addSubnet(net, bits, "ipv4");
const open6 = new BlockList();
open6.addSubnet("2000::", 3, "ipv6");
for (const [net, bits] of [["2001::", 32], ["2002::", 16], ["2001:db8::", 32]] as const) closed.addSubnet(net, bits, "ipv6");

export class NotPublic extends Error {}

export function isPublic(address: string) {
  const kind = isIP(address);
  if (kind === 4) return !closed.check(address, "ipv4");
  return kind === 6 && open6.check(address, "ipv6") && !closed.check(address, "ipv6");
}

export async function publicAddress(host: string) {
  const name = host.replace(/^\[|\]$/g, "");
  const found = isIP(name) ? [{ address: name, family: isIP(name) }] : await lookup(name, { all: true });
  const allowed = found.filter((f) => isPublic(f.address));
  const pick = allowed.find((f) => f.family === 4) ?? allowed[0];
  if (!pick) throw new NotPublic("That address is not on the public internet");
  return pick.address;
}

async function tunnel(req: IncomingMessage, client: Duplex, head: Buffer) {
  client.on("error", () => client.destroy());
  try {
    const { hostname, port } = new URL(`http://${req.url}`);
    const far: Socket = connect({ host: await publicAddress(hostname), port: Number(port) || (req.url?.endsWith(":80") ? 80 : 443) });
    far.on("error", () => client.destroy());
    client.on("close", () => far.destroy());
    far.on("close", () => client.destroy());
    far.once("connect", () => {
      client.write("HTTP/1.1 200 Connection established\r\n\r\n");
      if (head.length > 0) far.write(head);
      far.pipe(client).pipe(far);
    });
  } catch {
    client.end("HTTP/1.1 403 Forbidden\r\nconnection: close\r\n\r\n");
  }
}

async function pass(req: IncomingMessage, res: ServerResponse) {
  try {
    const url = new URL(req.url ?? "");
    if (url.protocol !== "http:") throw new NotPublic("Only http works here");
    const { "proxy-connection": _, ...rest } = req.headers;
    const headers = { ...rest, host: url.host };
    const far = request({ host: await publicAddress(url.hostname), port: Number(url.port) || 80, path: `${url.pathname}${url.search}`, method: req.method, headers, agent: false }, (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(res);
    });
    far.on("error", () => (res.headersSent ? res.destroy() : res.writeHead(502).end()));
    res.on("close", () => far.destroy());
    req.pipe(far);
  } catch {
    res.writeHead(403).end();
  }
}

let started: Promise<string> | null = null;

export const publicProxy = () =>
  (started ??= new Promise<string>((done, fail) => {
    const server = createServer((req, res) => void pass(req, res));
    server.on("connect", (req, client, head) => void tunnel(req, client, head));
    server.on("error", (err) => {
      started = null;
      fail(err);
    });
    server.listen(0, "127.0.0.1", () => done(`http://127.0.0.1:${(server.address() as AddressInfo).port}`));
    server.unref();
  }));
