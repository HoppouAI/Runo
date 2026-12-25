import { setWorklets } from "./graph";
import chaser from "./tune-chaser.js?url&no-inline";
import tune from "./tune-worklet.js?url";
import effects from "./worklets.js?url";

setWorklets({ effects, chaser, tune });
