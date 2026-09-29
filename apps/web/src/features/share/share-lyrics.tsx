import { useEffect, useRef } from "react";
import { activeLine, isTagLine, type SharedSong } from "@opensuno/shared";
import { cn } from "@/lib/cn";
import type { ShareAudio } from "./share-player";

export function ShareLyrics({ song, audio }: { song: SharedSong; audio: ShareAudio }) {
  const started = audio.playing || audio.position > 0;
  const active = song.sync && started ? activeLine(song.sync.lines, audio.position) : -1;
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (audio.playing && active >= 0) activeRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active, audio.playing]);

  const jump = (seconds: number) => {
    audio.seek(seconds);
    if (!audio.playing) audio.toggle();
  };

  if (!song.sync) return <div className="text-base leading-7 whitespace-pre-wrap">{song.instrumental ? "[Instrumental]" : song.lyrics || "No lyrics for this one."}</div>;
  return (
    <div className="flex flex-col items-start text-base leading-7">
      {song.sync.lines.map((line, i) =>
        isTagLine(line.text) ? (
          <span key={i} className="mt-4 text-xs text-foreground-tertiary first:mt-0">
            {line.text}
          </span>
        ) : (
          <button
            key={i}
            ref={i === active ? activeRef : undefined}
            type="button"
            onClick={() => jump(line.start)}
            className={cn("text-left transition-colors hover:text-foreground-primary", !started ? "text-foreground-primary" : i === active ? "font-medium text-foreground-primary" : "text-foreground-tertiary")}
          >
            {line.text}
          </button>
        ),
      )}
    </div>
  );
}
