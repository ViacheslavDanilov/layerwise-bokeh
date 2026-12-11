"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
            variant="outline"
            icon={status === COPIED ? Check : Copy}
            onClick={copy}
          >
            Copy
          </ActionButton>
        </div>
      </div>
      <pre
        ref={pre}
        className="border-border bg-card overflow-x-auto rounded-md border p-4 font-sans text-[0.8125rem] leading-6 [overflow-wrap:anywhere] whitespace-pre-wrap"
      >
        {text}
      </pre>
    </div>
  );
}
