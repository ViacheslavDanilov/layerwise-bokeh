"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { cn } from "@/lib/utils";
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
  /** The clip's length in seconds, for the scrubber until the file has been asked for. */
  duration: number;
  /** Given for a clip with a sound, which turns on the mute button. */
  hasAudio?: boolean;
  /** What the clip shows, for a screen reader. */
  label: string;
  /** What the buttons call it: "the film". */
  subject: string;
  className?: string;
};

/**
 * A video with its own controls over the picture, for a clip the visitor chooses to watch.
 *
 * Nothing is fetched until Play: `preload="none"`, with the poster in its place, so a 22 MB
 * film costs the page nothing until it is asked for. The poster carries a large Play button.
 * After the first press a bar takes over, and steps out of the picture while the clip plays
 * (see `VideoControls`). Space or K, the arrows, M and F work from inside the player.
 */
export function VideoPlayer({
  src,
  poster,
  width,
  height,
  duration: fallbackDuration,
  hasAudio,
  label,
  subject,
  className,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [length, setLength] = useState(fallbackDuration);
  const [muted, setMuted] = useState(false);
  /** Set by the big button, so the bar that replaces it takes the keyboard's place. */
  const handOver = useRef(false);
  const fullscreen = useFullscreen(container, video);
  const idle = useIdle(container, playing);
  const [time, setTime] = useMediaClock(video, playing);

  useEffect(() => {
    if (!started || !handOver.current) return;
    handOver.current = false;
    container.current
      ?.querySelector<HTMLElement>("[data-controls] button")
      ?.focus();
  }, [started]);

  function toggle() {
    const element = video.current;
    if (!element) return;
    if (element.paused || element.ended) element.play().catch(() => {});
    else element.pause();
  }

  function seek(to: number) {
    const element = video.current;
    if (!element) return;
    const end = Number.isFinite(element.duration) ? element.duration : length;
    element.currentTime = Math.min(Math.max(to, 0), end);
    setTime(element.currentTime);
  }

  return (
    <div
      ref={container}
      tabIndex={-1}
      data-idle={idle && playing ? "" : undefined}
      onKeyDownCapture={(event) =>
        onTransportKey(event, {
          toggle,
          skip: (seconds) => seek((video.current?.currentTime ?? 0) + seconds),
          duration: length,
          toggleMute: hasAudio ? () => setMuted((value) => !value) : undefined,
          toggleFullscreen: fullscreen.supported
            ? fullscreen.toggle
            : undefined,
        })
      }
      className={cn(
        "border-border relative bg-white aspect-(--ar) w-full overflow-hidden rounded-md border outline-none data-idle:cursor-none [&:fullscreen]:bg-foreground [&:fullscreen]:rounded-none [&:fullscreen]:border-0",
        className,
      )}
      style={{ "--ar": `${width} / ${height}` } as CSSProperties}
    >
      <video
        ref={video}
        src={src}
        poster={poster}
        width={width}
        height={height}
        preload="none"
        playsInline
        muted={muted}
        aria-label={label}
        onClick={toggle}
        onPlay={() => {
          setStarted(true);
          setPlaying(true);
          setBuffering(true);
        }}
        onPause={() => {
          setPlaying(false);
          setBuffering(false);
        }}
        onPlaying={() => setBuffering(false)}
        onWaiting={() => setBuffering(true)}
        onEnded={() => setPlaying(false)}
        onError={() => setBuffering(false)}
        onSeeked={(event) => setTime(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => setLength(event.currentTarget.duration)}
        className="absolute inset-0 size-full object-contain"
      />
      {started ? (
        <VideoControls
          subject={subject}
          playing={playing}
          buffering={buffering}
          time={time}
          duration={length}
          onToggle={toggle}
          onSeek={seek}
          muted={hasAudio ? muted : undefined}
          onToggleMute={
            hasAudio ? () => setMuted((value) => !value) : undefined
          }
          fullscreen={fullscreen.active}
          onToggleFullscreen={
            fullscreen.supported ? fullscreen.toggle : undefined
          }
          hidden={idle && playing}
          className="absolute inset-x-3 bottom-3"
        />
      ) : (
        <button
          type="button"
          aria-label={`Play ${subject}`}
          onClick={() => {
            handOver.current = true;
            toggle();
          }}
          className="bg-primary text-primary-foreground hover:bg-primary/85 focus-visible:ring-ring absolute top-1/2 left-1/2 inline-flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full transition-[background-color,scale] duration-150 select-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-none active:scale-[0.97] motion-reduce:transition-none sm:size-20"
        >
          <Play className="size-6 translate-x-0.5 fill-current sm:size-7" />
        </button>
      )}
    </div>
  );
}
