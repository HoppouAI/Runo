import { studioRate } from "./assets";
import { setStepRunner } from "./direct";
import { setWorklets } from "./graph";
import { stepWorkers } from "./step-jobs";
import chaser from "./tune-chaser.js?url&no-inline";
import parts from "./tune-parts.js?url&no-inline";
import tape from "./tape-stop-worklet.js?url&no-inline";
import tune from "./tune-worklet.js?url&no-inline";
import shaper from "./voice-worklet.js?url&no-inline";
import rack from "./worklets-rack.js?url";
import effects from "./worklets.js?url";

const voice = [parts, chaser, tune, shaper];

setWorklets({ effects, rack, tape, voice });
setStepRunner(stepWorkers([effects, rack, tape, ...voice], studioRate));
