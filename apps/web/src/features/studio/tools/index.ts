import type { ConnectorTool, StudioHost } from "@runo/shared";
import { clipTools } from "./clips";
import { noteTools } from "./notes";
import { projectTools } from "./projects";
import { soundTools } from "./sound";
import { trackTools } from "./tracks";
import { midiTools } from "./midi";
import { vocalTools } from "./vocals";

export const studioTools: ConnectorTool<StudioHost>[] = [...projectTools, ...trackTools, ...clipTools, ...noteTools, ...vocalTools, ...midiTools,...soundTools];
