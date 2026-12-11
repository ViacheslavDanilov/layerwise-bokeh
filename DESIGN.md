# Vercel: Style Reference

The demo uses a light monochrome interface so the video streams carry the color.
This is the subset of the Vercel reference used by `globals.css` and `layout.tsx`.
The frontend defines the semantic tokens and loads Geist through the `geist` package.

## Tokens: Colors

The canvas, text, and borders establish the interface hierarchy.

| Name        | Value     | Demo role                                              |
| ----------- | --------- | ------------------------------------------------------ |
| Paper White | `#fafafa` | Page background                                        |
| Pure White  | `#ffffff` | Cards, popovers, and primary button text               |
| Hairline    | `#ebebeb` | Borders, inputs, muted surfaces, and hover backgrounds |
| Stone       | `#666666` | Captions, helper text, and secondary metadata          |
| Charcoal    | `#4d4d4d` | Secondary text                                         |
| Obsidian    | `#171717` | Primary text, filled buttons, and focus rings          |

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

One header serves both pages (`SiteHeader`): the name, LayerWise, at the left as a link home
in 18px medium text, and the site's two links, Project and Demo, at the far right, with the
current page in Obsidian and medium weight. Padding, Hairline rule, height and the links'
place are the same on both, so the header does not move when a visitor goes from one page to
the other. The demo adds two things: the parameters toggle before the name, and the selected
library's line between the name and the links. Below 1024px the line drops to a row of its own
and the links stay last in the first row; the toggle is hidden there. The demo's `h1` is
visually hidden ("LayerWise demo"), because its name is a link.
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

- The reading column is 42rem. The abstract, the intros, the results' notes and the dataset
  text sit in it, justified (see **Justified text**), under centered headings. The citation
  and the table captions sit in it left aligned.
- The film and the stream grid fill a 68rem container with 24px of padding. The Pipeline
  figures and the compare video sit centered in it at their own widths. The compare video is
  capped at 44rem. The two result tables sit in the reading column, where they are short enough
  to scan.
- A section is a hairline across the container with 64px of space above and below, 96px from
  640px up. Spacing separates; there are no cards and no shadows, and nothing sits inside a
  bordered box except a figure and the BibTeX.
- The hero is centered. Its order is title, authors with superscript affiliation numbers,
  affiliations, the link buttons with Demo filled and the rest outlined, the summary, then the
  looping video. An affiliation is printed as its name, then its city and country, such as
  "Huawei, Nice, France".
- The page runs in this order: the hero, Abstract (with the film), Pipeline, Streams, Compare,
  Results, Dataset, Cite.

### Links

An external link, the hero's and the Dataset section's Paper, Code and Dataset buttons, opens
in a new tab with `rel="noopener noreferrer"`, and carries a visually hidden "(opens in a new
tab)" in its name. The Demo button is an internal link and stays in the same tab.

### Justified text

Body text is justified and hyphenated (`text-justify hyphens-auto`, with `<html lang="en">` so
the browser has a dictionary), as on the author's personal site: the abstract, the pipeline's
two stage texts, the streams, compare and dataset paragraphs, the results' notes and the captions
under the two bokeh figures. What stays centered is what is not a block of reading: the
hero's summary, the section titles and the one-line hints and labels. The stream captions and
the table captions stay left aligned.

### Motion

The hero enters once on load, rising 8px while it fades in over 400ms with an ease-out curve,
and only where `prefers-reduced-motion` is not set. Two things move by themselves, the hero
clip and the compare video. Each plays only while it is on screen, never starts under reduced
motion and can always be stopped. The picture viewer opens with a 150ms fade, and its zoom
buttons ease over 200ms; under reduced motion both are instant. Dragging, the wheel and a pinch
never ease, so the picture stays under the pointer.

### Figures

Images are plain `img` elements with their width and height, so the box is reserved before the
file arrives and the page does not shift. They load lazily, except the hero's poster. A photo
or a video has a Hairline border and a 6px radius; the pipeline diagram draws its own panels
and has neither. The diagram is an SVG file shown as an image
inside a box that scrolls sideways on a narrow screen. The box is focusable and named, and the
image has a minimum width so its labels stay readable.

