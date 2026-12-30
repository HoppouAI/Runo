import { setAssetReader } from "./assets";
import { workInPlace } from "./audio-jobs";
import { workAudio } from "./audio-work";
import { setStepRunner, type StepRunner } from "./direct";
import { setFontReader } from "./fonts";
import { setWorklets } from "./graph";
import { addPlugin, setPluginRunner, type PluginRunner } from "./plugins";
import { setRoom } from "./render";
import type { StudioPlugin } from "@runo/shared";

export { renderParts } from "./render";

type Parts = { worklet: (name: string) => string; readAsset: (id: string) => Promise<AudioBuffer>; readFont: (id: string) => Promise<ArrayBuffer>; room: () => { lanes: number; bytes: number }; runSteps: StepRunner; plugins: StudioPlugin[]; runPlugin: PluginRunner };

export function setUp({ worklet, readAsset, readFont, room, runSteps, plugins, runPlugin }: Parts) {
  setWorklets({ effects: worklet("worklets.js"), rack: worklet("worklets-rack.js"), tape: worklet("tape-stop-worklet.js"), voice: ["tune-parts.js", "tune-chaser.js", "tune-worklet.js", "voice-worklet.js", "harmony-worklet.js", "vocoder-worklet.js", "chop-worklet.js", "hyper-worklet.js", "doll-worklet.js"].map(worklet) });
  setAssetReader(readAsset);
  setFontReader(readFont);
  setStepRunner(runSteps);
  plugins.forEach(addPlugin);
  setPluginRunner(runPlugin);
  workInPlace(workAudio);
  setRoom(room);
}
