"use client";

import { type KeyboardEvent, useId, useRef } from "react";
import { cn } from "@/lib/utils";

type Props = {
  /** What the control sets, shown beside it and naming the group. */
  label: string;
  options: readonly number[];
  value: number;
  onChange: (value: number) => void;
  className?: string;
};

/**
 * A segmented control for one number out of a few: a white pill with a hairline border, and
 * the chosen option filled in Obsidian. It is a radio group: one option is in the tab order,
 * the arrows move to the next or previous option and choose it, wrapping round, and Home and
 * End go to the ends. Each option is 44 px tall, the touch target.
 */
export function StrengthControl({
  label,
  options,
  value,
  onChange,
  className,
}: Props) {
  const labelId = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = options.length - 1;
    const target = {
      ArrowRight: index === last ? 0 : index + 1,
      ArrowDown: index === last ? 0 : index + 1,
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowUp: index === 0 ? last : index - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    onChange(options[target]);
    buttons.current[target]?.focus();
  }

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-center gap-x-3 gap-y-2",
        className,
      )}
    >
      <span id={labelId} className="text-muted-foreground text-sm">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="border-border bg-card inline-flex rounded-full border p-0.5"
      >
        {options.map((option, index) => {
          const chosen = option === value;
          return (
            <button
              key={option}
              ref={(element) => {
                buttons.current[index] = element;
              }}
              type="button"
              role="radio"
              aria-checked={chosen}
              tabIndex={chosen ? 0 : -1}
              onClick={() => onChange(option)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                "focus-visible:ring-ring/50 inline-flex h-11 min-w-14 cursor-pointer items-center justify-center rounded-full px-4 text-sm font-medium tabular-nums outline-none transition-colors duration-200 focus-visible:ring-3 motion-reduce:transition-none",
                chosen
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}
