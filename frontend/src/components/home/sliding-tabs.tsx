"use client";

import { LazyMotion, m, useReducedMotion } from "framer-motion";
import { type KeyboardEvent, useId, useRef } from "react";
import { loadFeatures, slideTransition } from "@/components/slide-motion";
import { cn } from "@/lib/utils";

type Props<Value extends string | number> = {
  /** Names the group for a screen reader. The tabs carry no caption of their own. */
  label: string;
  options: readonly { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
};

/**
 * A pill of a few options with one chosen, drawn like the header's navigation: a white pill
 * with a Hairline border, muted labels, and the chosen one in white over an Obsidian
 * background that slides to whichever option is chosen next, on the same spring as the
 * navigation's. It is a radio group: the chosen option is the one tab stop, the arrows move to
 * the next or previous option and choose it, wrapping round, and Home and End go to the ends.
 * The options are equally wide, and each is 44 px tall, the touch target.
 *
 * The background is drawn by the chosen option itself, so the server's HTML already has it and
 * it shows before the motion chunk arrives and without script. Each control has a layout id of
 * its own, so two of them on a page never share a background. Reduced motion moves it at once.
 * The chosen label turns white a tenth of a second late, when the background has reached it,
 * and the one left turns Stone at once, so white text is not left on the white pill. The hover
 * color is the label's own, not the option's, so a clicked label waits in Stone rather than in
 * Obsidian, which the arriving background would hide.
 */
export function SlidingTabs<Value extends string | number>({
  label,
  options,
  value,
  onChange,
}: Props<Value>) {
  const layoutId = useId();
  const spring = slideTransition(useReducedMotion());
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    // Alt or Cmd with an arrow is the browser's Back and Forward.
    if (event.altKey || event.ctrlKey || event.metaKey) return;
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
    onChange(options[target].value);
    buttons.current[target]?.focus();
  }

  return (
    <LazyMotion features={loadFeatures} strict>
      <div
        role="radiogroup"
        aria-label={label}
        className="border-border bg-card grid w-full max-w-[22rem] auto-cols-fr grid-flow-col rounded-full border p-0.5 sm:w-auto sm:max-w-full"
      >
        {options.map((option, index) => {
          const chosen = option.value === value;
          return (
            <button
              key={option.value}
              ref={(element) => {
                buttons.current[index] = element;
              }}
              type="button"
              role="radio"
              aria-checked={chosen}
              tabIndex={chosen ? 0 : -1}
              onClick={() => onChange(option.value)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                "group/tab focus-visible:ring-ring/50 relative inline-flex h-11 min-w-14 cursor-pointer items-center justify-center rounded-full px-2 text-xs font-medium tabular-nums focus-visible:outline-hidden transition-colors focus-visible:ring-3 sm:px-5 sm:text-sm motion-reduce:transition-none",
                chosen
                  ? "text-primary-foreground delay-100 duration-150 forced-colors:text-[HighlightText]"
                  : "text-muted-foreground duration-100",
              )}
            >
              {chosen ? (
                <m.span
                  aria-hidden
                  layoutId={layoutId}
                  transition={spring}
                  className="bg-primary absolute inset-0 rounded-full forced-colors:bg-[Highlight]"
                />
              ) : null}
              <span
                className={cn(
                  "relative",
                  !chosen && "group-hover/tab:text-foreground",
                  // Forced colors draw a backplate behind text, which would hide it on the pill.
                  chosen &&
                    "forced-colors:text-[HighlightText] forced-colors:forced-color-adjust-none",
                )}
              >
                {option.label}
              </span>
            </button>
          );
        })}
      </div>
    </LazyMotion>
  );
}
