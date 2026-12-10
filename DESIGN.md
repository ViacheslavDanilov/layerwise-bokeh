# Vercel: Style Reference

The demo uses a light monochrome interface so the video streams carry the color.
This is the subset of the Vercel reference used by `globals.css` and `layout.tsx`.
The frontend defines the semantic tokens and loads Geist through the `geist` package.

## Tokens: Colors

The canvas, text, and borders establish the interface hierarchy.

| Name | Value | Demo role |
|------|-------|-----------|
| Paper White | `#fafafa` | Page background |
| Pure White | `#ffffff` | Cards, popovers, and primary button text |
| Hairline | `#ebebeb` | Borders, inputs, muted surfaces, and hover backgrounds |
| Stone | `#666666` | Captions, helper text, and secondary metadata |
| Charcoal | `#4d4d4d` | Secondary text |
| Obsidian | `#171717` | Primary text, filled buttons, and focus rings |

The original reference defines no error color. The error treatment in `globals.css` is a
demo extension. Color in the depth, alpha, and flow legends represents data.

## Tokens: Typography

Geist Sans carries interface text. Geist Mono carries identifiers, frame counters, and
metadata. `layout.tsx` loads both families and exposes their font variables.

### Geist Sans

Use normal tracking at body sizes and tight tracking for headings.
The CSS heading rule uses `-0.02em`. The demo uses compact text from 12 to 18px, with regular
body text and medium weight for headings and controls.

### Geist Mono

Use 12px text for metadata and counters. The reference's mono label treatment uses
`0.071em` tracking, as recorded by the `.label-mono` rule in `globals.css`.
Use tabular numbers for the frame counter so its width stays steady during playback.

### Instrument Serif

The one extension to the reference: a serif display face for the headings of the project
page at `/`, and nowhere else. See **Project page** below.

## Tokens: Spacing & Shapes

The interface uses a compact spacing scale based on 4px increments.
Smaller control gaps use 6px, 8px, and 12px. The page uses 24px padding and gaps, while the
viewer uses 16px gaps. On wide screens, the parameter sidebar is 256px wide.

### Border Radius

Buttons, cards, inputs, and select triggers use a 6px radius.
The frontend maps both its medium and large radius tokens to 6px.
Slider tracks and thumbs use fully rounded shapes.

### Borders

Use 1px Hairline borders to separate controls, panes, and the header.
The reference's `.hairline` treatment combines an inset black ring at 8% opacity with an
outer ring in the canvas color. Depth comes from tonal contrast and borders.

## Components

### Filled Black Button

The Generate action uses an Obsidian fill with white text and a 6px radius.
Disabled controls reduce opacity. Keyboard focus remains visible through the focus ring.

### Outline and Ghost Buttons

Playback, Zoom out, Zoom in, Download and Add pane use outline buttons. The zoom factor between
the zoom buttons, pane actions and the sidebar toggle use ghost buttons. Muted hover
backgrounds show interaction without adding decorative color.

### Inputs, Selects, and Sliders

Parameter controls share compact sizing, Hairline borders, and visible focus rings.
Select and dropdown menus use white popover surfaces. Sliders use monochrome tracks and
thumbs.

### Video Panes

Each stream sits in a square white pane with a Hairline border and a 6px radius.
Its stream picker and pane actions sit above it. Data legends sit below it.
The panes share playback controls so viewers can compare the same frame across streams.
A pane's actions are a grip, a Download button and Close, all small ghost icons in Stone.
Download is flush right in the header, with Close beside it, and is there in every pane, so
a pane's header holds still when another pane opens or Download turns busy.

### Download

Each pane's Download button saves the video that pane plays, in the colormap, over the frames
and in the direction it shows. One Download menu in the transport, an outline icon button
beside the zoom, saves the grid video or a zip of every video; its items carry a one-line
hint in Stone, and its popover opens upward from the bar.

The server may encode a file the first time it is asked for, so a download is not instant.
While one is under way its button swaps the icon for a spinner, reads `aria-busy`, shows the
progress cursor and ignores another press; a screen reader hears what is being prepared. The
spinner stops with reduced motion enabled. A failure shows the API's reason in the error
treatment above the transport, on the right, which floats over the panes rather than move
them, and stays until it is dismissed or the next download starts. A finished download shows
nothing: the browser's own download list is the confirmation.

### Progress

Generation shows the current steps and their counts in compact text.
The depth sweep uses the data legend's colors while a sequence generates.
With reduced motion enabled, the sweep stops and uses a static half-opacity treatment.

## Layout

