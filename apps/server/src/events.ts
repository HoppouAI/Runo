import { EventEmitter } from "node:events";
import type { ServerEvent } from "@opensuno/shared";

type Listener = (event: ServerEvent) => void;

export class EventBus {
  private emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  emit(event: ServerEvent) {
    this.emitter.emit("event", event);
  }

  subscribe(listener: Listener) {
    this.emitter.on("event", listener);
    return () => {
      this.emitter.off("event", listener);
    };
  }

  toast(level: "info" | "error", message: string) {
    this.emit({ type: "toast", level, message });
  }
}
