import { domMax } from "framer-motion";

/**
 * The motion features a sliding background needs (layout animation is in `domMax`), in a file
 * of their own so the nav and the Compare tabs can load them after the page, not in its first
 * load. `loadFeatures` in `slide-motion.ts` is what fetches them.
 */
export default domMax;
