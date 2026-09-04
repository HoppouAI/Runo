import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { AppContext } from "../context";

export function eventRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", (c) =>
    streamSSE(c, async (stream) => {
      let id = 0;
      const unsubscribe = ctx.events.subscribe((event) => {
        void stream.writeSSE({ id: String(id++), event: event.type, data: JSON.stringify(event) });
      });
      stream.onAbort(unsubscribe);
      await stream.writeSSE({ event: "hello", data: "{}" });
      while (!stream.aborted) {
        await stream.sleep(15000);
        await stream.writeSSE({ event: "ping", data: "{}" });
      }
    }),
  );

  return app;
}
