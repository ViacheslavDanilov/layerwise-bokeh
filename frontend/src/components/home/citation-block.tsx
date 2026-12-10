"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** How long the status text stays after a press. */
const STATUS_MS = 4000;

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
      setStatus("Copied to the clipboard.");
    } catch {
      selectText();
      setStatus("Selected. Press Ctrl+C or Cmd+C to copy.");
    }
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-4">
        <span className="text-muted-foreground font-mono text-xs tracking-[0.071em] uppercase">
          BibTeX
        </span>
        <div className="flex items-center gap-3">
          <span
            role="status"
            aria-live="polite"
            className="text-muted-foreground text-xs"
          >
            {status}
          </span>
          <Button
            type="button"
            variant="outline"
            onClick={copy}
            className="h-9 px-4"
          >
            Copy
          </Button>
        </div>
      </div>
      <pre
        ref={pre}
        className="border-border bg-card overflow-x-auto rounded-md border p-4 font-mono text-[0.8125rem] leading-6 [overflow-wrap:anywhere] whitespace-pre-wrap"
      >
        {text}
      </pre>
    </div>
  );
}
