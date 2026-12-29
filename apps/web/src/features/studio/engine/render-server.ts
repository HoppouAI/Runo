import { setAssetReader } from "./assets";
import { workInPlace } from "./audio-jobs";
import { workAudio } from "./audio-work";
import { setStepRunner, type StepRunner } from "./direct";
import { setFontReader } from "./fonts";
import { setWorklets } from "./graph";
import { setRoom } from "./render";

export { renderParts } from "./render";

type Parts = { worklet: (name: string) => string; readAsset: (id: string) => Promise<AudioBuffer>; readFont: (id: string) => Promise<ArrayBuffer>; room: () => { lanes: number; bytes: number }; runSteps: StepRunner };

export function setUp({ worklet, readAsset, readFont, room, runSteps }: Parts) {
  setWorklets({ effects: worklet("worklets.js"), rack: worklet("worklets-rack.js"), voice: ["tune-parts.js", "tune-chaser.js", "tune-worklet.js", "voice-worklet.js"].map(worklet) });
  setAssetReader(readAsset);
  setFontReader(readFont);
  setStepRunner(runSteps);
  workInPlace(workAudio);
  setRoom(room);
}