The demo's header names the demo, carries the site's two links, Project and Demo, with the
current page in Obsidian and medium weight, and reports the selected library. The project
page's header holds the name and the same two links, so a visitor finds the other page from
either.
A parameter sidebar sits beside the viewer on wide screens and above it on narrow screens.
The sidebar can collapse when it sits beside the panes.
The viewer arranges panes to fit the available space, and playback controls stay at the
bottom of the viewport.

## Project page

The page at `/` is read, not operated, so it gets an editorial layer on top of the tokens
above. The tokens do not change: the same light canvas, Hairline rules, 6px radius and
monochrome text. What is added is below, and none of it reaches the demo.

### Serif headings

Headings on the project page use Instrument Serif, regular weight, self-hosted from
`@fontsource/instrument-serif`. `src/app/page.tsx` imports the Latin subset in the normal and
italic styles and no other file, so the demo never requests the face. `globals.css` exposes it
as `--font-display`, which makes the `font-display` utility.

- The `h1` sets the project's name in roman at 56px, 88px from 640px up, and the rest of the
  title under it in italic at 26 to 40px.
- Each section's `h2` is 32px, 40px from 640px up, centered, with tracking of `-0.01em`.
- The four dataset numbers are serif at 44 to 60px.
- Everything else stays Geist: the `h3` labels, body text, captions, buttons, tables and the
  BibTeX in Geist Mono. The face has one weight, so a serif heading is never bold.

### Widths and rhythm

- The reading column is 42rem. Abstract, the dataset text, the citation and the table captions
  sit in it, left aligned, under centered headings.
- Figures, the video, the stream grid and the sliders fill a 68rem container with 24px of
  padding, so all of them share their edges. The two result tables sit in the reading column,
  where they are short enough to scan.
- A section is a hairline across the container with 64px of space above and below, 96px from
  640px up. Spacing separates; there are no cards and no shadows, and nothing sits inside a
  bordered box except a figure and the BibTeX.
- The hero is centered. Its order is title, authors with superscript affiliation numbers,
  affiliations, the link buttons with Demo filled and the rest outlined, the summary, then the
  looping video.

### Motion

The hero enters once on load, rising 8px while it fades in over 400ms with an ease-out curve,
and only where `prefers-reduced-motion` is not set. Nothing else on the page moves by itself:
the video plays only while it is on screen and never starts under reduced motion.

### Figures

Images are plain `img` elements with their width and height, so the box is reserved before the
file arrives and the page does not shift. They load lazily, except the hero's poster. A photo
or the video has a Hairline border and a 6px radius; the pipeline diagram draws its own panels
and has neither. The diagram is an SVG file shown as an image
inside a box that scrolls sideways on a narrow screen. The box is focusable and named, and the
image has a minimum width so its labels stay readable.

Color on the page is the media's own: the depth, flow and alpha streams, the video and the
diagram.

### Before and after slider

Two frames lie over each other, sharp underneath and bokeh above, clipped at a vertical
divider, with a small white "Sharp" label top left and "Bokeh" top right. The divider is a 4px
white line with a faint dark edge so it shows on a light and a dark frame. The handle is a
36px white circle with two arrows, inside a 44px hit area, and carries `role="slider"`.

- The divider follows the pointer with no easing, and a drag started anywhere on the frame
  keeps working outside it. `touch-action: pan-y` leaves a vertical swipe to the page, and a
  touch moves nothing until it moves sideways or lifts, so a tap sets the divider where it
  lands.
- Left and Right move 2 percent, Shift with an arrow or Page Up and Page Down 10 percent, Home
  and End go to the ends. Keyboard steps are instant. The focus ring shows on the circle.
- It starts at 50 percent and keeps its box from the image's width and height.

### Looping video

The clip is muted, loops, and has a poster. It fetches nothing until it is within half a
screen of the viewport and plays only while a tenth of it shows. Under reduced motion it stays
on the poster until the visitor presses Play. A small Pause and Play button sits bottom right
in every case, so a clip that moves by itself can always be stopped.

### Tables

A results table is a real `table` with a `caption` above it, column headers with `scope`, and
rows grouped by what the method is given. Numbers are right aligned with tabular figures. Our
row is bold and has a small dot before its name: the mark is not a color, and "ours" is in the
name for a screen reader. On a narrow screen a table scrolls sideways inside a focusable,
named box.

## Do's and Don'ts

Keep interface text and surfaces on the monochrome scale.
Reserve color for data legends and the demo's error treatment.
Use Geist Sans for reading and Geist Mono for identifiers and counters. Use the serif only for
the project page's headings and numbers.
Keep borders thin, corners compact, and keyboard focus visible.
