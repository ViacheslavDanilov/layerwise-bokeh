<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes: APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

<!-- END:nextjs-agent-rules -->

# Frontend: Agent Guide

Next.js 16, React 19, TypeScript 5, Tailwind 4. Node.js 24, pnpm. ESLint + Prettier. Root rules in `../AGENTS.md` still apply.

## pnpm gotchas

- **pnpm is pinned through `packageManager` in `package.json`** (currently 11.5.0), and `pnpm/action-setup@v4` in CI reads it from there with `package_json_file: frontend/package.json`. CI and a laptop therefore run the same pnpm. Bump the field rather than the local install.
- **Build-script allowlist lives in `pnpm-workspace.yaml`** under the `allowBuilds:` key (pnpm 11 schema). The old `onlyBuiltDependencies: [...]` array and the `pnpm.*` field in `package.json` are **silently ignored** by pnpm 11. Currently allowed:

  ```yaml
  allowBuilds:
    sharp: true
    unrs-resolver: true
  ```

  Both are native modules required for normal operation (sharp = Next.js image optimization; unrs-resolver = eslint-config-next resolver). New native deps with postinstall scripts will fail `pnpm install --frozen-lockfile` until added here.

- **Always use `--frozen-lockfile`** in CI-equivalent installs. If `pnpm install` wants to update the lockfile and you didn't change `package.json`, something is wrong, so investigate before committing.

## Commands

| Task             | Command                          |
| ---------------- | -------------------------------- |
| Install          | `pnpm install --frozen-lockfile` |
| Dev server       | `pnpm dev`                       |
| Lint             | `pnpm lint`                      |
| Format check     | `pnpm check`                     |
| Format write     | `pnpm format`                    |
| Production build | `pnpm build`                     |
| Browser smoke    | `pnpm e2e`                       |
| Add dep          | `pnpm add <pkg>`                 |
| Add dev dep      | `pnpm add -D <pkg>`              |

Run from `frontend/`.

## UI components

`src/components/ui/` is shadcn/ui, built on the `radix-ui` package. The files are **copied
into the repository, not a dependency**: edit them directly, and `pnpm dlx shadcn@latest add
<name>` brings in new ones (`dlx`, never `npx`: this repo is pnpm only).

Two local changes so far. `button.tsx` also exports `buttonVariants`, so a link can look like a
button. `slider.tsx` forwards the accessible name and description to the
thumb, because that is the element carrying `role="slider"`. A label left on the root names a
group and the control stays anonymous, and a description left there describes nothing a
screen reader lands on. Re-adding the component from the registry would lose that.

Everything else under `src/components/` is this project's own.

## Turbopack serves stale CSS after a theme edit

**Editing `@theme` or `:root` in `globals.css` can leave the dev server serving the previous
compiled stylesheet.** The symptom is not an error: every custom property resolves to nothing,
so popovers are transparent, slider tracks vanish, and the page looks broken in ways that
point at the components. It cost an hour once.

Check it by reading a variable rather than guessing: `getComputedStyle(document.documentElement).getPropertyValue('--popover')` empty means stale. The fix is `rm -rf .next` and restart.

## Routes

`/` is the project page and `/demo` is the viewer, which needs the API. Both render
`src/components/site-header.tsx`: the name as a link home at the left, `SiteNav` at the far
right, the same padding, rule and height, so the nav does not move between them. The viewer is a
client component that renders its own header, with the parameters toggle as `lead` and the
library line as `info`; a layout that wrapped it would change the height the panes and the
transport bar are laid out in. Its `h1` is visually hidden, since the name in the header is a
link. Metadata for `/demo` lives in `src/app/demo/layout.tsx` because a client component cannot
export it.

## The project page's content

`src/content/site.ts` is the one place the project page's text and numbers live: the title,
authors, links, summary, abstract, pipeline text, stream captions, the results tables, the
dataset facts and the citation. The page renders from it, so a number or a name is never typed
in a component. Each block's comment names its source in the paper repository, and a changed
number there is a one-line change here. A link with `href: null` is not rendered, which is how
the Paper link stays out until the paper has an address.

Headings on `/` use Instrument Serif through the `font-display` utility (`--font-display` in
`globals.css`). `src/app/page.tsx` imports the Latin 400 normal and italic files from
`@fontsource/instrument-serif`, and nothing else does, so the demo never loads the face.
`DESIGN.md`, **Project page**, says where it is used.

The page's media is in `public/media/` and `public/diagrams/`, under the names `site.ts` gives.
The photos and videos are real frames and clips from the pipeline. The hero loop is a
sequence of the full da2-large library, the six streams and the first compare clip are the
paper's night scene, and the other two compare clips are two more sequences of that library;
the provenance comment in `site.ts` has the generating commands. A stream is two files,
`<id>.webp` at 640 pixels for the page and `<id>-full.webp` at 1024 pixels for the picture viewer. The film's poster is a frame of the app,
not its title card, so the Play button does not sit on the title.

`src/components/home/` holds the page's own pieces, none of which the demo imports:

- `image-viewer.tsx`: `ViewerProvider` wraps the page and owns the one modal `dialog`.
  `Zoomable` (`group`, `src`, `alt`, `caption`, `width`, `height`, optional `preview`) turns a
  picture into a button that opens it, and pictures with the same `group` page together in
  document order. Give `width` and `height` always: the viewer fits the picture before the file arrives.
- `video-player.tsx`, `loop-video.tsx`: the film and the hero clip, each a plain native
  `video` with `controls` in a bordered, rounded box; there is no bar of ours. The film has
  `preload="none"`, and a test asserts that its file is not requested before Play.
  `LoopVideo` also keeps the playback gate: the browser's own pause and play win over it,
  and a pause the gate makes itself is told apart by a flag.
- `compare-clips.tsx`, `compare-video.tsx`: the Compare section. `CompareClips` holds the
  clip picker, three real buttons with `aria-pressed`, and keys `CompareVideo` by the chosen
  clip, so only that clip is fetched. `CompareVideo` is two videos behind one divider on one
  clock; paused, both are seeked to the middle of the clock's frame (see `pauseBoth`), or they
  stop up to a frame apart.
- `video-controls.tsx`: the bar of the compare video, drawn like a native player's (a dark
  scrim, white icons), and the keys and hooks it uses. Nothing else draws a bar.
  `compare-slider.tsx` holds the divider's pieces, `useDivider`, `Divider` and `FrameLabels`.
- `use-playback-gate.ts`: when a clip may load and play (near the viewport, after the window
  has loaded, not under reduced motion until asked), shared by the hero and the compare video.

Body text on the page is justified and hyphenated (`BODY` in `src/app/page.tsx`); the hero's
summary, the section titles and the one-line hints are centered. An external link opens in a
new tab through `LinkButton`.

The React Compiler rules in `eslint-config-next` are strict about refs. Reading `ref.current`
or a member of an object that holds a ref during render, setting state in an effect, and a
`useCallback` that reads a ref all fail `pnpm lint`. That is why a hook here returns its refs
and handlers as separate values, not as one object, and why `useFullscreen` reads support
through `useSyncExternalStore`.

A change to a clip or a still is checked at 1440 and 360 pixels: `pnpm build` and
`pnpm start`, then the first-load transfer of `/` read from the network panel. The hero's
`hero.mp4` is most of it.

The Pipeline section shows `pipeline.svg` (912 by 836, capped at 46rem), `layered-bokeh.svg`
(960 by 600, capped at 60rem), and `layers.svg` (960 by 544, capped at 56rem), in that order.
Each is centered, keeps a 45rem minimum width inside its scroll box, and opens in the `figures`
viewer group.

`pipeline.svg` and `layers.svg` come from `docs/attachments/project-site/`. `figure_media.py`
renders the frames and blurs the layers with the repository's renderer, and `build_figures.py`
draws the SVGs (its header has the commands). Each SVG embeds its pictures as WebP data URIs
and a Geist subset, because an SVG shown through `img` loads nothing else. For label or frame
changes, rerun both scripts and update the sizes and alt text in `site.ts`.

The isometric `layered-bokeh.svg` comes from `docs/diagrams/layered-bokeh.svg` at the repository
root. The site version embeds Geist and Geist Mono subsets and raises the smallest labels to
11 pixels.

## Talking to the API

`src/lib/api.ts` is the only place that knows the API exists. The base URL comes from
`NEXT_PUBLIC_API_URL` and falls back to `http://localhost:8000`; being a `NEXT_PUBLIC_`
variable it is read at build time, so a container built for one address cannot be pointed at
another without rebuilding.

A production build for one host sets `NEXT_PUBLIC_LAYERWISE_SAME_ORIGIN=1` (the demo image's
Dockerfile does): the API is then reached at the relative path `/api` that the container's nginx
forwards, so one image works behind any domain and `NEXT_PUBLIC_API_URL` is ignored.

**Which streams a sequence has comes from the server's stream info.** Do not hardcode stream
names in components: a stream added to the API appears in the interface on its own, and that
is the point.

## Conventions

- **Don't add files to `.next/`.** It's the build output, gitignored.
- **Prettier owns formatting.** Don't hand-format; run `pnpm format`.
- **ESLint config** is `eslint.config.mjs` (flat config, ESLint 9).

## Verification before claiming done

For any UI change, run `pnpm dev`, open the page in a browser, and exercise the feature path. Type-check and lint do not verify visual behavior. If you cannot test the UI in a browser, say so. Don't claim success.

`pnpm e2e` drives the main path for you: it starts the API against two tiny fixture libraries and a dev server on ports 8765 and 3765, then checks in Chromium that the libraries load, a sequence generates from the one picked and every stream decodes. It needs the backend's `api` extra installed, and `pnpm exec playwright install chromium` once. It proves the wiring, not how the page looks, and a visual change still needs your eyes. The
hero clip and the film use the browser's own controls, which a test cannot press, so their tests
call `play()` and `pause()` on the element, which is what those buttons do.
