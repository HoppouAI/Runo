import type { Settings } from "@runo/shared";

export type RestartNotice = { title: string; body: string; action: string };

const cutOff = "Anything rendering right now gets cut off and has to be made again.";

export function restartNotice(patch: Partial<Settings>, current: Settings): RestartNotice | null {
  const changed = <K extends keyof Settings>(key: K) => patch[key] !== undefined && patch[key] !== current[key];

  if (changed("backend")) {
    return { title: "Restart the engine?", body: `Switching the hardware restarts the Runo engine and every model running in it. ${cutOff}`, action: "Change and restart" };
  }
  if (changed("modelMemory") || changed("idleUnload")) {
    return { title: "Restart the models?", body: `ACE-Step, YuE2 and Flash restart to pick this up if they are running. ${cutOff}`, action: "Change and restart" };
  }
  if (patch.preload?.some((e) => !current.preload.includes(e))) {
    return { title: "Load it now?", body: `If it is already running it restarts so its models load right away. ${cutOff}`, action: "Load now" };
  }
  if (changed("decodeTile")) {
    return { title: "Restart ACE-Step and YuE2?", body: `ACE-Step and YuE2 restart to pick this up if they are running. ${cutOff}`, action: "Change and restart" };
  }
  if (patch.yue2 && patch.yue2.kvQ8 !== current.yue2.kvQ8) {
    return { title: "Restart YuE2?", body: `YuE2 restarts to pick this up if it is running. ${cutOff}`, action: "Change and restart" };
  }
  const f = patch.flash;
  if (f && (f.bits !== current.flash.bits || f.model !== current.flash.model || f.loops !== current.flash.loops || f.drafter !== current.flash.drafter)) {
    return { title: "Restart ACE Music Flash?", body: `Flash reloads its language model to pick this up if it is running, about half a minute. ${cutOff}`, action: "Change and restart" };
  }
  return null;
}
