"use client";

import {
  type KeyboardEvent,
  type PointerEventHandler,
  type RefObject,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import {
  LoaderCircle,
  Maximize,
  Minimize,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

/** `1:38` for a film, `1.4s` for a clip of a few seconds, where whole seconds say too little. */
export function formatTime(seconds: number, fine = false) {
  const value = Math.max(0, seconds);
  if (fine) return `${value.toFixed(1)}s`;
  const whole = Math.floor(value);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** The look of every small control over a picture: Paper White at 90 percent, Obsidian ink. */
export const CHIP =
  "bg-background/90 text-foreground hover:bg-background focus-visible:ring-ring inline-flex shrink-0 items-center justify-center rounded-md text-xs font-medium transition-[background-color,scale] duration-150 active:scale-[0.97] focus-visible:ring-2 focus-visible:outline-none motion-reduce:transition-none";

/** A bare icon button for the controls bar, whose own background is the chip. */
function BarButton({
  label,
  onClick,
  pressed,
  className,
  children,
}: {
  label: string;
  onClick: () => void;
  pressed?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      onClick={onClick}
      className={cn(
        "text-foreground hover:bg-foreground/10 focus-visible:ring-ring relative inline-flex size-9 shrink-0 items-center justify-center rounded-sm transition-[background-color,scale] duration-150 select-none active:scale-[0.97] focus-visible:ring-2 focus-visible:outline-none motion-reduce:transition-none",
        // 44 px to touch, 36 px to look at.
        "after:absolute after:-inset-1 after:content-['']",
        className,
      )}
    >
      {children}
    </button>
  );
}

type ControlsProps = {
  /** What the clip is, for its buttons: "the film", "the comparison". */
  subject: string;
  playing: boolean;
  /** Pressed Play and waiting for the first frames. */
  buffering?: boolean;
  time: number;
  duration: number;
  onToggle: () => void;
  onSeek: (time: number) => void;
  /** Given only for a clip that has a sound. */
  muted?: boolean;
  onToggleMute?: () => void;
  /** Given only where the browser can do it. */
  fullscreen?: boolean;
  onToggleFullscreen?: () => void;
  /** True while the bar should step out of the picture. */
  hidden?: boolean;
  onPointerDown?: PointerEventHandler<HTMLDivElement>;
  className?: string;
};

/**
 * The bar over a video: play and pause, the time, a scrubber, and where the clip has a sound
 * or the browser has a fullscreen, mute and fullscreen. It is one chip of Paper White at 90
 * percent, like every control over a picture on the page, and takes no part of the picture
 * from the visitor while the clip plays: `hidden` fades it out, and it returns with any
 * movement or a key. A bar with focus inside never hides.
 */
export function VideoControls({
  subject,
  playing,
  buffering,
  time,
  duration,
  onToggle,
  onSeek,
  muted,
  onToggleMute,
  fullscreen,
  onToggleFullscreen,
  hidden,
  onPointerDown,
  className,
}: ControlsProps) {
  const fine = duration < 60;
  const total = Math.max(duration, 0.01);
  const shown = Math.min(Math.max(time, 0), total);
  const playLabel = `${playing ? "Pause" : "Play"} ${subject}`;
  return (
    <div
      role="group"
      aria-label={`Controls for ${subject}`}
      data-controls
      data-hidden={hidden ? "" : undefined}
      onPointerDown={onPointerDown}
      className={cn(
        "bg-background/90 text-foreground flex items-center gap-1 rounded-md p-1 ring-1 ring-black/10 transition-opacity duration-200 motion-reduce:transition-none",
        "data-hidden:pointer-events-none data-hidden:opacity-0 data-hidden:focus-within:pointer-events-auto data-hidden:focus-within:opacity-100",
        className,
      )}
    >
      <BarButton label={playLabel} onClick={onToggle}>
        {buffering ? (
          <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
        ) : playing ? (
          <Pause className="size-4 fill-current" />
        ) : (
          <Play className="size-4 fill-current" />
        )}
      </BarButton>
      <span
        aria-hidden
        className="w-10 shrink-0 text-right font-mono text-xs tabular-nums"
      >
        {formatTime(shown, fine)}
      </span>
      <Slider
        aria-label={`Seek ${subject}`}
        aria-valuetext={
          fine
            ? `${shown.toFixed(1)} of ${total.toFixed(1)} seconds`
            : `${formatTime(shown)} of ${formatTime(total)}`
        }
        min={0}
        max={total}
        step={0.01}
        value={[shown]}
        onValueChange={([value]) => onSeek(value)}
        className="mx-2 min-w-0 flex-1"
      />
      <span
        aria-hidden
        className="text-muted-foreground w-10 shrink-0 font-mono text-xs tabular-nums"
      >
        {formatTime(total, fine)}
      </span>
      {onToggleMute ? (
        <BarButton
          label={muted ? `Unmute ${subject}` : `Mute ${subject}`}
          onClick={onToggleMute}
        >
          {muted ? (
            <VolumeX className="size-4" />
          ) : (
            <Volume2 className="size-4" />
          )}
        </BarButton>
      ) : null}
      {onToggleFullscreen ? (
        <BarButton
          label={fullscreen ? "Exit fullscreen" : `Fullscreen ${subject}`}
          onClick={onToggleFullscreen}
        >
          {fullscreen ? (
            <Minimize className="size-4" />
          ) : (
            <Maximize className="size-4" />
          )}
        </BarButton>
      ) : null}
    </div>
  );
}

/** What the keys act on. */
export type Transport = {
  toggle: () => void;
  /** Seeks by this many seconds, either way. */
  skip: (seconds: number) => void;
  duration: number;
  toggleMute?: () => void;
  toggleFullscreen?: () => void;
};

/**
 * Space and K play and pause, the arrows seek, M mutes and F goes fullscreen, from anywhere
 * inside the player. Put it on the player's capture phase, so the arrows seek by the clip's
 * own step instead of the scrubber's. Space on a button is left to the button, and the arrows
 * on a divider (`data-divider`) to the divider.
 */
export function onTransportKey(
  event: KeyboardEvent<HTMLElement>,
  transport: Transport,
) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const target = event.target as HTMLElement;
  switch (event.key) {
    case " ":
      if (target.closest("button")) return;
      transport.toggle();
      break;
    case "k":
    case "K":
      transport.toggle();
      break;
    case "ArrowLeft":
    case "ArrowRight": {
      if (target.closest("[data-divider]")) return;
      // About a twentieth of the clip, from a frame of a short one to five seconds of a film.
      const step = Math.min(5, Math.max(1 / 24, transport.duration / 20));
      const sign = event.key === "ArrowRight" ? 1 : -1;
      transport.skip(sign * step * (event.shiftKey ? 3 : 1));
      break;
    }
    case "m":
    case "M":
      if (!transport.toggleMute) return;
      transport.toggleMute();
      break;
    case "f":
    case "F":
      if (!transport.toggleFullscreen) return;
      transport.toggleFullscreen();
      break;
    default:
      return;
  }
  event.preventDefault();
  event.stopPropagation();
}

/** True once the pointer or a key has rested for a while, only while `active`. */
export function useIdle(
  container: RefObject<HTMLElement | null>,
  active: boolean,
  ms = 2500,
) {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    const element = container.current;
    if (!element || !active) return;
    let timer = 0;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        // A pointer resting on the bar is a visitor about to press it.
        if (element.querySelector("[data-controls]:hover")) wake();
        else setIdle(true);
      }, ms);
    };
    wake();
    const events = [
      "pointermove",
      "pointerdown",
      "keydown",
      "focusin",
    ] as const;
    for (const name of events) element.addEventListener(name, wake);
    return () => {
      window.clearTimeout(timer);
      for (const name of events) element.removeEventListener(name, wake);
    };
  }, [container, active, ms]);
  return active && idle;
}

