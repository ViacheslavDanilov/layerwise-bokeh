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

One local change so far. `slider.tsx` forwards the accessible name and description to the
thumb, because that is the element carrying `role="slider"`. A label left on the root names a
group and the control stays anonymous, and a description left there describes nothing a screen
reader lands on. Re-adding the component from the registry would lose that.

`action-button.tsx` is not from the registry: it is the project page's one button, a pill with
a circle that fills it on hover and swaps its icon, in CSS only (`ActionButton` for a button,
`ActionLink` for a link, which opens a new tab unless the address starts with `/`, and
`ActionSoon` for the place of a button that is not available yet: muted, with a "Soon" tag, and
a `disabled` `button`, so neither a link nor a tab stop).
`DESIGN.md`, **Action Buttons**, says how it looks.

Everything else under `src/components/` is this project's own.

## Turbopack serves stale CSS after a theme edit

**Editing `@theme` or `:root` in `globals.css` can leave the dev server serving the previous
compiled stylesheet.** The symptom is not an error: every custom property resolves to nothing,
so popovers are transparent, slider tracks vanish, and the page looks broken in ways that
point at the components. It cost an hour once.

Check it by reading a variable rather than guessing: `getComputedStyle(document.documentElement).getPropertyValue('--popover')` empty means stale. The fix is `rm -rf .next` and restart.

## Routes

`/` is the project page and `/demo` is the viewer, which needs the API. The root layout,
`src/app/layout.tsx`, renders `src/components/site-header.tsx` once, above whichever page is
showing. The header is therefore one element for both routes: it cannot differ between them,
and a client navigation keeps it mounted. It holds the LayerWise home link at the left and
`SiteNav` at the far right, in one row with the same padding, border and height on both
routes. Nothing page-specific goes in it. A page puts its own controls below it.

