import Link from "next/link";

const LINK =
  "focus-visible:outline-ring inline-flex min-h-11 items-center rounded-full border border-transparent px-5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * A missing page, in the site's own type and colors, with the two ways back. React hoists
 * the title into the head; Next adds `noindex` to a 404 on its own.
 */
export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-24 text-center">
      <title>Page not found | LayerWise</title>
      <h1 className="font-display text-[2rem] leading-tight tracking-[-0.01em] sm:text-[2.5rem]">
        This page does not exist
      </h1>
      <p className="text-muted-foreground max-w-md text-[1.0625rem] leading-[1.7] text-pretty">
        The link may be old or mistyped. The project page and the demo are one
        click away.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/" className={`${LINK} bg-primary text-primary-foreground`}>
          Project page
        </Link>
        <Link href="/demo" className={`${LINK} border-border bg-card`}>
          Demo
        </Link>
      </div>
    </main>
  );
}