/**
 * The time of a video, every frame while it plays. The browser reports it only a few times a
 * second, which a scrubber shows as steps. A seek sets it through `setTime` at once.
 */
export function useMediaClock(
  video: RefObject<HTMLVideoElement | null>,
  playing: boolean,
) {
  const [time, setTime] = useState(0);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      setTime(video.current?.currentTime ?? 0);
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [video, playing]);
  return [time, setTime] as const;
}

type WebkitVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

const noSubscription = () => () => {};
const canFullscreenElement = () => document.fullscreenEnabled;
const canFullscreenVideo = () =>
  document.fullscreenEnabled ||
  "webkitEnterFullscreen" in HTMLVideoElement.prototype;

/**
 * Fullscreen for a player: its container where the browser can, which keeps our bar over the
 * picture, and a phone's own video fullscreen where it cannot, if a `video` is given. An
 * iPhone has only the latter. `supported` is false on the server and until the page has
 * hydrated, and where neither way is open.
 */
export function useFullscreen(
  container: RefObject<HTMLElement | null>,
  video?: RefObject<HTMLVideoElement | null>,
) {
  const supported = useSyncExternalStore(
    noSubscription,
    video ? canFullscreenVideo : canFullscreenElement,
    () => false,
  );
  const [active, setActive] = useState(false);
  useEffect(() => {
    const onChange = () =>
      setActive(document.fullscreenElement === container.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, [container]);
  function toggle() {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (document.fullscreenEnabled) {
      void container.current?.requestFullscreen();
    } else {
      (
        video?.current as WebkitVideo | null | undefined
      )?.webkitEnterFullscreen?.();
    }
  }
  return { supported, active, toggle };
}