A stream is a thumbnail of a larger file: `<id>.webp` is 640 pixels
wide for the page and `<id>-full.webp` is 1024 pixels at quality 92 for the picture viewer. The
thumbnail is a button named "Open full size", with a small expand chip in its corner that shows
on hover and focus, and always on a screen that cannot hover.

Color on the page is the media's own: the depth, flow and alpha streams, the videos and the
diagram.

### Pipeline figures

The Pipeline section shows three SVGs from `public/diagrams/` before the Stage A and Stage B
text. In order, they are the pipeline overview (`pipeline.svg`, capped at 46rem), the isometric
bokeh concept (`layered-bokeh.svg`, 60rem), and the real-frame bokeh example (`layers.svg`,
56rem). Each image is centered, with a 45rem minimum width inside its own scroll box. The two
bokeh figures have captions, and all three open in the same picture viewer group. The scroll box
clips anything drawn outside it, so a figure's focus ring is an outline inside its edge.

The concept figure comes from `docs/diagrams/layered-bokeh.svg`. It shows three whole layers
in far-to-near order and how a sharp edge shows through a blurred object in front. The site
version embeds Geist and Geist Mono subsets and uses labels of at least 11 pixels in its
960-pixel viewBox.

The overview and real-frame example use the diagram-design skill's editorial style. They use
Paper White, Hairline panels, Geist for names, Geist Mono for technical labels, and Spectral
Red for the focus and the layered renderer's path. Connectors are right-angled, with labels on
masks that clear the lines. The page is light only, so the figures have no dark variant.

The pictures in the overview and real-frame example are renders from the night scene's frame
60, embedded as WebP data URIs. Geist is subset into the SVGs so each file loads in a single
request and stays under about 220 KB. The viewBoxes are cropped to the painted edge. The
real-frame bokeh figure shows a detail because at the renderer's strength 16 the blur of a
whole frame shown at that size is about a pixel. Its numbers are measured, and its blurred
layers come from the layered renderer's own functions. The sources for these two figures are
in `docs/attachments/project-site/`, which git ignores.

### Before and after divider

Two videos lie over each other, sharp underneath and bokeh above, clipped at a vertical
divider, with a small white "Sharp" label top left and "Bokeh" top right. The divider is a 4px
white line with a faint dark edge so it shows on a light and a dark frame. The handle is a
36px white circle with two arrows, inside a 44px hit area, and carries `role="slider"`. The
compare video is the one place it is used.

- The divider follows the pointer with no easing, and a drag started anywhere on the frame
  keeps working outside it. `touch-action: pan-y` leaves a vertical swipe to the page, and a
  touch moves nothing until it moves sideways or lifts, so a tap sets the divider where it
  lands.
- Left and Right move 2 percent, Shift with an arrow or Page Up and Page Down 10 percent, Home
  and End go to the ends. Keyboard steps are instant. The focus ring shows on the circle.
- It starts at 50 percent and keeps its box from the video's width and height.

### Looping video

The hero clip is a generated scene in one 1440 by 720 file: a boy and a woman holding
grapefruit halves over a meadow at sunset, a dark-haired woman in front, sharp on the left half
and with bokeh on the right half, each half 720 pixels square. It is muted, loops, and has a
poster. It carries the browser's own controls: a plain native `video` in a bordered, rounded
box, with no bar or Play button of ours. It fetches nothing until the window has loaded and
the clip is within half a screen of the viewport, and plays only while a tenth of it shows.
A pause the visitor makes with the native control wins until the page is left, and so does a
Play pressed where the page had not started the clip, which is what keeps it from restarting
as they scroll. Under reduced motion it stays on the poster until the visitor presses the
native Play. "Sharp" and "Bokeh" chips sit top left and top right, the same as the divider's;
they belong to the page's box, so the browser's own fullscreen does not show them.

### Film

The film sits inside the Abstract section, below its paragraphs, in the 68rem container, with
no caption and no transcript. It holds the project's own demo video with its voice-over. It is
a native `video` with the browser's controls, in the same bordered, rounded box as the hero
clip. The file is 22 MB, so nothing of it is requested until the visitor presses Play: the
video has `preload="none"` with a poster, a frame of the app with its six streams rather than
the title card. The video carries an accessible name that says what the film is.

