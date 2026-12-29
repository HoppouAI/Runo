import { spawn } from "node:child_process";
import { resolve } from "node:path";

const port = process.env.RUNO_PORT || "8787";
const file = process.env.RUNO_PROJECT || process.argv[2] || "";

try {
  if (!file) throw new Error("No project file was given.");
  const res = await fetch(`http://127.0.0.1:${port}/api/studio/handoff`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: resolve(file) }) });
  const { id, error } = await res.json();
  if (!res.ok) throw new Error(error);
  const url = `http://localhost:${port}/studio?open=${id}`;
  const [command, ...args] = process.platform === "win32" ? ["cmd.exe", "/c", "start", "", url] : [process.platform === "darwin" ? "open" : "xdg-open", url];
  spawn(command, args, { detached: true, stdio: "ignore" }).unref();
} catch (err) {
  console.error(err instanceof Error ? err.message : "The project file could not be opened.");
  process.exitCode = 1;
}
