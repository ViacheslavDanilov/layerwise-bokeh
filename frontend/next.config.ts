import type { NextConfig } from "next";

/**
 * The films and clips under `/media` keep their names when they are replaced, so they are not
 * cached for a year: a day is fresh, and a week more may be served at once while the browser
 * fetches the current file in the background.
 */
export const MEDIA_CACHE =
  "public, max-age=86400, stale-while-revalidate=604800";

const nextConfig: NextConfig = {
  output: "standalone",
  async headers() {
    return [
      {
        source: "/media/:path*",
        headers: [{ key: "Cache-Control", value: MEDIA_CACHE }],
      },
    ];
  },
};

export default nextConfig;
