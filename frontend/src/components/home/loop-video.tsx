"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { FrameLabels } from "./compare-slider";
import { usePlaybackGate } from "./use-playback-gate";
import {
  onTransportKey,
  useFullscreen,
  useIdle,
  useMediaClock,
  VideoControls,
} from "./video-controls";

type Props = {
  src: string;
  poster: string;
  width: number;
  height: number;
  /** What the clip shows, for a screen reader. */
  label: string;
  className?: string;
};

/**
 * A muted looping clip that plays only while it is on screen, with the sharp frame on the left
 * and the same frame with bokeh on the right, labeled as the compare frames are.
 *
 * Its loading and playing follow `usePlaybackGate`. It has the same controls bar as the film
 * and the compare video, which fades out while the clip plays and returns with any movement,
 * and the same keys (see `onTransportKey`).
 */
export function LoopVideo({
  src,
  poster,
  width,
  height,
  label,
  className,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const gate = usePlaybackGate(container);
  const [playing, setPlaying] = useState(false);
  const [length, setLength] = useState(0);
  const [time, setTime] = useMediaClock(video, playing);
  const fullscreen = useFullscreen(container, video);
  const idle = useIdle(container, playing);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (gate.shouldPlay) {
      // A refused play (no gesture, no file yet) leaves the poster and the Play button.
      element.play().catch(() => {});
    } else {
      element.pause();
    }
  }, [gate.shouldPlay]);

  /** Acts on the press itself too: when autoplay was refused, `shouldPlay` is already true
   * and the effect above would not run again. */
  function toggle() {
    const element = video.current;
    if (playing) {
      gate.choose("pause");
      element?.pause();
    } else {
      gate.choose("play");
      element?.play().catch(() => {});
    }
  }

  function seek(seconds: number) {
    const element = video.current;
    if (!element) return;
    element.currentTime = Math.min(Math.max(seconds, 0), length);
    setTime(element.currentTime);
  }

  return (
    <div
      ref={container}
      onKeyDownCapture={(event) =>
        onTransportKey(event, {
          toggle,
          skip: (seconds) => seek((video.current?.currentTime ?? 0) + seconds),
          duration: length,
          toggleFullscreen: fullscreen.supported
            ? fullscreen.toggle
            : undefined,
        })
      }
      className={cn(
        "border-border group/frame relative w-full overflow-hidden rounded-md border bg-white [&:fullscreen]:bg-foreground [&:fullscreen]:rounded-none [&:fullscreen]:border-0",
        className,
      )}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      <video
        ref={video}
        src={src}
        poster={poster}
        width={width}
        height={height}
        muted
        loop
        playsInline
        preload={gate.preload}
        aria-label={label}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onLoadedMetadata={(event) => setLength(event.currentTarget.duration)}
        className="absolute inset-0 size-full object-cover group-[:fullscreen]/frame:object-contain"
      />
      <FrameLabels />
      <VideoControls
        subject="the looping clip"
        playing={playing}
        time={time}
        duration={length}
        onToggle={toggle}
        onSeek={seek}
        fullscreen={fullscreen.active}
        onToggleFullscreen={
          fullscreen.supported ? fullscreen.toggle : undefined
        }
        hidden={idle && playing}
        className="absolute inset-x-3 bottom-3 z-10"
      />
    </div>
  );
}
