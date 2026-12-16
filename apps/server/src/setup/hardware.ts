import { execFile } from "node:child_process";
import { existsSync, statfsSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { dirname } from "node:path";
import { promisify } from "node:util";
import type { GpuBackend, HardwareInfo } from "@runo/shared";
import { config } from "../config";

const run = promisify(execFile);

async function nvidia(): Promise<HardwareInfo["gpus"]> {
  try {
    const { stdout } = await run("nvidia-smi", ["--query-gpu=name,memory.total", "--format=csv,noheader,nounits"], { timeout: 5000, windowsHide: true });
    return stdout
      .split(/\r?\n/)
      .map((line) => line.split(",").map((s) => s.trim()))
      .filter(([name]) => !!name)
      .map(([name, mb]) => ({ name: name!, vramGb: Math.round((Number(mb) / 1024) * 10) / 10, vendor: "nvidia" as const }));
  } catch {
    return [];
  }
}

async function windowsAdapters(): Promise<HardwareInfo["gpus"]> {
  if (process.platform !== "win32") return [];
  const script = "Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*' -ErrorAction SilentlyContinue | ForEach-Object { $_.DriverDesc + '|' + $_.'HardwareInformation.qwMemorySize' }";
  try {
    const { stdout } = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { timeout: 8000, windowsHide: true });
    return stdout
      .split(/\r?\n/)
      .map((line) => line.trim().split("|"))
      .filter(([name]) => !!name && !/basic display|basic render|remote|virtual|parsec|indirect/i.test(name!))
      .map(([name, bytes]) => {
        const vendor = /nvidia|geforce|rtx|quadro|tesla/i.test(name!) ? "nvidia" : /amd|radeon/i.test(name!) ? "amd" : /intel|arc/i.test(name!) ? "intel" : "other";
        return { name: name!, vramGb: bytes ? Math.round((Number(bytes) / 1024 ** 3) * 10) / 10 : 0, vendor: vendor as HardwareInfo["gpus"][number]["vendor"] };
      });
  } catch {
    return [];
  }
}

function freeDisk(path: string) {
  let dir = path;
  while (!existsSync(dir) && dirname(dir) !== dir) dir = dirname(dir);
  try {
    const s = statfsSync(dir);
    return Math.round(((s.bavail * s.bsize) / 1e9) * 10) / 10;
  } catch {
    return 0;
  }
}

let cached: { at: number; info: HardwareInfo } | null = null;

export async function detectHardware(): Promise<HardwareInfo> {
  if (cached && Date.now() - cached.at < 60_000) return { ...cached.info, freeDiskGb: freeDisk(config.modelsDir) };
  const fromSmi = await nvidia();
  const fromOs = await windowsAdapters();
  const gpus = [...fromSmi, ...fromOs.filter((g) => !(g.vendor === "nvidia" && fromSmi.length > 0))];
  const best = [...gpus].sort((a, b) => b.vramGb - a.vramGb)[0];
  const backend: GpuBackend = !best ? "cpu" : best.vendor === "nvidia" ? "cuda" : "vulkan";
  const info: HardwareInfo = {
    platform: process.platform,
    cpu: cpus()[0]?.model.trim() ?? "",
    cores: cpus().length,
    ramGb: Math.round(totalmem() / 1024 ** 3),
    gpus,
    backend,
    freeDiskGb: freeDisk(config.modelsDir),
    modelsDir: config.modelsDir,
    canDownloadEngine: process.platform === "win32" || (process.platform === "linux" && process.arch === "x64" && backend === "cuda"),
  };
  cached = { at: Date.now(), info };
  return info;
}
