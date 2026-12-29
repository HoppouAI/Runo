import { setAssetReader } from "./assets";
import { workInPlace } from "./audio-jobs";
import { workAudio } from "./audio-work";
import { setStepRunner, type StepRunner } from "./direct";
import { setWorklets } from "./graph";
import { setRoom } from "./render";

export { renderParts } from "./render";

type Parts = { worklet: (name: string) => string; readAsset: (id: string) => Promise<AudioBuffer>; room: () => { lanes: number; bytes: number }; runSteps: StepRunner };

export function setUp({ worklet, readAsset, room, runSteps }: Parts) {
  setWorklets({ effects: worklet("worklets.js"), rack: worklet("worklets-rack.js"), chaser: worklet("tune-chaser.js"), tune: worklet("tune-worklet.js") });
  setAssetReader(readAsset);
  setStepRunner(runSteps);
  workInPlace(workAudio);
  setRoom(room);
}
