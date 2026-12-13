import { ActionLink } from "@/components/ui/action-button";
import { ICONS } from "@/components/site-icons";

/**
 * A missing page, in the site's type and colors, with the two ways back as the site's own
 * action buttons. Next adds `noindex` to a 404 on its own; a plain `not-found` cannot set
 * its own title.
 */
export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-24 text-center">
      <h1 className="text-[2rem] leading-tight tracking-[-0.01em] sm:text-[2.5rem]">
        This page does not exist
      </h1>
      <p className="text-muted-foreground max-w-md text-[1.0625rem] leading-[1.7] text-pretty">
        The link may be old or mistyped. The project page and the demo are one
        click away.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <ActionLink href="/" icon={ICONS.project}>
          Project page
        </ActionLink>
        <ActionLink href="/demo" icon={ICONS.demo}>
          Demo
        </ActionLink>
      </div>
    </main>
  );
}
