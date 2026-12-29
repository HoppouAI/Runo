import { studioRate } from "./assets";
import { setStepRunner } from "./direct";
import { setWorklets } from "./graph";
import { stepWorkers } from "./step-jobs";
import chaser from "./tune-chaser.js?url&no-inline";
import tune from "./tune-worklet.js?url";
import effects from "./worklets.js?url";

setWorklets({ effects, chaser, tune });
setStepRunner(stepWorkers([effects, chaser, tune], studioRate));
