"use client";

import { useId, useRef, useState } from "react";
import { Download, LoaderCircle, X } from "lucide-react";
import type { Sequence } from "@/lib/api";
import { ApiError, saveDownload } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * The downloads under way and the last one that failed, for every control that starts one.
 * A download is told apart by its URL, so a pane that moves to another stream does not
 * inherit the busy state of the stream it left.
 */
export function useDownloads() {
  // Each running download's URL, with what it is, in the words the page uses for it.
  const [busy, setBusy] = useState<ReadonlyMap<string, string>>(new Map());
  const [error, setError] = useState<string | null>(null);
  // What the press itself reads: a second press before the render that marks the control
  // busy must find the first one, too.
  const running = useRef(new Set<string>());

  const forget = (url: string) => {
    running.current.delete(url);
    setBusy((was) => {
      const next = new Map(was);
      next.delete(url);
      return next;
    });
  };

  const start = (url: string, what: string) => {
    if (running.current.has(url)) return;
    running.current.add(url);
    setBusy((was) => new Map(was).set(url, what));
    setError(null);
    saveDownload(url)
      .catch((cause) =>
        setError(
          `Could not download the ${what}. ${cause instanceof ApiError ? cause.message : String(cause)}`,
        ),
      )
      .finally(() => forget(url));
  };

  return { busy, error, start, dismiss: () => setError(null) };
}

export type DownloadState = ReturnType<typeof useDownloads>;

/**
 * The download button in a pane's header, the same in every pane. It saves the video the
 * pane plays, in the colormap, over the frames and in the direction the pane shows.
 */
export function PaneDownload({
  what,
  url,
  downloads,
}: {
  /** The video, as the page names it: "Disparity video". */
  what: string;
  /** The attachment URL of the video the pane plays. */
  url: string;
  downloads: DownloadState;
}) {
  const busy = downloads.busy.has(url);
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={`Download ${what}`}
      title={
        busy ? `Preparing the ${what}` : "Download the video this pane shows"
      }
      // Not `disabled`, which would drop the focus a keyboard user is on.
      aria-busy={busy}
      aria-disabled={busy}
      className="text-muted-foreground aria-busy:cursor-progress"
      onClick={() => downloads.start(url, what)}
    >
      {busy ? (
        <LoaderCircle className="motion-safe:animate-spin" />
      ) : (
        <Download />
      )}
    </Button>
  );
}

/**
 * The transport's Download menu: the grid video, and every video in a zip. Both are made
 * on the server the first time they are asked for, which takes a while, so the button
 * says so until the file arrives.
 */
export function DownloadMenu({
  sequence,
  downloads,
}: {
  sequence: Sequence;
  downloads: DownloadState;
}) {
  const hints = useId();
  const [open, setOpen] = useState(false);
  const { grid, archive } = sequence.downloads;
  const working = downloads.busy.get(grid) ?? downloads.busy.get(archive);
  const busy = working !== undefined;
  const items = [
    {
      key: "grid",
      url: grid,
      what: "grid video",
      name: "Grid video",
      hint: "Every stream in one video, captioned",
    },
    {
      key: "archive",
      url: archive,
      what: "zip of all videos",
      name: "All videos (.zip)",
      hint: "One video per stream, and the grid",
    },
  ];
  return (
    // Not modal: a modal menu locks the page's scroll, which can change the width the panes
    // are fitted to.
    <DropdownMenu
      modal={false}
      open={open}
      // Pressing it while a file is on its way opens nothing. The menu's own state, not
      // one derived from `busy`: choosing an item starts the download before the menu
      // closes, and a menu that already counted as closed would never be told to.
      onOpenChange={(next) => setOpen(next && !busy)}
    >
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label="Download"
          title={busy ? `Preparing the ${working}` : "Download videos"}
          aria-busy={busy}
          aria-disabled={busy}
          className="aria-busy:cursor-progress size-8"
        >
          {busy ? (
            <LoaderCircle className="motion-safe:animate-spin" />
          ) : (
            <Download />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="end"
        collisionPadding={8}
        // The trigger is a square icon, so the menu takes a width of its own. No motion for
        // a visitor who asks for none.
        className="w-auto min-w-60 motion-reduce:animate-none!"
      >
        {items.map(({ key, url, what, name, hint }) => (
          <DropdownMenuItem
            key={key}
            aria-describedby={`${hints}-${key}`}
            className="flex-col items-start gap-0 px-2 py-1.5"
            onSelect={() => downloads.start(url, what)}
          >
            {name}
            <span
              id={`${hints}-${key}`}
              aria-hidden
              className="text-muted-foreground text-xs"
            >
              {hint}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * What a screen reader is told while a file is prepared, and the reason when one fails.
 * The failure floats above the transport, on the right, by the menu, rather than push the
 * panes down as the page's other alerts do: nothing under it moves. It stays until it is
 * dismissed or another download starts.
 */
export function DownloadNotice({ downloads }: { downloads: DownloadState }) {
  const preparing = [...downloads.busy.values()]
    .map((what) => `Preparing the ${what}`)
    .join(". ");
  return (
    <>
      <p role="status" className="sr-only">
        {preparing}
      </p>
      {downloads.error && (
        // An opaque ground under the tint, which would let the panes show through.
        <div
          role="alert"
          className="bg-background absolute right-0 bottom-full mb-2 max-w-md rounded-lg shadow-md"
        >
          <div className="border-destructive bg-destructive/8 text-foreground flex items-start gap-3 rounded-lg border py-3 pr-2 pl-4 text-sm">
            <p className="min-w-0 break-words">{downloads.error}</p>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Dismiss the download error"
              title="Dismiss"
              className="text-muted-foreground shrink-0"
              onClick={downloads.dismiss}
            >
              <X />
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
