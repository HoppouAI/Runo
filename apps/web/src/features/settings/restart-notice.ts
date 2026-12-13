import type { Settings } from "@runo/shared";

export type RestartNotice = { title: string; body: string; action: string };

const cutOff = "Anything rendering right now gets cut off and has to be made again.";

export function restartNotice(patch: Partial<Settings>, current: Settings): RestartNotice | null {
  const changed = <K extends keyof Settings>(key: K) => patch[key] !== undefined && patch[key] !== current[key];
  const mode = patch.engineMode ?? current.engineMode;

  if (changed("engineMode")) {
    return mode === "remote"
      ? { title: "Render on another server?", body: `Runo stops the engine on this computer and sends songs to the server address instead. ${cutOff}`, action: "Switch servers" }
      : { title: "Render on this computer?", body: `Runo disconnects from the other server and starts its own engine here. ${cutOff}`, action: "Switch to this computer" };
  }
  if (mode === "remote" && changed("engineUrl")) {
    return { title: "Connect to the new address?", body: `Runo drops the current server and reconnects to this one. ${cutOff}`, action: "Reconnect" };
  }
  if (changed("backend")) {
    return { title: "Restart the engines?", body: `Switching the hardware restarts the music engine and YuE2 if they are running. ${cutOff}`, action: "Change and restart" };
  }
  if (mode === "local" && (changed("modelMemory") || changed("decodeTile") || changed("idleUnload"))) {
    return { title: "Restart the engine?", body: `The engine and YuE2 restart to pick this up if they are running. ${cutOff}`, action: "Change and restart" };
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
