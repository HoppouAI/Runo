import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { ConnectorTool, StudioHost } from "@runo/shared";
import { config } from "../config";

type Kit = { studioTools: ConnectorTool<StudioHost>[] };

const file = resolve(config.root, "apps/web/src/features/studio/tools/index.ts");
let loading: Promise<Kit> | null = null;

export const studioKit = {
  available: existsSync(file),
  async tools(): Promise<ConnectorTool<StudioHost>[]> {
    if (!studioKit.available) return [];
    loading ??= import(pathToFileURL(file).href) as Promise<Kit>;
    try {
      return (await loading).studioTools;
    } catch (err) {
      console.error("the studio tools did not load", err);
      studioKit.available = false;
      return [];
    }
  },
};
