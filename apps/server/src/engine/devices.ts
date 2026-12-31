import type { GpuBackend, Settings } from "@runo/shared";
import { config } from "../config";

const family: Record<GpuBackend, RegExp | null> = { auto: /./, cuda: /^CUDA/i, vulkan: /^Vulkan/i, cpu: null };

const fits = (backend: GpuBackend, device: string) => !!device && !!family[backend]?.test(device);

export function mainDevice(s: Settings) {
  return fits(s.backend, s.mainGpu) ? s.mainGpu : "";
}

export function helperDevice(s: Settings) {
  const helper = fits(s.backend, s.helperGpu) ? s.helperGpu : "";
  return helper && helper !== mainDevice(s) ? helper : "";
}

export function songDevice(s: Settings) {
  if (s.backend === "cpu" || mainDevice(s)) return "";
  const other = [config.flashGpu, config.yue2Gpu].map(Number).find((n) => n > 0);
  return other ? `${s.backend === "vulkan" ? "Vulkan" : "CUDA"}${other}` : "";
}

export function deviceArgs(s: Settings, withHelper: boolean) {
  const args: string[] = [];
  const main = mainDevice(s);
  if (main) args.push("--device", main);
  const helper = withHelper ? helperDevice(s) : "";
  if (helper) args.push("--helper-device", helper);
  return args;
}
