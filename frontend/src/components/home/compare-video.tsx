"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { DIVIDER_FRAME, Divider, useDivider } from "./compare-slider";
import { usePlaybackGate } from "./use-playback-gate";
import {
  onTransportKey,
  useFullscreen,
  useIdle,
  useMediaClock,
  VideoControls,
} from "./video-controls";

type Clip = { src: string; poster: string };

type Props = {
  /** The all-in-focus clip, under the other, visible left of the divider. */
  sharp: Clip;
  /** The same clip with bokeh, visible right of the divider. */
  bokeh: Clip;
  width: number;
  height: number;
  /** The clips' length in seconds, for the scrubber until the files have arrived. */
  duration: number;
  /** What the pair shows, for a screen reader. */
  label: string;
  /** Names the divider's handle. */
  handleLabel: string;
  className?: string;
};

/** The compare clips' frame rate. */
const FPS = 24;

/** A frame and a half: the most the two may drift apart. */
const DRIFT = 1.5 / FPS;

function playBoth(
  clock: HTMLVideoElement | null,
  follower: HTMLVideoElement | null,
) {
  if (!clock || !follower) return;
  follower.currentTime = clock.currentTime;
  Promise.all([clock.play(), follower.play()]).catch(() => {});
}

/** Less than this apart is the same instant: a seek to a time the follower has is skipped. */
const SAME = 1e-3;

/** Sets the follower to the clock's own time, unless it is there already. */
function follow(
  clock: HTMLVideoElement | null,
  follower: HTMLVideoElement | null,
) {
  if (!clock || !follower) return;
  if (Math.abs(follower.currentTime - clock.currentTime) > SAME) {
    follower.currentTime = clock.currentTime;
  }
}

/**
 * Pauses both and puts them on the same frame. Two pauses land on different video frames, and
 * the picture a paused video shows is the last one it presented, not the one its clock has
 * reached, so a pair left alone stops up to a frame apart. Seeking both to one time after they
 * are paused gives both the frame of that time. The time is the middle of the frame the clock
 * has reached, not the clock's own: Chrome skips a seek to the time a paused video already has,
 * which would leave the clock on the frame it last presented, now and then one behind.
 */
function pauseBoth(
  clock: HTMLVideoElement | null,
  follower: HTMLVideoElement | null,
) {
  clock?.pause();
  follower?.pause();
  if (!clock || !follower) return;
  // Before the clock has its metadata it has no frames: the follower waits at its time.
  if (clock.readyState < HTMLMediaElement.HAVE_METADATA) {
    follower.currentTime = clock.currentTime;
    return;
  }
  // The last frame at most, for a clock paused at its very end.
  const last = Math.max(0, Math.round(clock.duration * FPS) - 1);
  const frame = Math.min(Math.floor(clock.currentTime * FPS), last);
  const time = (frame + 0.5) / FPS;
  clock.currentTime = time;
  follower.currentTime = time;
}

/**
 * The before and after slider for video: the sharp clip and the clip with bokeh lie over each
 * other, clipped at one draggable and keyboard divider, and play on one clock. The bar drives
 * both; the sharp clip is the clock, and the other follows it, seeked back whenever it is a
 * frame and a half away while they play, which a loop's wrap or a stall can cause. Paused,
 * they are put on the same frame (see `pauseBoth`). Both clips are posters until the section
 * is near the viewport (see `usePlaybackGate`), and the posters are plain images, so nothing
 * is fetched before then.
 */
