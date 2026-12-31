import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Meter } from "./controls";
import { player } from "./engine/player";
import { listMics, micStream, useInput } from "./engine/recorder";

export type OpenMic = { ctx: AudioContext; source: MediaStreamAudioSourceNode; analyser: AnalyserNode };
type Held = OpenMic & { stream: MediaStream };

const levelData = new Float32Array(1024);

export function useMic() {
  const deviceId = useInput((s) => s.deviceId);
  const [state, setState] = useState<"off" | "opening" | "on">("off");
  const [mic, setMic] = useState<OpenMic | null>(null);
  const held = useRef<Held | null>(null);
  const turn = useRef(0);

  const close = useCallback(() => {
    turn.current++;
    held.current?.stream.getTracks().forEach((t) => t.stop());
    held.current?.source.disconnect();
    held.current = null;
    setMic(null);
    setState("off");
  }, []);

  const open = useCallback(async (): Promise<OpenMic | null> => {
    close();
    const mine = turn.current;
    setState("opening");
    try {
      const ctx = await player.prepare();
      const stream = await micStream({ stereo: false, clean: false });
      if (turn.current !== mine) {
        stream.getTracks().forEach((t) => t.stop());
        return null;
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = new AnalyserNode(ctx, { fftSize: 8192 });
      source.connect(analyser);
      held.current = { ctx, source, analyser, stream };
      stream.getAudioTracks()[0]?.addEventListener("ended", () => turn.current === mine && close());
      setMic(held.current);
      setState("on");
      return held.current;
    } catch (err) {
      if (turn.current !== mine) return null;
      if (!useInput.getState().error) useInput.setState({ error: err instanceof Error ? err.message : "The microphone could not be opened" });
      setState("off");
      return null;
    }
  }, [close]);

  useEffect(() => {
    let gone = false;
    useInput.setState({ error: "" });
    const refresh = () => void listMics().catch(() => undefined);
    refresh();
    navigator.mediaDevices?.addEventListener("devicechange", refresh);
    void navigator.permissions
      ?.query({ name: "microphone" as PermissionName })
      .then((p) => void (!gone && !held.current && p.state === "granted" && open()))
      .catch(() => undefined);
    return () => {
      gone = true;
      navigator.mediaDevices?.removeEventListener("devicechange", refresh);
      close();
    };
  }, [open, close]);

  useEffect(() => {
    if (held.current) void open();
  }, [deviceId, open]);

  const level = useCallback(() => {
    if (!held.current) return 0;
    held.current.analyser.getFloatTimeDomainData(levelData);
    return levelData.reduce((top, x) => Math.max(top, Math.abs(x)), 0);
  }, []);

  return { state, mic, open, close, level };
}

export function MicPicker({ mic: { state, open, close, level }, locked = false }: { mic: ReturnType<typeof useMic>; locked?: boolean }) {
  const { devices, deviceId, error, change } = useInput();
  const known = devices.some((d) => d.id === deviceId);
  const options = devices.length > 0 ? devices.map((d) => ({ value: d.id, label: d.label })) : [{ value: "", label: "Default microphone" }];
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <Select ariaLabel="Microphone" size="sm" icon={<Mic />} className="min-w-0 flex-1 rounded-xl" disabled={locked || devices.length === 0} value={known ? deviceId : (options[0]?.value ?? "")} options={options} onChange={(id) => change({ deviceId: id })} />
        {state === "on" ? (
          <Button variant="standard" shape="rounded" disabled={locked} onClick={close}>
            <Square size={13} fill="currentColor" /> Stop
          </Button>
        ) : (
          <Button variant="primary" shape="rounded" disabled={state === "opening"} onClick={() => void open()}>
            Start
          </Button>
        )}
      </div>
      <Meter read={level} className="h-1 w-full" />
      {error && (
        <p role="alert" className="text-xs text-accent-error">
          {error}
        </p>
      )}
    </div>
  );
}
