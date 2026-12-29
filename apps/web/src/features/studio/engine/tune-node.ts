import type { StudioDoc, StudioTrack } from "@runo/shared";
import { endWorker, worklet } from "./fx-core";
import { tuneOptions, tuneTurn, type TuneCurve } from "./tune-knobs";

export type SungNote = { at: number; note: number | null; target: number | null };

const kept = 48;
const fresh = 0.15;

export class TuneNode {
  readonly node: AudioWorkletNode;
  private look: string;
  private turned: string;
  private heard: SungNote[] = [];
  private watched = false;
  private doc: StudioDoc;

  constructor(ctx: BaseAudioContext, track: StudioTrack, doc: StudioDoc, live: boolean, beat: number, private curve?: TuneCurve) {
    const options = tuneOptions(track, doc, live);
    const turn = tuneTurn(track, doc, beat);
    this.doc = doc;
    this.look = JSON.stringify(options);
    this.turned = JSON.stringify(turn);
    this.node = worklet(ctx, "runo-tune", { processorOptions: { ...options, knobs: turn, curve } });
  }

  update(track: StudioTrack, doc: StudioDoc, live: boolean, beat: number) {
    const options = tuneOptions(track, doc, live);
    const look = JSON.stringify(options);
    if (look !== this.look) {
      this.look = look;
      const turn = tuneTurn(track, doc, beat);
      this.turned = JSON.stringify(turn);
      this.node.port.postMessage({ ...options, knobs: turn });
    }
    this.doc = doc;
    this.ride(track, beat);
  }

  ride(track: StudioTrack, beat: number) {
    if (this.curve) return;
    const turn = tuneTurn(track, this.doc, beat);
    const turned = JSON.stringify(turn);
    if (turned === this.turned) return;
    this.turned = turned;
    this.node.port.postMessage({ turn });
  }

  sungAt(time: number) {
    if (!this.watched) {
      this.watched = true;
      this.node.port.onmessage = ({ data }: MessageEvent<SungNote>) => {
        this.heard.push(data);
        if (this.heard.length > kept) this.heard.shift();
      };
      this.node.port.postMessage("watch");
    }
    const last = this.heard.findLast((s) => s.at <= time);
    return last && last.note !== null && last.target !== null && time - last.at < fresh ? { note: last.note, target: last.target } : null;
  }

  end() {
    endWorker(this.node);
  }
}
