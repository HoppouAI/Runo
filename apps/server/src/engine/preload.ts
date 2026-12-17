import type { ModelEngine } from "@runo/shared";
import type { AppContext } from "../context";

const hosts = (ctx: AppContext) => ({ ace: ctx.engine, yue2: ctx.yue2, flash: ctx.flash });

export function startPreloaded(ctx: AppContext, only: ModelEngine[] = ctx.settings.server().preload, restartRunning = false) {
  const engines = hosts(ctx);
  for (const name of only) {
    const engine = engines[name];
    if (engine.status().state === "stopped") void engine.start();
    else if (restartRunning && engine.isReady()) void engine.restart();
  }
}
