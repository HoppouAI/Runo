import { workAudio, type AudioDone, type AudioJob } from "./audio-work";

self.onmessage = (e: MessageEvent<AudioJob>) => {
  let done: AudioDone;
  try {
    done = workAudio(e.data);
  } catch (err) {
    done = { id: e.data.id, channels: [], error: err instanceof Error ? err.message : "The audio could not be processed" };
  }
  (self as unknown as Worker).postMessage(done, done.channels.map((c) => c.buffer));
};
