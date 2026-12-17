import { audioContext, existingContext } from "./stream-player";

let analyser: AnalyserNode | null = null;
let element: HTMLAudioElement | null = null;
const tapped = new WeakSet<HTMLAudioElement>();
const sources = new Set<AudioNode>();

export function setVisualElement(audio: HTMLAudioElement | null) {
  element = audio;
}

export function addVisualSource(node: AudioNode) {
  sources.add(node);
  if (analyser) node.connect(analyser);
}

export function removeVisualSource(node: AudioNode) {
  sources.delete(node);
}

export function visualAnalyser(): AnalyserNode | null {
  const ctx = existingContext() ?? audioContext();
  if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  if (!analyser) {
    analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.72;
    for (const node of sources) node.connect(analyser);
  }
  if (element && !tapped.has(element) && ctx.state === "running") {
    try {
      const source = ctx.createMediaElementSource(element);
      source.connect(ctx.destination);
      source.connect(analyser);
      tapped.add(element);
    } catch {
      tapped.add(element);
    }
  }
  return analyser;
}
