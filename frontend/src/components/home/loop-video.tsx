"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { FrameLabels } from "./compare-slider";
import { usePlaybackGate } from "./use-playback-gate";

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
 * A muted looping clip with the browser's own controls, that plays only while it is on screen:
 * the sharp frame on the left and the same frame with bokeh on the right, labeled as the
 * compare frames are.
 *
 * Its loading and playing follow `usePlaybackGate`. The visitor's own pause with the native
 * control wins over it until the page is left, and so does a Play pressed where the gate had
 * not asked for one (reduced motion, or after a pause). A pause the gate itself makes, when the
 * clip leaves the screen, is told apart by a flag and is not taken for the visitor's.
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
  /** Set when the gate pauses the clip, so the pause event that follows is not the visitor's. */
  const pausedByGate = useRef(false);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (gate.shouldPlay) {
      // A refused play (no gesture, no file yet) leaves the poster and the native Play button.
      element.play().catch(() => {});
    } else if (!element.paused) {
      pausedByGate.current = true;
      element.pause();
    }
  }, [gate.shouldPlay]);

  return (
    <div
      ref={container}
      className={cn(
        "border-border relative w-full overflow-hidden rounded-md border bg-white",
        className,
      )}
    >
      <video
        ref={video}
        src={src}
        poster={poster}
        width={width}
        height={height}
        controls
        muted
        loop
        playsInline
        preload={gate.preload}
        aria-label={label}
        onPlay={() => {
          if (!gate.shouldPlay) gate.choose("play");
        }}
        onPause={() => {
          // Any pause but the gate's is the visitor's, even one the gate would have made too:
          // played and paused while barely on screen, the clip must not restart on return.
          if (pausedByGate.current) pausedByGate.current = false;
          else gate.choose("pause");
        }}
        className="block h-auto w-full"
        style={{ aspectRatio: `${width} / ${height}` }}
      />
      <FrameLabels />
    </div>
  );
}
