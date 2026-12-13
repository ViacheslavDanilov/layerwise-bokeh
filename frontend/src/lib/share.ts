import type { Metadata } from "next";

/** The line under the site's name in a link preview, and in the search result. */
export const DESCRIPTION =
  "Composing layered video for depth-aware bokeh training: a pipeline, a dataset and a demo.";

const IMAGE_ALT =
  "Four glass layers in depth: a face, sharp on the first and blurring farther back";

/**
 * The share preview of one page: Open Graph and Twitter. Next replaces a parent's `openGraph`
 * and `twitter` whole rather than field by field, so every page that names itself must give
 * the image and the rest again; this builds them from one place. `path` is resolved against
 * `metadataBase`.
 */
export function share(
  title: string,
  path: string,
  description: string = DESCRIPTION,
): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: {
      type: "website",
      siteName: "LayerWise",
      title,
      description,
      url: path,
      images: [{ url: "/og.jpg", width: 2400, height: 1260, alt: IMAGE_ALT }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: "/og.jpg", alt: IMAGE_ALT }],
    },
  };
}
