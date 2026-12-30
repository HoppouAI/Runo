import { studioRate } from "./assets";
import chop from "./chop-worklet.js?url&no-inline";
import { setStepRunner } from "./direct";
import { setWorklets } from "./graph";
import doll from "./doll-worklet.js?url&no-inline";
import harmony from "./harmony-worklet.js?url&no-inline";
import hyper from "./hyper-worklet.js?url&no-inline";
import { stepWorkers } from "./step-jobs";
import chaser from "./tune-chaser.js?url&no-inline";
import parts from "./tune-parts.js?url&no-inline";
import tape from "./tape-stop-worklet.js?url&no-inline";
import tune from "./tune-worklet.js?url&no-inline";
import vocoder from "./vocoder-worklet.js?url&no-inline";
import shaper from "./voice-worklet.js?url&no-inline";
import rack from "./worklets-rack.js?url";
import effects from "./worklets.js?url";

const voice = [parts, chaser, tune, shaper, harmony, vocoder, chop, hyper, doll];

setWorklets({ effects, rack, tape, voice });
setStepRunner(stepWorkers([effects, rack, tape, ...voice], studioRate));
