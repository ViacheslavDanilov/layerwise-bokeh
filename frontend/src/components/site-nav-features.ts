import { domMax } from "framer-motion";

/**
 * The motion features the nav's sliding indicator needs (layout animation is in `domMax`),
 * in a file of their own so `SiteNav` can load them after the page, not in its first load.
 */
export default domMax;
