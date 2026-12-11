"use client";

import { useState } from "react";
import { CompareVideo } from "./compare-video";
import { SlidingTabs } from "./sliding-tabs";

type Clip = { src: string; poster: string };

type Props = {
  clips: readonly {
    id: string;
    /** What the picker calls it. */
    label: string;
    sharp: Clip;
    /** The clip with bokeh at each strength in `strengths`. */
    bokehByStrength: Readonly<Record<number, Clip>>;
    width: number;
    height: number;
    duration: number;
    /** What the pair shows, for a screen reader. */
    description: string;
  }[];
  /** The bokeh strengths the control offers, and the one the page opens with. */
  strengths: readonly number[];
  defaultStrength: number;
  /** Names the divider's handle. */
  handleLabel: string;
  className?: string;
};

/**
 * One large compare video, and under it two rows of sliding tabs, centered: the first chooses
 * which sequence it shows, the second the bokeh's strength. Neither has a visible caption, the
 * options say what they are, and each group is named for a screen reader. A choice of sequence
 * remounts the video (it is keyed by the clip), so the browser fetches only the clip that is
 * chosen and the divider starts again at the middle. A strength keeps the video and swaps its
 * bokeh clip for the one at that strength, at the same time, paused or playing as it was.
 */
export function CompareClips({
  clips,
  strengths,
  defaultStrength,
  handleLabel,
  className,
}: Props) {
  const [chosen, setChosen] = useState(clips[0].id);
  const [strength, setStrength] = useState(defaultStrength);
  const clip = clips.find((entry) => entry.id === chosen) ?? clips[0];
  return (
    <div>
      <CompareVideo
        key={clip.id}
        sharp={clip.sharp}
        bokeh={{ ...clip.bokehByStrength[strength], strength }}
        width={clip.width}
        height={clip.height}
        duration={clip.duration}
        label={clip.description}
        handleLabel={handleLabel}
        className={className}
      />
      <div className="mt-5 flex flex-col items-center gap-3">
        <SlidingTabs
          label="Sequence"
          options={clips.map(({ id, label }) => ({ value: id, label }))}
          value={clip.id}
          onChange={setChosen}
        />
        <SlidingTabs
          label="Bokeh strength"
          options={strengths.map((value) => ({
            value,
            label: String(value),
          }))}
          value={strength}
          onChange={setStrength}
        />
      </div>
    </div>
  );
}
