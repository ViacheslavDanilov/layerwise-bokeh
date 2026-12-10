"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { FrameLabels } from "./compare-slider";
import { usePlaybackGate } from "./use-playback-gate";
import { CHIP } from "./video-controls";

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
 * Its loading and playing follow `usePlaybackGate`. A clip that moves by itself needs only a
 * way to stop it, so its one control is a Pause and Play chip, in the look of the controls
 * bar of the film and the compare video.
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

  return (
    <div
      ref={container}
      className={cn(
        "border-border relative w-full overflow-hidden rounded-md border bg-white",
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
        className="absolute inset-0 size-full object-cover"
      />
      <FrameLabels />
      <button
        type="button"
        onClick={toggle}
        className={cn(
          CHIP,
          "absolute right-3 bottom-3 h-9 gap-1.5 px-3 after:absolute after:-inset-1 after:content-['']",
        )}
      >
        {playing ? (
          <Pause aria-hidden className="size-3.5 fill-current" />
        ) : (
          <Play aria-hidden className="size-3.5 fill-current" />
        )}
        {playing ? "Pause" : "Play"}
        <span className="sr-only"> the looping clip</span>
      </button>
    </div>
  );
}