export function CompareVideo({
  sharp,
  bokeh,
  width,
  height,
  duration,
  label,
  handleLabel,
  className,
}: Props) {
  const { position, frameRef, frameHandlers, handleRef, onHandleKeyDown } =
    useDivider();
  const sharpVideo = useRef<HTMLVideoElement>(null);
  const bokehVideo = useRef<HTMLVideoElement>(null);
  const gate = usePlaybackGate(frameRef);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState({ sharp: false, bokeh: false });
  const [length, setLength] = useState(duration);
  const [time, setTime] = useMediaClock(sharpVideo, playing);
  const fullscreen = useFullscreen(frameRef);
  const idle = useIdle(frameRef, playing);

  useEffect(() => {
    if (gate.shouldPlay) playBoth(sharpVideo.current, bokehVideo.current);
    else pauseBoth(sharpVideo.current, bokehVideo.current);
  }, [gate.shouldPlay, sharpVideo, bokehVideo]);

  // The drift check runs on every frame the sharp clip shows, where the browser can say so,
  // and on its time updates where it cannot.
  useEffect(() => {
    const clock = sharpVideo.current;
    const follower = bokehVideo.current;
    if (!clock || !follower) return;
    const align = () => {
      if (Math.abs(follower.currentTime - clock.currentTime) > DRIFT) {
        follower.currentTime = clock.currentTime;
      }
    };
    if (typeof clock.requestVideoFrameCallback === "function") {
      let id = 0;
      const watch = () => {
        align();
        id = clock.requestVideoFrameCallback(watch);
      };
      id = clock.requestVideoFrameCallback(watch);
      return () => clock.cancelVideoFrameCallback(id);
    }
    clock.addEventListener("timeupdate", align);
    return () => clock.removeEventListener("timeupdate", align);
  }, [sharpVideo, bokehVideo]);

  function toggle() {
    if (sharpVideo.current?.paused !== false) {
      gate.choose("play");
      playBoth(sharpVideo.current, bokehVideo.current);
    } else {
      gate.choose("pause");
      pauseBoth(sharpVideo.current, bokehVideo.current);
    }
  }

  function seek(to: number) {
    const target = Math.min(Math.max(to, 0), length);
    for (const element of [sharpVideo.current, bokehVideo.current]) {
      if (element) element.currentTime = target;
    }
    setTime(target);
  }

  const clip = { clipPath: `inset(0 0 0 ${position}%)` };
  const layer =
    "absolute inset-0 size-full object-cover group-[:fullscreen]/frame:object-contain";
  return (
    <div
      ref={frameRef}
      {...frameHandlers}
      onKeyDownCapture={(event) =>
        onTransportKey(event, {
          toggle,
          skip: (seconds) =>
            seek((sharpVideo.current?.currentTime ?? 0) + seconds),
          duration: length,
          toggleFullscreen: fullscreen.supported
            ? fullscreen.toggle
            : undefined,
        })
      }
      data-idle={idle && playing ? "" : undefined}
      className={cn(
        DIVIDER_FRAME,
        "group/frame data-idle:cursor-none [&:fullscreen]:bg-foreground [&:fullscreen]:rounded-none [&:fullscreen]:border-0",
        className,
      )}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {/* eslint-disable @next/next/no-img-element -- plain posters, so nothing is fetched early */}
      <img
        src={sharp.poster}
        alt=""
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        draggable={false}
        className={layer}
      />
      <video
        ref={sharpVideo}
        src={sharp.src}
        width={width}
        height={height}
        muted
        loop
        playsInline
        preload={gate.preload}
        aria-label={label}
        onLoadedData={() => setReady((was) => ({ ...was, sharp: true }))}
        onLoadedMetadata={(event) => setLength(event.currentTarget.duration)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onSeeked={(event) => {
          setTime(event.currentTarget.currentTime);
          // A seek of the paused clock, by the scrubber or a key, takes the other along.
          if (event.currentTarget.paused) {
            follow(event.currentTarget, bokehVideo.current);
          }
        }}
        className={cn(layer, !ready.sharp && "opacity-0")}
      />
      <img
        src={bokeh.poster}
        alt=""
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        draggable={false}
        className={layer}
        style={clip}
      />
      <video
        ref={bokehVideo}
        src={bokeh.src}
        width={width}
        height={height}
        muted
        loop
        playsInline
        preload={gate.preload}
        aria-hidden
        onLoadedData={() => setReady((was) => ({ ...was, bokeh: true }))}
        className={cn(layer, !ready.bokeh && "opacity-0")}
        style={clip}
      />
      {/* eslint-enable @next/next/no-img-element */}
      <Divider
        position={position}
        handleRef={handleRef}
        onKeyDown={onHandleKeyDown}
        label={handleLabel}
      />
      <VideoControls
        subject="the comparison"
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
        // A press on the bar is the bar's, not the divider's.
        onPointerDown={(event) => event.stopPropagation()}
        className="absolute inset-x-0 bottom-0 z-10 cursor-default"
      />
    </div>
  );
}
