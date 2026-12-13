"use client";

import { useEffect, useRef, useState } from "react";
import { ICONS } from "@/components/site-icons";
import { ActionButton } from "@/components/ui/action-button";

/** How long the status text stays after a press. */
const STATUS_MS = 4000;
const COPIED = "Copied to the clipboard.";

/**
 * The BibTeX entry in a `<pre>` with a Copy button. Where the clipboard API is missing, or
 * refuses, the text is selected instead and the status says to copy it with the keyboard,
 * so the button never fails silently.
 */
export function CitationBlock({ text }: { text: string }) {
  const pre = useRef<HTMLPreElement>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(""), STATUS_MS);
    return () => window.clearTimeout(timer);
  }, [status]);

  function selectText() {
    const node = pre.current;
    const selection = window.getSelection();
    if (!node || !selection) return;
    const range = document.createRange();
    range.selectNodeContents(node);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  async function copy() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("no clipboard API");
      await navigator.clipboard.writeText(text);
      setStatus(COPIED);
    } catch {
      selectText();
      setStatus("Selected. Press Ctrl+C or Cmd+C to copy.");
    }
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-4">
        <span className="text-muted-foreground text-xs tracking-[0.071em] uppercase">
          BibTeX
        </span>
        <div className="flex items-center gap-3">
          <span role="status" className="text-muted-foreground text-xs">
            {status}
          </span>
          <ActionButton
            icon={status === COPIED ? ICONS.copied : ICONS.copy}
            onClick={copy}
          >
            Copy
          </ActionButton>
        </div>
      </div>
      <pre
        ref={pre}
        role="region"
        aria-label="BibTeX entry"
        tabIndex={0}
        className="border-border bg-card focus-visible:ring-ring overflow-x-auto rounded-md border p-4 font-sans text-[0.8125rem] leading-6 whitespace-pre focus-visible:ring-2 focus-visible:outline-hidden"
      >
        {text}
      </pre>
    </div>
  );
}
