"use client";

import { type RefObject, useEffect, useState } from "react";
import { useReducedMotion } from "./use-reduced-motion";

/**
 * When a muted clip on the page may load and play, for the hero loop and the video compare.
 *
 * It fetches nothing until the page has loaded and the clip is near the viewport (`preload`
 * is `none`, then `auto` within half a screen's distance), plays only while a tenth of it
 * shows, and never starts by itself when the visitor asks for reduced motion: the poster
 * stays, with a Play button. A visitor's own press wins over both rules, in either
 * direction, until the page is left: call `choose` with what they pressed.
 */
export function usePlaybackGate(target: RefObject<HTMLElement | null>) {
  const [near, setNear] = useState(false);
  /** True once the page has loaded, so the clip never competes with the first screen. */
  const [loaded, setLoaded] = useState(false);
  const [visible, setVisible] = useState(false);
  const reduced = useReducedMotion();
  /** What the visitor pressed last, or null while they have not pressed anything. */
  const [choice, choose] = useState<"play" | "pause" | null>(null);

  useEffect(() => {
    const element = target.current;
    if (!element) return;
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
      window.removeEventListener("load", onLoad);
      nearObserver.disconnect();
      visibleObserver.disconnect();
    };
  }, [target]);

  return {
    preload: near && loaded ? ("auto" as const) : ("none" as const),
    shouldPlay:
      loaded && visible && (choice === "play" || (choice === null && !reduced)),
    choose,
  };
}