### Video controls

The hero clip and the film use the browser's own controls, which a visitor already knows, and
nothing of ours. Only the compare video draws a bar, because two videos stacked under a divider
cannot use them. The bar looks like a native player's: a full-width scrim fading from
transparent to black at 70 percent up from the frame's bottom edge, with white icons and
white time in Geist Mono on it, no chip, and a thin white scrubber on a translucent white
track. The scrim reaches above the bar's controls but takes no press, so the divider can be
dragged under it. It holds a play and pause button, the current time, a scrubber, the length
and a fullscreen button. A button is 36px with a 44px hit area, and each control is named for
what it controls, as in "Pause the comparison" and "Seek the comparison".

- While the clip plays the bar fades out after 2.5 seconds without a pointer move or a key,
  and comes back on any of them, on focus, and while the pointer is over it. A paused clip
  always shows it.
- Space or K plays and pauses, Left and Right seek a twentieth of the length, never less than
  one frame, three times that with Shift, and F goes to fullscreen. They work anywhere inside
  the player, except that Left and Right on the divider move the divider.
- The time reads `1.4s`, where whole seconds say too little. The scrubber's value text says
  the same in words.
- Fullscreen puts the frame on an Obsidian ground with square corners. A browser without the
  Fullscreen API, an iPhone, gets no fullscreen button, since it can only take one video.

### Compare video

The Compare section is one large video: the sharp clip underneath and the bokeh clip above it,
clipped at the divider, so the divider and labels above apply. Under it a row of three buttons
chooses the sequence, Fireworks, Sea and Blossom, the chosen one filled in Obsidian and
`aria-pressed`, the others outlined, all real buttons a keyboard reaches. A press remounts the
video on the other clip, so only the chosen clip is fetched and the divider is back at the
middle. The three sequences are 1024 pixels square, 80 frames at 24 per second.

The two files share one clock. The sharp one leads, and the other is set to its time whenever
it drifts by more than a frame and a half while they play, checked every video frame where the
browser offers `requestVideoFrameCallback` and on `timeupdate` where it does not. When they
pause, both are seeked to the middle of the frame the clock has reached, after both are paused
(Chrome skips a seek to the time a paused video already has), and a seek of the paused clock
takes the other along. Without it the pair stops up to a frame apart and a thing in the picture
changes size as the divider crosses it. Both files and their posters are requested only within
half a screen of the section, and the clip follows the hero clip's rules for playing: it starts
by itself while visible, and never does under reduced motion.

### Picture viewer

A picture opens in a modal `dialog` that fills the window. It is the one dark surface on the
page: an Obsidian stage with Paper White controls, because a frame is judged against a neutral
dark ground and nothing around it should compete. The dialog is opaque, so the page does not
show through, and the page behind it does not scroll.

- The top bar has the position as "2 / 6" at the left, then zoom out, the zoom as "N×", zoom in,
  and a Close button, in Geist Mono and plain icons with no fills. The caption sits at the
  bottom, centered. Previous and next buttons float at the sides.
- The picture opens fitted. Zoom is relative to the fitted picture, in steps of 2 up to 16.
  The wheel and a pinch zoom about the pointer, drag pans, and a double click or double tap
  toggles between the fitted picture and 3 times. At 3 times and above the picture is drawn
  with hard pixels, so a person can see what a pixel holds. Zoom and pan stay when the visitor
  pages to the next picture.
- Left and Right page, `+`, `-` and `0` zoom and fit, Escape closes. A swipe pages a picture
  that is fitted, and a tap beside the picture closes the viewer. The first and last pictures
  do not wrap: the button at an end is dimmed and carries `aria-disabled` instead of
  `disabled`, so keyboard focus does not jump away from it.
- Focus goes to Close when the viewer opens, Tab and Shift Tab stay inside it, and focus
  returns to the thumbnail that opened it when it closes. A group's pictures page in document
  order, and the position and caption are announced as the picture changes.
- A group is the stream grid or the three Pipeline figures. A stream shows its thumbnail while
  the large file loads, a Pipeline figure opens the same file the page shows, and the neighbors
  are fetched in advance.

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
