/** Fetched after the page, so the library stays out of the first load of both routes. */
export const loadFeatures = () =>
  import("@/components/site-nav-features").then((module) => module.default);

/**
 * How a sliding background moves to the item that is chosen, in the header's navigation and in
 * the Compare section's tabs: a spring, or no movement at all under reduced motion.
 */
export function slideTransition(reduced: boolean | null) {
  return reduced
    ? ({ duration: 0 } as const)
    : ({ type: "spring", stiffness: 300, damping: 26 } as const);
}
