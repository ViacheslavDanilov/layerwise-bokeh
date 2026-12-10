"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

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
 * A muted looping clip that plays only while it is on screen.
 *
 * It fetches nothing until the page has loaded and the clip is near the viewport
 * (`preload="none"`, then `auto` within half a screen's distance) and never starts by itself when the visitor asks for reduced motion:
 * the poster stays, with a Play button. A visitor's own press on that button wins over both
 * rules, in either direction, until the page is left.
 */
export function LoopVideo({
  src,
  poster,
  width,
  height,
  label,
  className,
}: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  /** True once the page has loaded, so the clip never competes with the first screen. */
  const [loaded, setLoaded] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(false);
  /** What the visitor pressed last, or null while they have not pressed anything. */
  const [choice, setChoice] = useState<"play" | "pause" | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setReduced(motion.matches);
    syncMotion();
    motion.addEventListener("change", syncMotion);
    const nearObserver = new IntersectionObserver(
      ([entry]) => setNear(entry.isIntersecting),
      { rootMargin: "50% 0px" },
    );
    const visibleObserver = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.1 },
    );
    const onLoad = () => setLoaded(true);
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad);
    nearObserver.observe(element);
    visibleObserver.observe(element);
    return () => {
      motion.removeEventListener("change", syncMotion);
      window.removeEventListener("load", onLoad);
      nearObserver.disconnect();
      visibleObserver.disconnect();
    };
  }, []);

  const shouldPlay =
    loaded && visible && (choice === "play" || (choice === null && !reduced));

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (shouldPlay) {
      // A refused play (no gesture, no file yet) leaves the poster and the Play button.
      element.play().catch(() => {});
    } else {
      element.pause();
    }
  }, [shouldPlay]);

  /** Acts on the press itself too: when autoplay was refused, `shouldPlay` is already true
   * and the effect above would not run again. */
  function toggle() {
    const element = video.current;
    if (playing) {
      setChoice("pause");
      element?.pause();
    } else {
      setChoice("play");
      element?.play().catch(() => {});
    }
  }

  return (
    <div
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
        preload={near && loaded ? "auto" : "none"}
        aria-label={label}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className="absolute inset-0 size-full object-cover"
      />
      <button
        type="button"
        onClick={toggle}
        className="bg-background/90 text-foreground hover:bg-background focus-visible:ring-ring absolute right-3 bottom-3 inline-flex h-8 items-center rounded-sm px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none after:absolute after:-inset-1.5 after:content-['']"
      >
        {playing ? "Pause" : "Play"}
        <span className="sr-only"> the video</span>
      </button>
    </div>
  );
}
