import { studioRate } from "./assets";
import { setStepRunner } from "./direct";
import { setWorklets } from "./graph";
import { stepWorkers } from "./step-jobs";
import chaser from "./tune-chaser.js?url&no-inline";
import tune from "./tune-worklet.js?url";
import rack from "./worklets-rack.js?url";
import effects from "./worklets.js?url";

setWorklets({ effects, rack, chaser, tune });
setStepRunner(stepWorkers([effects, rack, chaser, tune], studioRate));
