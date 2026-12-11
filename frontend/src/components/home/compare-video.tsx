"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { DIVIDER_FRAME, Divider, useDivider } from "./compare-slider";
import { usePlaybackGate } from "./use-playback-gate";
import { useZoom } from "./use-zoom";
import {
  onTransportKey,
  useFullscreen,
  useIdle,
  useMediaClock,
  VideoControls,
} from "./video-controls";
import { ZoomControls } from "./zoom-controls";

type Clip = { src: string; poster: string };

type Props = {
  /** The all-in-focus clip, under the other, visible left of the divider. */
  sharp: Clip;
  /**
   * The same clip with bokeh, visible right of the divider, and the strength it was rendered
   * at. A change of `bokeh` swaps the clip in place (see `CompareVideo`).
   */
  bokeh: Clip & { strength: number };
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
 *
 * A new `bokeh` clip, another strength of the same sequence, replaces the one on screen without
 * a jump. Both videos stop together on one frame (see `pauseBoth`), the new clip is fetched in a
 * second, hidden video while the old one stays on screen, and when it has the clock's frame it
 * takes the old one's place. Then the pair is put on one time and starts again if it was
 * playing, so a pause stays a pause and the time stays the time.
 *
 * The frame zooms (see `useZoom`). Each layer is a wrapper holding its poster and its videos,
 * and the zoom's transform is on the wrapper, so every video, the incoming one included, is
 * moved with its layer and the swap above does not know of it. The divider's clip is on a
 * wrapper outside the transform, so it stays at the divider's place on screen at any zoom.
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
  const {
    position,
    frameRef,
    frameHandlers,
    cancel,
    handleRef,
    onHandleKeyDown,
  } = useDivider();
  const sharpVideo = useRef<HTMLVideoElement>(null);
  const bokehVideo = useRef<HTMLVideoElement>(null);
  const incomingVideo = useRef<HTMLVideoElement>(null);
  // The bokeh clip on screen, and the one asked for when it is another: that one is being
  // fetched, and takes the place of the first once it is on the clock's frame.
  const [onScreen, setOnScreen] = useState(bokeh);
  const incoming = bokeh.src === onScreen.src ? null : bokeh;
  const incomingSrc = incoming?.src;
  // While a swap holds the pair still: whether it was playing, so it starts again after.
  const resume = useRef<boolean | null>(null);
  const gate = usePlaybackGate(frameRef);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState({ sharp: false, bokeh: false });
  const [length, setLength] = useState(duration);
  const [time, setTime] = useMediaClock(sharpVideo, playing);
  const fullscreen = useFullscreen(frameRef);
  const idle = useIdle(frameRef, playing);
  const zoom = useZoom(frameRef, {
    resetOn: fullscreen.active,
    cancelDivider: cancel,
  });

  useEffect(() => {
    // During a swap the gate's answer is the one the pair takes up once it is over.
    if (resume.current !== null) resume.current = gate.shouldPlay;
    if (gate.shouldPlay) playBoth(sharpVideo.current, bokehVideo.current);
    else pauseBoth(sharpVideo.current, bokehVideo.current);
  }, [gate.shouldPlay, sharpVideo, bokehVideo]);

  useEffect(() => {
    const clock = sharpVideo.current;
    if (incomingSrc) {
      // The pair stops on one frame while the new clip is fetched. A second choice meanwhile
      // keeps the first one's answer to whether it was playing.
      resume.current ??= clock ? !clock.paused : false;
      pauseBoth(clock, bokehVideo.current);
    } else if (resume.current !== null) {
      // The new clip is on screen, or the one on screen was chosen again: both go to one time,
      // and play on if they were playing.
      const again = resume.current;
      resume.current = null;
      if (again) playBoth(clock, bokehVideo.current);
      else pauseBoth(clock, bokehVideo.current);
    }
  }, [incomingSrc, sharpVideo, bokehVideo]);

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
  }, [sharpVideo, bokehVideo, onScreen.src]);

  /** Puts the incoming clip on the clock's time, once it knows its length. */
  function placeIncoming() {
    const clock = sharpVideo.current;
    const next = incomingVideo.current;
    if (clock && next) next.currentTime = clock.currentTime;
  }

  /**
   * The incoming clip replaces the one on screen once it has a frame. Paused, it waits until it
   * is on the clock's own frame, so a paused swap never shows a jump. Playing, it takes over at
   * once, put on the clock's time: a playing clock moves on during every seek, so the clip
   * would never catch it, and the drift check keeps it in step from then on, as it does any
   * follower. It is checked after every event that could make it ready, and after a play.
   */
  function takeOver() {
    const clock = sharpVideo.current;
    const next = incomingVideo.current;
    if (!clock || !next || !incoming) return;
    if (next.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    if (clock.paused) {
      if (next.seeking) return;
      // The scrubber moved the clock while the clip was fetched.
      if (Math.abs(next.currentTime - clock.currentTime) > SAME) {
        next.currentTime = clock.currentTime;
        return;
      }
    } else {
      follow(clock, next);
    }
    setReady((was) => ({ ...was, bokeh: true }));
    setOnScreen(incoming);
  }

  function toggle() {
    const play = sharpVideo.current?.paused !== false;
    // A press during a swap is also what the pair does once the new clip is on screen.
    if (resume.current !== null) resume.current = play;
    if (play) {
      gate.choose("play");
      playBoth(sharpVideo.current, bokehVideo.current);
      takeOver();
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

  const clipPath = { clipPath: `inset(0 0 0 ${position}%)` };
  const layer =
    "absolute inset-0 size-full object-cover group-[:fullscreen]/frame:object-contain";
  return (
    <div
      ref={frameRef}
      {...zoom.route(frameHandlers)}
      onKeyDownCapture={(event) => {
        if (zoom.onKeyDown(event)) return;
        onTransportKey(event, {
          toggle,
          skip: (seconds) =>
            seek((sharpVideo.current?.currentTime ?? 0) + seconds),
          duration: length,
          toggleFullscreen: fullscreen.supported
            ? fullscreen.toggle
            : undefined,
        });
      }}
      data-idle={idle && playing ? "" : undefined}
      className={cn(
        DIVIDER_FRAME,
        "group/frame data-idle:cursor-none [&:fullscreen]:bg-foreground [&:fullscreen]:rounded-none [&:fullscreen]:border-0",
        // Zoomed in, a drag moves the picture, and a finger that drags is not the page's.
        zoom.zoomed && "cursor-grab touch-none active:cursor-grabbing",
        className,
      )}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {/* eslint-disable @next/next/no-img-element -- plain posters, so nothing is fetched early */}
      <div
        data-zoom-layer="sharp"
        className="absolute inset-0 origin-top-left"
        style={zoom.layerStyle}
      >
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
      </div>
      <div className="absolute inset-0" style={clipPath}>
        <div
          data-zoom-layer="bokeh"
          className="absolute inset-0 origin-top-left"
          style={zoom.layerStyle}
        >
          <img
            src={onScreen.poster}
            alt=""
            width={width}
            height={height}
            loading="lazy"
            decoding="async"
            draggable={false}
            className={layer}
          />
          {[onScreen, incoming].map((clip, index) =>
            clip ? (
              <video
                key={clip.src}
                ref={index === 0 ? bokehVideo : incomingVideo}
                src={clip.src}
                width={width}
                height={height}
                muted
                loop
                playsInline
                // The visitor asked for the incoming clip, so it loads whatever the gate says.
                preload={index === 0 ? gate.preload : "auto"}
                aria-hidden
                onLoadedMetadata={index === 0 ? undefined : placeIncoming}
                onLoadedData={
                  index === 0
                    ? () => setReady((was) => ({ ...was, bokeh: true }))
                    : takeOver
                }
                onSeeked={index === 0 ? undefined : takeOver}
                onCanPlay={index === 0 ? undefined : takeOver}
                className={cn(
                  layer,
                  (index > 0 || !ready.bokeh) && "opacity-0",
                )}
              />
            ) : null,
          )}
        </div>
      </div>
      {/* eslint-enable @next/next/no-img-element */}
      {/* Zoomed in, a drag on the frame moves the picture, so the divider is taken by its
          handle or by this strip along its line. */}
      {zoom.zoomed ? (
        <div
          aria-hidden
          data-divider-zone
          className="absolute inset-y-0 w-7 -translate-x-1/2 cursor-ew-resize"
          style={{ left: `${position}%` }}
        />
      ) : null}
      <Divider
        position={position}
        handleRef={handleRef}
        onKeyDown={onHandleKeyDown}
        label={handleLabel}
        strength={onScreen.strength}
      />
      <ZoomControls
        label={zoom.label}
        zoomed={zoom.zoomed}
        canZoomIn={zoom.canZoomIn}
        onZoomIn={zoom.zoomIn}
        onZoomOut={zoom.zoomOut}
        onReset={zoom.reset}
        // Above the controls bar, whose buttons are 36 px and which it must not cover.
        className="absolute right-2 bottom-14 z-10 cursor-default"
      />
      <span aria-live="polite" className="sr-only">
        {zoom.announcement}
      </span>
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
