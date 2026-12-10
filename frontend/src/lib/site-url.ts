/**
 * The address the site is served at, for absolute links in the sitemap, the share preview
 * and the structured data. The server sets it at build time as `NEXT_PUBLIC_SITE_URL`
 * (see docs/how-to/deploy-the-demo.md); locally it is the dev server. An empty value counts
 * as unset: the image build passes an empty one when no address is given.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
).replace(/\/+$/, "");
