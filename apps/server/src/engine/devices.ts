import type { GpuBackend, Settings } from "@runo/shared";

const family: Record<GpuBackend, RegExp | null> = { auto: /./, cuda: /^CUDA/i, vulkan: /^Vulkan/i, cpu: null };

const fits = (backend: GpuBackend, device: string) => !!device && !!family[backend]?.test(device);

export function mainDevice(s: Settings) {
  return fits(s.backend, s.mainGpu) ? s.mainGpu : "";
}

export function helperDevice(s: Settings) {
  const helper = fits(s.backend, s.helperGpu) ? s.helperGpu : "";
  return helper && helper !== mainDevice(s) ? helper : "";
}

export function deviceArgs(s: Settings, withHelper: boolean) {
  const args: string[] = [];
  const main = mainDevice(s);
  if (main) args.push("--device", main);
  const helper = withHelper ? helperDevice(s) : "";
  if (helper) args.push("--helper-device", helper);
  return args;
}
