"use client";

import { useEffect, useRef, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Controls } from "@/components/controls";
import { Button } from "@/components/ui/button";
import { Viewer } from "@/components/viewer";
import type {
  GenerationStep,
  LibraryInfo,
  Sequence,
  SequenceParams,
} from "@/lib/api";
import {
  ApiError,
  createSequence,
  fetchLibraries,
  libraryLabel,
} from "@/lib/api";
import { useStoredFlag } from "@/lib/stored-flag";
import { cn } from "@/lib/utils";

const DEFAULTS: SequenceParams = {
  // Filled with the first library once the list arrives.
  library: "",
  seed: 0,
  frames: 80,
  size: 512,
  n_objects_min: 2,
  n_objects_max: 4,
  // The API's default, so a sequence cached before the strength could be set is found again.
  bokeh_strength: 16,
};

// How long the bar stays full once the sequence is in, before the sequence is shown. The
// last step's final count and the sequence arrive together, so without it the bar is never
// seen full. The sequence waits too, or on an empty screen it would take the bar's place.
const FULL_BAR_MS = 500;

export default function Page() {
  const [libraries, setLibraries] = useState<LibraryInfo[]>([]);
  const [params, setParams] = useState<SequenceParams>(DEFAULTS);
  const [sequence, setSequence] = useState<Sequence | null>(null);
  const [busy, setBusy] = useState(false);
  // The steps of the generation under way, each at its latest count, and when it began.
  const [steps, setSteps] = useState<GenerationStep[]>([]);
  // How many visitors are ahead while the demo has no free slot, 0 for the next one to
  // start, and null when the request is not waiting.
  const [ahead, setAhead] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  // Apart, so a list read that works again clears its own error and not a Generate's.
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  // Whether the last Generate failed because the server was out of reach, as against it
  // refusing the request. A failed list read always leaves nothing to generate from.
  const [generateDown, setGenerateDown] = useState(false);
  // The list as last read, for the effect's handler, which outlives any one render.
  const librariesRef = useRef<LibraryInfo[]>([]);
  // Folded away, the parameters leave their width to the panes.
  const [parametersShown, setParametersShown] = useStoredFlag(
    "layerwise-bokeh.parameters-shown",
    true,
  );

  useEffect(() => {
    let controller = new AbortController();
    const load = () => {
      controller.abort();
      controller = new AbortController();
      fetchLibraries(controller.signal)
        .then((found) => {
          const before = librariesRef.current;
          librariesRef.current = found;
          setLibraries(found);
          setListError(null);
          // The selection follows its library: by id while it is mounted, by directory
          // once it is rebuilt there under a new id, else the first.
          setParams((p) => {
            const name = before.find((lib) => lib.id === p.library)?.name;
            const kept =
              found.find((lib) => lib.id === p.library) ??
              found.find((lib) => lib.name === name);
            return { ...p, library: (kept ?? found[0])?.id ?? "" };
          });
        })
        .catch((cause) => {
          if (cause instanceof DOMException && cause.name === "AbortError")
            return;
          setListError(
            cause instanceof ApiError ? cause.message : String(cause),
          );
        });
    };
    load();
    // A library built while the page is open, by make libraries or the lab script, shows
    // in the picker when the person comes back to the page.
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener("focus", load);
      controller.abort();
    };
  }, []);

  const byId = (id?: string) => libraries.find((lib) => lib.id === id) ?? null;
  const library = byId(params.library);
  // Looked up from the sequence rather than the picker, which may have moved on since.
  const shown = byId(sequence?.library);
  const generating = busy && finishedAt === null;

  // The request in flight, ended when the person leaves the page so that it does not
  // keep a place in the line.
  const generation = useRef<AbortController | null>(null);
  useEffect(() => () => generation.current?.abort(), []);

  async function generate() {
    const request = new AbortController();
    generation.current = request;
    setBusy(true);
    setError(null);
    setGenerateDown(false);
    setAhead(null);
    setStartedAt(Date.now());
    setFinishedAt(null);
    try {
      let heard = false;
      const made = await createSequence(
        params,
        (seen) => {
          heard = true;
          setSteps(seen);
        },
        (place) => {
          setAhead(place);
          // The clock is for rendering, so it starts when the wait ends.
          if (place === null) setStartedAt(Date.now());
        },
        request.signal,
      );
      setFinishedAt(Date.now());
      if (heard) await new Promise((done) => setTimeout(done, FULL_BAR_MS));
      setSequence(made);
    } catch (cause) {
      if (request.signal.aborted) return;
      setError(cause instanceof ApiError ? cause.message : String(cause));
      setGenerateDown(cause instanceof ApiError && cause.down);
    } finally {
      setBusy(false);
      setSteps([]);
      setAhead(null);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <main className="flex flex-1 flex-col gap-6 px-6 pt-4 pb-6 lg:flex-row">
        <h1 className="sr-only">LayerWise demo</h1>
        <aside
          className={cn(
            "lg:border-border relative w-full shrink-0 lg:w-64 lg:border-r lg:pr-6",
            // Folded, only the toggle is left, in a rail as wide as it is.
            !parametersShown && "lg:w-7 lg:border-r-0 lg:pr-0",
          )}
        >
          {/* Only where the parameters sit beside the panes. It sits in the aside's top
              corner, beside the first label, so it adds no row of its own. */}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Parameters"
            aria-expanded={parametersShown}
            aria-controls="parameters"
            title={parametersShown ? "Hide parameters" : "Show parameters"}
            className={cn(
              "text-muted-foreground absolute -top-1.5 max-lg:hidden",
              parametersShown ? "right-6" : "left-0",
            )}
            onClick={() => setParametersShown(!parametersShown)}
          >
            {parametersShown ? <PanelLeftClose /> : <PanelLeftOpen />}
          </Button>
          <div id="parameters" className={cn(!parametersShown && "lg:hidden")}>
            <Controls
              libraries={libraries}
              params={params}
              onChange={setParams}
              onGenerate={generate}
              busy={generating}
              disabled={!library || busy}
            />
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col gap-4">
          {(
            [
              ["list", listError],
              ["generate", error],
            ] as const
          ).map(
            ([key, message]) =>
              message && (
                <p
                  key={key}
                  role="alert"
                  className="border-destructive bg-destructive/8 text-foreground rounded-lg border px-4 py-3 text-sm"
                >
                  {message}
                </p>
              ),
          )}
          <Viewer
            sequence={sequence}
            library={libraryLabel(shown)}
            generating={generating}
            unavailable={listError !== null || generateDown}
            steps={steps}
            ahead={ahead}
            startedAt={startedAt}
            finishedAt={finishedAt}
          />
        </section>
      </main>
    </div>
  );
}
