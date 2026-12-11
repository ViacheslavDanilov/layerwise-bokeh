"use client";

import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CompareVideo } from "./compare-video";

type Clip = { src: string; poster: string };

type Props = {
  clips: readonly {
    id: string;
    /** What the picker calls it. */
    label: string;
    sharp: Clip;
    bokeh: Clip;
    width: number;
    height: number;
    duration: number;
    /** What the pair shows, for a screen reader. */
    description: string;
  }[];
  /** Names the divider's handle. */
  handleLabel: string;
  className?: string;
};

/**
 * One large compare video and a row of buttons under it that choose which sequence it shows.
 * A press remounts the video (it is keyed by the clip), so the browser fetches only the clip
 * that is chosen and the divider starts again at the middle.
 */
export function CompareClips({ clips, handleLabel, className }: Props) {
  const [chosen, setChosen] = useState(clips[0].id);
  const clip = clips.find((entry) => entry.id === chosen) ?? clips[0];
  return (
    <div>
      <CompareVideo
        key={clip.id}
        sharp={clip.sharp}
        bokeh={clip.bokeh}
        width={clip.width}
        height={clip.height}
        duration={clip.duration}
        label={clip.description}
        handleLabel={handleLabel}
        className={className}
      />
      <div
        role="group"
        aria-label="Sequence"
        className="mt-5 flex flex-wrap justify-center gap-2"
      >
        {clips.map((entry) => {
          const pressed = entry.id === clip.id;
          return (
            <button
              key={entry.id}
              type="button"
              aria-pressed={pressed}
              onClick={() => setChosen(entry.id)}
              className={cn(
                buttonVariants({ variant: pressed ? "default" : "outline" }),
                "h-10 min-w-24 cursor-pointer px-5",
              )}
            >
              {entry.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