`SiteNav` is a client component, because it reads `usePathname`, and the only one the header
needs. It draws a pill, adapted from 21st.dev's bottom nav bar: a `grid-cols-2` container with
a border and `rounded-full`, and two `next/link` links, each with an icon (BookOpen, and Play,
the Demo button's icon, both from `site-icons.ts`) and its label. The current link holds a
`layoutId` span, the Hairline background, which framer-motion slides to the other link on a
spring when the path changes.
It is drawn from the pathname, so the server render is already right and nothing flashes. The pill has no entrance: it is in the server's HTML as it stays, so a reload never replays a scale or a fade (the owner saw that as the header jumping). `useReducedMotion` makes the background's slide instant. The columns stay equal and both labels
always show, so the pill is the same width and in the same place on both routes: do not hide
a label on one page or give a link its own width. The links are navigation with
`aria-current="page"` on the current one, not ARIA tabs. Each is 36px tall, and 44px where
`pointer-coarse` matches (Tailwind's variant for `@media (pointer: coarse)`), so a touch
screen keeps its target and a mouse keeps the header 62px. The labels become screen-reader only
below 360px. A path outside the two (a missing page) shows no background.

framer-motion is loaded through `LazyMotion` with `m` components and a dynamic import of
`site-nav-features.ts` (`domMax`, which holds layout animation), so the feature code is a
chunk fetched after the page, not part of its first load. Until it arrives, and without script,
the background sits still behind the current link.

`html` has `scrollbar-gutter: stable` (`globals.css`), so the header sits at the same place on
`/`, which scrolls, and on `/demo`, which does not: the owner dislikes the pill moving when a
classic scrollbar comes and goes. Do not drop it. The cost is that the Demo's work area is the
gutter's width narrower where scrollbars take space (15 px in Chromium, 0 with overlay
scrollbars, and Playwright's headless Chromium reserves 15 px although it draws none). A test
that sets a window width to get a given work area therefore adds the gutter, and one that
measures against the page's width reads `document.documentElement.getBoundingClientRect().width`,
not `clientWidth`, which in Chromium counts the empty gutter of a page that does not scroll.
The helpers `gutterWidth` and `sidewaysOverflow` in `e2e/smoke.spec.ts` do both.

The Demo client page has no toolbar. `main` starts 16px below the header (`pt-4`), because the
viewer sizes its panes from the window's height and every pixel above them costs pane size,
and the e2e tests derive window heights from the chrome above the panes: 63px of header and
16px of padding. The parameters toggle sits in the corner of the parameters column, an
absolutely positioned ghost icon level with the first label, and shows at `lg` and above. Folded,
the column becomes a rail as wide as the toggle (`lg:w-7`) and the controls, in `#parameters`,
are hidden. The page names no library: the depth estimator picker shows the one in use and the
sequence on screen names its own. The page's `h1` is visually hidden. Metadata for `/demo`
lives in `src/app/demo/layout.tsx` because a client component cannot export it.

## The project page's content

`src/content/site.ts` is the one place the project page's text and numbers live: the title,
authors, links, summary, abstract, pipeline text, stream captions, the results tables, the
dataset facts and the citation. The page renders from it, so a number or a name is never typed
in a component. Each block's comment names its source in the paper repository, and a changed
number there is a one-line change here. A link with `href: null` is inactive: the hero
shows it as a muted "Soon" placeholder in its place in the row (the Paper button, until the
paper has an address), the footer as a muted entry with the same tag, and the JSON-LD leaves it
out. Giving it a URL turns it into a normal button and a normal footer link with no other edit.

The hero contains the title, authors, affiliations, the institution logos, and link buttons. The
Abstract follows directly below and includes the film. The footer (`Footer` in `src/app/page.tsx`,
drawn by `WordmarkFooter`) holds the name with the title's subtitle, a Project column that jumps to
five sections by `#id`, a Resources column of the hero's links, the copyright line and the name
again, large and faded, as decoration. The affiliations stay in the hero and the license sentence in
the Dataset section: `DATASET.noncommercial` is that sentence, and `DATASET.release`, the section's
last paragraph, starts with it, so the two cannot disagree; the BG-20k backgrounds are not named in
it. A `Section` puts its `id` on the `section` element, which is what the footer's `#` links reach,
so renaming one needs the same edit in `FOOTER_COLUMNS`. `DESIGN.md`, **Footer**, says how it looks.
`SUMMARY` supplies the JSON-LD dataset description; the Home metadata description is the root
layout's.

Headings on `/` use Newsreader through the `font-display` utility (`--font-display` in
`globals.css`). `src/app/page.tsx` loads the Latin file of `@fontsource-variable/newsreader` with
`next/font/local`, and nothing else does, so the demo never draws with the face (the router's
prefetch of Home from the header links can still fetch it there) and the home page
preloads it (a heading that swapped from a stand-in serif visibly jumped on every reload). Geist
Sans is the only other family, loaded the same way in `layout.tsx` from the `geist` package's file
with `display: block`, since the package's own `GeistSans` swaps and its stand-in text showed
before the face arrived. A late face still rewraps the paragraphs once, as `DESIGN.md` says. There
is no monospaced face, numbers that must not jump use `tabular-nums`.
`DESIGN.md`, **Project page**, says where it is used.

The institution logos are the one place the page uses color outside its media, a deliberate
exception to the monochrome palette (`DESIGN.md`, **Institution logos**). `AFFILIATIONS` in
`site.ts` holds each institution's `logo`: the file under `public/logos/`, its own `width` and
`height`, and `shownHeight`, the height in pixels the hero draws it at. The two heights differ
(28 and 25) so the marks weigh the same, so a new or replaced mark is sized by eye next to the
other. The hero draws them as plain `img` elements named after the institution, in a row under the
affiliations list, hidden in forced colors. They are not links and do not take the keyboard.
Keep the files' own colors, and trim a new one to its mark's bounds (the viewBox is the mark's
box, no padding): UPF's file is the letters of its logo with the red square they sit on cut
away, and Huawei's is the lockup for light grounds, with its near-black wordmark.

The page's media is in `public/media/` and `public/diagrams/`, under the names `site.ts` gives.
The photos and comparison videos are real frames and clips from the pipeline. The six streams
and first compare clip come from the paper's night scene. The second to fifth compare clips,
the street, the canopy, the skyline and the blossom, are sequences of the full da2-large library.
The `COMPARE_CLIPS` comment in `site.ts` has the
generating commands. A stream is one file,
`<id>.webp` at 2048 pixels (`all-in-focus`, `bokeh`, `disparity`, `alpha`, `optical-flow`,
`occlusion`), which the page shows and the picture viewer opens. The film's poster is a frame of the app,
not its title card, so the Play button does not sit on the title.

`src/components/home/` holds the page's own pieces, none of which the demo imports:

- `image-viewer.tsx`: `ViewerProvider` wraps the page and owns the one modal `dialog`.
  `Zoomable` (`group`, `src`, `alt`, `caption`, `width`, `height`) turns a
  picture into a button that opens it, and pictures with the same `group` page together in
  document order. Pictures inside closed `details` stay out of that order when the viewer opens.
  Give `width` and `height` so the viewer can fit the picture before the file arrives.
- `video-player.tsx` renders the film as a native `video` with `controls` in a bordered,
  rounded box. The film has `preload="none"`, and a test asserts that Play triggers its first
  request. It is centered in the Abstract at up to 46rem (736px) and fills the available width
  on narrow screens.
- `compare-clips.tsx`, `compare-video.tsx`, `sliding-tabs.tsx`: the Compare section.
  `CompareClips` holds the clip picker and keys `CompareVideo` by the chosen clip, so only that
  clip is fetched. It also holds the bokeh strength (4, 8, 16, 24 and 32 from
  `COMPARE_STRENGTHS`) and hands the video the bokeh clip at that strength, which does not
  remount it. Both are a `SlidingTabs`, a radio group named by its `label`, with no visible
  caption: a pill whose chosen option draws an Obsidian background (`m.span` with a `layoutId`
  of its own, from `useId`) that slides to the next on the navigation's spring. The loader of
  the motion features and the spring are in `slide-motion.ts`, shared with `SiteNav`. `CompareVideo` is
  two videos behind one divider on one clock; paused, both are seeked to the middle of the
  clock's frame (see `pauseBoth`), or they stop up to a frame apart. A new `bokeh` prop is
  swapped in place: the pair is held on one frame, the new clip loads in a hidden second
  video, and `takeOver` puts it on screen once it is on the clock's frame, after which the
  pair is seeked to one time and plays on if it was playing. While a swap is under way the
  section holds three `video` elements, not two. Each layer is a wrapper (`data-zoom-layer`)
  holding its poster and its videos, so the zoom's transform on the wrapper moves every video
  of a layer, the hidden second one included; the divider's clip is on a wrapper outside it.
- `use-zoom.ts`, `zoom-math.ts`, `zoom-controls.tsx`: the compare frame's zoom, 1× to 4×.
  `zoom-math.ts` is the pure math (`clampView`, `zoomAbout`, `panBy`, `viewTransform`,
  `zoomLabel`) and is tested by the Playwright specs without a page. `useZoom` holds the view
  and returns `layerStyle`, which both layers take, `route` for the frame's pointer handlers
  (pan while zoomed, pinch with two fingers, double tap, in front of the divider's), a native
  non-passive `wheel` listener that takes only Ctrl or Cmd (never the plain wheel) and
  Safari's gesture events, and `onKeyDown`: `+`, `-`, `0` anywhere in the frame, the arrows
  only from a zoom button while zoomed, so the divider's and the seek's arrows are not taken.
  `ZoomControls` is the chip: its buttons are 28px with a 44px target on a coarse pointer only,
  and the level at its right has one fixed width: a button that resets while zoomed, plain text at 1×, so the chip never changes size. `useDivider` gives `useZoom` a `cancel`
  for a drag a second finger turns into a pinch.
- `video-controls.tsx`: the bar of the compare video, drawn like a native player's (a dark
  scrim, white icons), and the keys and hooks it uses. Nothing else draws a bar.
  `compare-slider.tsx` holds the divider's pieces, `useDivider`, `Divider` and `FrameLabels`.
- `use-playback-gate.ts`: when a clip may load and play (near the viewport, after the window
  has loaded, and under reduced motion only when asked), for the compare video.
- `wordmark-footer.tsx`: the footer, adapted from 21st.dev's wordmark footer, here and not in
  `components/ui/` because it belongs to this page, as the rest of the folder does. A server
  component: its link columns are plain lists on every width, with no fold and no script. The
  big name is sized by container query units from `WORDMARK_EM`, the ink width of "LayerWise" in
  em, so another name, weight or tracking needs the number measured again; the footer's tests
  check that the name fits its box at six widths. It is hidden in forced colors, where a gradient
  clipped to text does not draw.

Body text on the page is justified and hyphenated from 640 px up, and left aligned below it
(`BODY` in `src/app/page.tsx`). The hero,
the section titles and the one-line hints are centered. A link of the page is a `LinkButton`,
which draws it as an `ActionLink`, or as an `ActionSoon` while its `href` is `null`: the same
look for every link, each with the icon `LINK_ICONS` gives it. An external link opens in a new tab. The BibTeX's Copy button is an `ActionButton`. A section's `h3` is a
`Subheading`, in the display face.

The React Compiler rules in `eslint-config-next` are strict about refs. Reading `ref.current`
or a member of an object that holds a ref during render, setting state in an effect, and a
`useCallback` that reads a ref all fail `pnpm lint`. That is why a hook here returns its refs
and handlers as separate values, not as one object, and why `useFullscreen` reads support
through `useSyncExternalStore`.

A change to a clip or a still is checked at 1440 and 360 pixels: `pnpm build` and
`pnpm start`, then the first-load transfer of `/` read from the network panel.

The Pipeline section starts with the Stage A and Stage B paragraphs in the one text column
(the page has no multi-column prose), followed by `pipeline.svg` (912 by 836, capped at
46rem). A section's first block is text, never a picture or a video (a test checks it).
"Layer-wise bokeh" is a
section of its own (an `h2`, the sections' level), because Pipeline has no subsection to pair
it with; its paragraph introduces `layered-bokeh.svg` (960 by 600, capped at 60rem, one unit to one pixel).
The "The same on real frames" disclosure starts closed and holds `layers.svg` (960 by 544,
capped at 56rem). Both bokeh figures have captions. Each figure is centered, fits the column at every width (it never scrolls sideways; below 768px
a tap hint says the viewer opens it for zoom) and belongs to the `figures` viewer group.

`pipeline.svg` and `layers.svg` come from `docs/attachments/project-site/`. `figure_media.py`
renders the frames and blurs the layers with the repository's renderer, and `build_figures.py`
draws the SVGs (its header has the commands). Each SVG embeds its pictures as WebP data URIs
and a Geist subset, because an SVG shown through `img` loads nothing else. For label or frame
changes, rerun both scripts and update the sizes and alt text in `site.ts`.

The isometric `layered-bokeh.svg` comes from `docs/diagrams/layered-bokeh.svg` at the repository
root. The site version embeds Geist subsets and raises the smallest labels to
11 pixels. Its formula is set in Newsreader, italic for the variables and upright for the
operators, both embedded as subsets of only the glyphs it uses: a character a subset lacks
falls back to a system font, so a new label needs its glyphs added.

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

`pnpm e2e` drives the main path for you: it starts the API against two tiny fixture libraries and a dev server on ports 8765 and 3765, then checks in Chromium that the libraries load, a sequence generates from the one picked and every stream decodes. It needs the backend's `api` extra installed, and `pnpm exec playwright install chromium` once. It proves the wiring, not how the page looks, and a visual change still needs your eyes. The film test calls `play()` and
`pause()` on the element to exercise the browser's own controls.
