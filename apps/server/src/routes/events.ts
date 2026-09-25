import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { AppContext } from "../context";
import { currentUser } from "../auth/scope";

export function eventRoutes(ctx: AppContext) {
  const app = new Hono();

  app.get("/", (c) =>
    streamSSE(c, async (stream) => {
      let id = 0;
      const user = currentUser() ?? ctx.auth.localUser();
      const unsubscribe = ctx.events.subscribe(user, (event) => {
        void stream.writeSSE({ id: String(id++), event: event.type, data: JSON.stringify(event) });
      });
      stream.onAbort(unsubscribe);
      await stream.writeSSE({ event: "hello", data: "{}" });
      while (!stream.aborted) {
        await stream.sleep(5000);
        await stream.writeSSE({ event: "ping", data: "{}" });
      }
    }),
  );

  return app;
}
