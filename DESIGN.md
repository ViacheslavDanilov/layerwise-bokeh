# Vercel: Style Reference

The demo uses a light monochrome interface so the video streams carry the color.
This is the subset of the Vercel reference used by `globals.css` and `layout.tsx`.
The frontend defines the semantic tokens and loads Geist from the `geist` package's font file.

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
demo extension. Color in the depth, alpha, and flow legends represents data. The project page's
two institution logos are the one other color: their institutions' own reds, which are not
tokens (see **Institution logos**).

## Tokens: Typography

The site uses two families and no more: Geist Sans carries all text, identifiers, counters and
metadata, and Newsreader carries the project page's title, subtitle, section names, dataset
numbers and the footer's name. `layout.tsx` loads Geist Sans with `next/font/local`, preloaded and with `font-display: block`,
so the text is not shown in a stand-in that then changes shape, and exposes its font variable.
When the file is there at the first layout, as it is on a reload with a cached file, the page
has one layout. On a slow cold load the invisible text is still laid out with the fallback's
glyph widths, so the paragraphs rewrap once when the file arrives and the sections below move
by up to a few dozen pixels, below the first screen.

### Geist Sans

Use normal tracking at body sizes and tight tracking for headings.
The CSS heading rule uses `-0.02em`. The demo uses compact text from 12 to 18px, with regular
body text and medium weight for headings and controls.

Identifiers, counters, times and the BibTeX are Geist Sans too, at 12px for metadata. Numbers
that change, such as the frame counter and the video time, use tabular figures
(`tabular-nums`), so their width stays steady during playback. There is no monospaced face.

### Newsreader

The one extension to the reference: a serif display face for the headings of the project
page at `/`, and nowhere else. See **Project page** below.

## Tokens: Spacing & Shapes

The interface uses a compact spacing scale based on 4px increments.
Smaller control gaps use 6px, 8px, and 12px. The page uses 24px padding and gaps, while the
viewer uses 16px gaps. On wide screens, the parameter sidebar is 256px wide.

### Border Radius

Buttons, cards, inputs, and select triggers use a 6px radius. The project page's action
buttons, the navigation pill and the Compare section's two rows of tabs, each with its sliding
background, are fully rounded: they are the only pills.
The frontend maps both its medium and large radius tokens to 6px.
Slider tracks and thumbs use fully rounded shapes.

### Borders

Use 1px Hairline borders to separate controls, panes, and the header.
The reference's `.hairline` treatment combines an inset black ring at 8% opacity with an
outer ring in the canvas color. Depth comes from tonal contrast and borders.

## Components

### Filled Black Button

The Generate action uses an Obsidian fill with white text and a 6px radius.
Disabled controls reduce opacity. Keyboard focus remains visible through the focus ring. In forced colors the ring is gone, so a
control that hides the browser's outline (the Home controls and the demo's legends) uses
`focus-visible:outline-hidden`, which draws one there, never `outline-none`; the shadcn controls
mark focus with their border, which forced colors keep. The chosen tab and the current page link
are filled with the system highlight, and their label is drawn in its text color with forced
color adjustment off, since forced colors would put a backplate behind it.

### Outline and Ghost Buttons

Playback, Zoom out, Zoom in, Download and Add pane use outline buttons. The zoom factor between
the zoom buttons, pane actions and the sidebar toggle use ghost buttons. Muted hover
backgrounds show interaction without adding decorative color.

### Action Buttons

The project page's link buttons, Demo, Paper, Code and Dataset, which stand in the hero
and nowhere else, and the BibTeX's Copy button are one component, `ui/action-button.tsx`, adapted from
21st.dev's glossy slider call button without its gloss, color or shadow. A button is a fully
rounded pill, 44px tall, with a 1px border, 14px medium text, 20px of padding at its right and
a 36px circle at its left that holds a 16px right arrow, the same on every button, including
the ones that open a new tab. Every action button, Demo included, is a Pure White pill with
a Hairline border and an Obsidian circle; there is no filled variant, so no button is darker
than the others.

With the pointer over a button or the keyboard on it, the circle grows over 300ms to fill the
pill, the arrow leaves at the right, the button's own icon comes in from the left and the
label changes to the other tone, so it stays legible. The icons are Play for Demo, CodeXml
for Code (lucide has no brand marks), Database for Dataset, FileText for Paper, and Copy for
Copy, which becomes Check once the BibTeX is copied. Only CSS does this: there is no state and
no script, and `hover` applies only where a pointer can hover. A press dips the button's
opacity to 0.8 and moves nothing. With reduced motion every change is instant. The focus ring
is the 3px Obsidian ring at half opacity, and nothing around the buttons clips it. The Compare
section's tabs are not one of these: they choose, as a set, and are drawn like the navigation
pill (see **Compare video**).

A link that has no address yet keeps its place in the hero's row as a placeholder, the Paper
button until the paper has one. It is the same pill, 44px tall, with the same FileText icon at
16px, but muted: the border is a Hairline, the label is Stone, and the circle at its left is a
Hairline fill with a Stone icon instead of an Obsidian circle with an arrow, so it reads as
inactive while the Obsidian look stays for the live buttons. After the label comes a "Soon"
tag, a small Hairline chip with 12px Stone text. Nothing moves on it: no hover, focus or press
change, and the cursor stays an arrow. It is not a link but a disabled `button`, so it is not in
the tab order; a screen reader says "Paper" and its description, "Coming soon", and skips the
tag. The JSON-LD lists only the links that have an address, and once the Paper link has one it
becomes a normal button with no other edit.

Every enabled button on both pages, and every option of a radio group, shows the pointer
cursor: a rule in the base layer of `globals.css` sets it, since Tailwind 4 leaves a button's
cursor as the arrow. A disabled button keeps its own cursor, and a utility on an element, such
as the progress cursor of a busy download, overrides the rule.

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

One header serves both pages. The root layout renders it once, above the page, so it is the
same element on both and stays mounted when a visitor moves between them. The LayerWise home
link sits at the left in 18px medium Geist, after the project's mark, the hexagon in a circle
of `icon.svg`, drawn inline at 24px in the text color. The navigation pill sits at the far
right. The single row has the same height (62px with a mouse, 70px where the pointer is
coarse, plus its rule), 24px horizontal padding, and Hairline bottom border on both pages.
Nothing page-specific sits in it.

The pill is a fully rounded container in Pure White with a 1px Hairline border, 4px of
padding and no shadow, adapted from 21st.dev's bottom nav bar. It holds two links, Project with
the BookOpen icon and Demo with the Play icon, the same as the Demo button, both at 16px, in
two columns of equal width. Both labels are always visible, so the pill's width and place are the same on both
pages. A Hairline, fully rounded background sits behind the current link and slides to the
other on a spring (stiffness 300, damping 26), a shared layout element of framer-motion. The
pill has no entrance, so a reload shows it still; with reduced motion the background moves at
once. The server render already puts the background behind the current page, so it does not
flash on load. The current link is
Obsidian, the other is Stone and turns Obsidian on hover, all in medium-weight Geist. Each link
is 36px tall, and 44px where the pointer is coarse, so a touch screen keeps its
44px target and a mouse keeps the header low. An Obsidian outline sits outside a link on
keyboard focus. The links are navigation, not tabs, and the current one carries
`aria-current="page"`. The labels show from 360px up and are visually hidden below it, where
the icons stay and the links keep their names.
The root keeps a stable scrollbar gutter (`scrollbar-gutter: stable`), so the header does not
move: without it, where scrollbars take space (a classic scrollbar, not a macOS overlay one),
the page that scrolls would draw the header one scrollbar width to the left of the page that
does not. The price is paid in the Demo, whose work area is that much narrower where scrollbars
take space (15px in Chromium, nothing with an overlay scrollbar).

The Demo has no toolbar. Its work area starts 16px below the header, with the same 24px of
horizontal padding, and every pixel above the panes costs pane size, because the viewer sizes
them from the window's height. The parameters toggle, a 28px ghost icon, sits in the top
corner of the parameters column, level with the first label, so it adds no row. It is there
from 1024px up. Folded, the column becomes a rail as wide as the toggle and the panes take the
rest. The page names no library above the panes: the picker shows the depth estimator, and
the sequence on screen names its own. The Demo's `h1` ("LayerWise demo") is visually hidden.

A parameter sidebar sits beside the viewer on wide screens and above it on narrow screens.
The sidebar can collapse when it sits beside the panes.
The viewer arranges panes to fit the available space, and playback controls stay at the
bottom of the viewport.

## Project page

The page at `/` is read, not operated, so it gets an editorial layer on top of the tokens
above. The tokens do not change: the same light canvas, Hairline rules, 6px radius and
monochrome text. What is added is below, and none of it reaches the demo.

### Serif headings

Headings on the project page use Newsreader, regular weight, with its optical-size axis,
self-hosted from `@fontsource-variable/newsreader`: its Latin file with the optical-size axis,
loaded by `next/font/local` in `src/app/page.tsx` and nowhere else, so the demo never draws with
the face (the router's prefetch of Home from the header links can still fetch the file on `/demo`). The file is preloaded and the headings wait for it (`font-display: block`) instead
of showing in a stand-in serif and changing shape when it arrives; a fallback sized to match
keeps the layout from moving. The subtitle under the title is Newsreader too. `globals.css`
exposes it as `--font-display`, which makes the `font-display` utility.

- The `h1` sets the project's name in roman at 56px, 88px from 640px up, and the rest of the
  title under it in roman at 22px, 28px from 640px up.
- Each section's `h2` is 32px, 40px from 640px up, centered, with tracking of `-0.01em`.
- A subsection's `h3` (Image quality and Speed, in Results) is 28px, 32px from 640px up,
  centered, with tracking of `-0.01em`, 24px of space under it and 64px above it, 80px from
  640px up, unless it follows the section's lead-in directly, as Image quality does.
- The four dataset numbers are serif at 44 to 60px.
- The footer's name, LayerWise, is serif at 24px, regular weight, and not a heading. The same
  name is set again at the foot of the page, as wide as the container, as decoration (see
  **Footer**).
- Everything else stays Geist: body text, captions, buttons, tables and the BibTeX. A serif
  heading is regular weight, never bold.

### Widths and rhythm

- The reading column is 42rem. The abstract, the intros, the layer-wise bokeh explanation, the
  results' notes and the dataset text sit in it, justified (see **Justified text**), under centered headings. The citation
  and the table captions sit in it left aligned.
- The stream grid fills a 68rem container with 24px of padding. The film, the Pipeline figures,
  and the compare video sit centered in it at their own widths. The film is capped at 46rem
  and the compare video at 44rem. The two result tables sit in the reading column, where they
  are short enough to scan.
- A section is a hairline across the container with 64px of space above and below, 96px from
  640px up. Spacing separates; there are no cards and no shadows, and nothing sits inside a
  bordered box except a figure and the BibTeX.
- The hero is centered. Its order is title, authors with superscript affiliation numbers,
  affiliations, the institution logos (see **Institution logos**), and the action buttons (see
  **Action Buttons**), all alike. It has 40px of vertical padding, or 56px from 640px up. An
  affiliation is printed as its name, then its city and country, such as "Huawei (Nice, France)".
- The page runs in this order: the hero, Abstract (with the film), Pipeline, Layer-wise bokeh,
  Streams, Compare, Results, Dataset, Cite, and the footer.

### Institution logos

The hero shows the two institutions' marks in one row, centered under the affiliations list and
above the link buttons: Pompeu Fabra University first, Huawei second, in the list's order. They
are an acknowledgment, and the one deliberate exception to the monochrome page. Each is drawn in
its institution's own colors, UPF's red emblem with its name and Huawei's red flower with its
near-black wordmark, and is never turned gray, tinted or set in a token. Next to the media they are the
only color on the page.

- **Files and data.** `public/logos/upf.svg` and `huawei.svg`, each trimmed to the mark's own
  bounds with no padding. UPF's file is the institution's horizontal logo, the "upf." square with
  its name beside it, traced from a 5118px original into one path. `AFFILIATIONS` in `site.ts` holds each file, its size and the height
  it is shown at, so the page does not type the row.
- **Size.** UPF is 40px tall (116px wide) and Huawei 35px (113px wide), at every width. The heights
  differ so the two weigh the same to the eye. UPF's logo is a square outline with three lines of
  text, and its ink fills 19% of its box, while Huawei's single line fills 29% of its own, so equal
  inked area would make UPF 1.3 times taller than Huawei. The owner compared three pairs on the
  page, from 36 and 32px to 43 and 38px, and chose 40 and 35px: the thin strokes and dark text of
  UPF read heavier than their area, so the ratio is 1.14, and at 40px the italic "Barcelona" stays
  legible. Compare candidates on the page when a file is replaced.
  The marks are 40px apart and centered on one line, which has room down to 320px (it needs
  about 270px, and a 320px screen has 272px), so the row never wraps. It has 24px of space above, so it reads with the affiliations
  it shows, and 32px below, the buttons' own space.
- **Not links, no motion.** Each is an `img` with the institution's name as its alt text, not a
  link and not in the tab order, with no hover, no entrance and no animation. The affiliations
  list stays as it was and is still the text for the institutions. The files' size is in the
  markup, so the row's box is reserved and nothing shifts when they arrive.
- **Forced colors.** The row is hidden: the files keep their own colors, and Huawei's near-black
  wordmark would vanish on a dark forced-colors canvas. The list names the same institutions.

### Links

An external link, the hero's Paper button once it has an address and its Code and Dataset
buttons, and the footer's links of the same names, opens in a new tab with
`rel="noopener noreferrer"`, and carries a visually hidden "(opens in a new tab)" in its name.
The Demo button and the footer's Demo are internal links and stay in the same tab, as do the
footer's `#` links to the sections.

### Footer

The footer closes the page at `/`; the demo has none. It is the last block of the page's
rhythm: it opens with a Hairline across the 68rem container, as each section does, so its edges
are the sections' edges, and it has no card, no fill and no motion. The Hairline has 48px of
space under it, 64px from 640px up.

- **Name and line.** The name, LayerWise, in Newsreader at 24px, regular weight and not a
  heading, with the title's subtitle under it in 14px Stone, the page's own words and not a new
  claim, in two balanced lines about 20rem wide. From 768px up it holds the left five of twelve
  columns and the links the right six; below that it sits above the links.
- **Link columns.** Two, side by side at every width, each with its title in Geist at 14px,
  medium weight, Obsidian, and its links under it in 14px Stone, which turn Obsidian and gain an
  underline on hover. **Project** jumps to Pipeline, Streams, Compare, Results and Dataset
  by `#id`, in the same tab (the Abstract, the layer-wise bokeh explanation and Cite, which is the section above the
  footer, are left out; each
  `Section` carries its id on the `section` itself). **Resources** is the hero's links, Demo,
  Paper, Code and Dataset, in its order and with its targets, external ones in a new tab with the
  hidden "(opens in a new tab)". Dataset is in both: the first goes to the section, the second
  to Hugging Face. A link with no address, Paper until the paper has one, is Stone with the hero's
  "Soon" tag, `role="link"` and `aria-disabled="true"`, described by a hidden "Coming soon" as
  the hero's button is, with no address and not in the tab order; giving it an address in `site.ts` makes it a normal link
  with no other edit.
- **Phones.** The columns stay plain and side by side down to 360px: nine short links fit in two
  columns. Folding each into a disclosure with a plus was tried: it saves about 110px, puts every
  link behind a tap, hides the "Soon" entry, and an opened column is a tinted block, which the
  page's no-fill rule does not have. Where the pointer is coarse a link is 44px tall and as wide as its column, and a mouse
  gets 32px.
- **Copyright line.** "© 2026 LayerWise" in 14px Stone with tabular figures. From 768px it sits
  at the foot of the left column, level with the last link of the longer column, so the footer
  has no row of its own for it; on a phone it comes under the columns. The footer has no status
  line, no email and no credit link.
- **The big name.** LayerWise again, in Newsreader at regular weight with the optical-size axis
  on automatic, the hero's cut, at -0.03em tracking and line height 1. Its size is set from the
  container's width in container query units, so the word's ink meets both edges of the content
  at every width from 360 to 1920px (1040px wide from 1088px up); `WORDMARK_EM` in
  `wordmark-footer.tsx` is the word's ink width in em and needs measuring again for another name,
  weight or tracking. A gradient of Obsidian at 22% at the top fading to nothing at 95% of the
  height is drawn through the letters with `background-clip: text`, so on the canvas the capitals
  read as light gray and the baseline almost vanishes. It is decoration: `aria-hidden`, no pointer events,
  not selectable, never animated. In forced colors it is hidden, because a clipped gradient there
  draws as a solid block or not at all. The page ends under it.
- **Not in the footer.** The affiliations are in the hero and the license sentence is in the
  Dataset section (`DATASET.noncommercial`, which `DATASET.release` starts with), so the footer
  repeats neither.
- **Focus.** A link takes the 2px Obsidian ring the other Home controls use and
  `focus-visible:outline-hidden`, so forced colors draw an outline.

### Justified text

Body text is justified and hyphenated (`sm:text-justify hyphens-auto`, with `<html lang="en">` so
the browser has a dictionary), as on the author's personal site, from 640 px up: the abstract, the
pipeline's two stage texts and layer-wise bokeh explanation, the streams, compare and dataset
paragraphs, the results' lead-ins and notes and the captions under the two bokeh figures. Below
640 px the column is too narrow, justification opens gaps of three or four spaces, and the same
texts are left aligned. Section titles and one-line hints and labels are centered. The stream
captions and table captions stay left aligned.

### Motion

A page has no entrance: it is simply there, so moving between Demo and Project never replays an
animation. The header's navigation pill has no entrance either; its current-page background and the Compare tabs' chosen-option background
slide on one spring (see **Layout**), and the action buttons fill over 300ms; none of them
moves under reduced motion. The compare video plays by itself while it
is on screen, stays paused until asked under reduced motion, and can always be stopped. The
picture viewer opens with a 150ms fade, and its zoom
buttons ease over 200ms; under reduced motion both are instant. Dragging, the wheel and a pinch
never ease, so the picture stays under the pointer.

### Figures

Images are plain `img` elements with their width and height, so the box is reserved before the
file arrives and the page does not shift. Figure images load lazily. A photo
or a video has a Hairline border and a 6px radius; the pipeline diagram draws its own panels
and has neither. The diagram is an SVG file shown as an image that fits the column at every
width, a phone's included: a figure never scrolls sideways. Its small labels are read in the
picture viewer, which a tap opens and a pinch zooms; below 768px a line under the figure says
so ("Tap a figure to open it and zoom in."). The viewer's caption under the picture is short for the Pipeline diagram (its
long description stays the image's alt text) and never takes more than a quarter of the screen's
height, so a phone's picture keeps its room.

A stream is one 2048-pixel WebP, `<id>.webp` (such as `all-in-focus.webp` and
`optical-flow.webp`, the stream's name with hyphens), like the 2048-pixel clips of Compare. The
page shows it at the width of its cell and the picture viewer opens the same file. The
picture is a button named "Open full size", with a small expand chip in its corner that shows
on hover and focus, and always on a screen that cannot hover.

Color on the page is the media's own: the depth, flow and alpha streams, the videos and the
diagram. The one exception is the two institution logos in the hero, which carry their
institutions' red (see **Institution logos**).

### Pipeline figures

The Pipeline section opens with the Stage A and Stage B paragraphs, which sit in the one text
column like every other paragraph on the page, and then shows the overview (`pipeline.svg`, capped at 46rem). A section never
opens on a picture or a video: its first block is text, as in Abstract, Layer-wise bokeh,
Streams, Compare, Results and Cite; Dataset opens on its four numbers. "Layer-wise bokeh" is
a section of its own, with an `h2` like the others, because the Pipeline has no subsection to
pair it with: it holds a paragraph and the captioned concept figure (`layered-bokeh.svg`,
60rem, 960px, one unit to one pixel, centered, with a click-to-zoom viewer for its small labels). The captioned
real-frame example (`layers.svg`, 56rem) sits in a collapsed appendix labeled "The same on
real frames". Its summary is small and muted, with a chevron that turns when opened.

Each image is centered and fits the column. All three belong to the same picture viewer group,
and the real-frame figure joins its paging order when the appendix is open.

The concept figure comes from `docs/diagrams/layered-bokeh.svg`. It shows three whole layers
in far-to-near order and how a sharp edge shows through a blurred object in front. The site
version embeds Geist subsets and uses labels of at least 11 pixels in its
960-pixel viewBox. Its formula is set as mathematics in Newsreader, the variables italic and
the operators upright, so the figure uses the page's two faces and no other.

The overview and real-frame example use the diagram-design skill's editorial style. They use
Paper White, Hairline panels, Geist for names and labels, and Spectral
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
divider, with a small white "Sharp" label top left and "Bokeh" top right, followed in Stone by
"strength 16" or the strength of the clip on show. The divider is a 4px
white line with a faint dark edge so it shows on a light and a dark frame. The handle is a
36px white circle with two arrows, inside a 44px hit area, and carries `role="slider"`. The
compare video is the one place it is used.

- The divider follows the pointer with no easing, and a drag started anywhere on the frame
  keeps working outside it. `touch-action: pan-y` leaves a vertical swipe to the page, and a
  touch moves nothing until it moves sideways or lifts, so a tap sets the divider where it
  lands. Zoomed in, a drag on the frame moves the picture instead and the divider is taken by
  its handle and a strip along its line (see **Compare zoom**).
- Left and Right move 2 percent, Shift with an arrow or Page Up and Page Down 10 percent, Home
  and End go to the ends. Keyboard steps are instant. The focus ring shows on the circle.
- It starts at 50 percent and keeps its box from the video's width and height.

### Film

The film sits inside the Abstract section, below its paragraphs, centered at up to 46rem
(736px) and filling the available width on narrow screens. It holds the project's demo video
with its voice-over and has no caption or transcript. It is a native `video` with the
browser's controls in a bordered, rounded box. The 22 MB file uses `preload="none"`, so the
visitor sees a poster of the app with its six streams until pressing Play. The video carries
an accessible name that says what the film is.

### Video controls

The film uses the browser's own controls. The compare video draws one control bar for both
clips under the divider. The bar looks like a native player's: a full-width scrim fading from
transparent to black at 70 percent up from the frame's bottom edge, with white icons and
white time in Geist on it, no chip, and a thin white scrubber on a translucent white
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
clipped at the divider, so the divider and labels above apply. Under it are two rows of tabs, one under the other and centered, 12px apart.
Neither has a visible caption: the options say what they are, and each row is a radio group
named for a screen reader, "Sequence" and "Bokeh strength".

Each row is drawn like the navigation pill: a fully rounded container in Pure White with a
1px Hairline border, 2px of padding and no shadow, holding options of equal width. The chosen
option is white medium-weight Geist over an Obsidian, fully rounded background, and the others are
Stone, turning Obsidian on hover. The background slides to the option that is chosen next
on the navigation's spring (stiffness 300, damping 26), a shared layout element of
framer-motion with a layout id of its own for each row. The chosen option draws it itself, so the
server render already has it and the pill is the same before the motion chunk arrives and
without script. With reduced motion it moves at once. The motion library is loaded after the
page, as the navigation loads it, so the Demo's first load does not carry it. An option is 44px
tall and at least 56px wide, with 8px of padding at its sides and 12px text, and a row fills
the width up to 22rem. From 640px up a row is as wide as its options, with 20px of padding and
14px text. Each row is 50px tall with its padding and border. Both rows
fit a 360px screen with the five sequences and the five strengths, the longest label,
"Fireworks", inside its option. The keyboard works a row as a radio group: the chosen option is the one tab
stop, the arrows move to the next or previous option and choose it, wrapping round, and Home
and End go to the ends.

The first row chooses the sequence, Fireworks, Street, Canopy, Skyline and Blossom. A choice remounts the video
on the other clip, so only the chosen clip is fetched and the divider is back at the middle.
The five sequences are 2048 pixels square, 80 frames at 24 per second; their posters are 1024.

The second row chooses how strong the bokeh is: 4, 8, 16, 24 or 32, opening on 16. A choice keeps
the video: it does not remount, the divider stays, and the time and the play or pause state
are kept. The bokeh clip of the new strength is fetched in a second, hidden video while the
old one stays on screen, and only that one clip is requested, never the other strengths. Both
videos stop together on one frame meanwhile (a playing pair resumes when the new clip is
ready), and when it is on the clock's frame it takes the old one's place, the pair is seeked to
one time, and it plays on if it was playing, so a pause stays a pause. The "strength" next to
the Bokeh tag changes with the clip on screen.

The two files share one clock. The sharp one leads, and the other is set to its time whenever
it drifts by more than a frame and a half while they play, checked every video frame where the
browser offers `requestVideoFrameCallback` and on `timeupdate` where it does not. When they
pause, both are seeked to the middle of the frame the clock has reached, after both are paused
(Chrome skips a seek to the time a paused video already has), and a seek of the paused clock
takes the other along. Without it the pair stops up to a frame apart and a thing in the picture
changes size as the divider crosses it. Both files and their posters are requested only within
half a screen of the section after the page loads. The clip starts by itself while visible
unless the visitor has paused it or asked for reduced motion.

### Compare zoom

The compare frame zooms from 1× to 4× so fine detail can be inspected. Both clips and both
posters are one picture under one scale and shift, so the divider cuts the same point of the
scene on each side. The divider, its handle, the labels, the control bar and the zoom control
are not scaled: the divider stays at its screen column and clips the zoomed layers there, and
its drag works at every zoom. The picture never leaves the frame uncovered, and at 1× it is
the unzoomed picture, with no transform.

The control is a small chip in the frame's bottom right corner, 8px from the right side and above
the control bar, so it covers neither the labels nor the bar. It is fully rounded, Obsidian at
55 percent over a light blur so it reads on a bright and on a dark frame, with 2px of padding and
no border or shadow. It holds round buttons 28px across with white 14px icons, zoom out and zoom
in, and it is quiet: it rests at 60 percent opacity and is whole while the pointer is over the
frame or focus is inside it. A level sits at the right in 11px Geist, in a slot of one fixed
width (38px), so the chip and its two buttons never move or change size as the zoom changes: a
press on a button never shifts it from under the pointer. Zoomed, the level is a button that
takes the frame back to the whole ("2.8×"). At 1× it is plain text, not a button, so the
keyboard has no dead stop. Both are 80 percent white. A button
at its limit is `aria-disabled` at 40 percent, not `disabled`, so the focus stays where it was,
and when the reset button goes the focus it had moves to zoom in. The group is `role="group"`
named "Zoom", each button has an `aria-label` ("Zoom out", "Zoom in", "Show the whole frame,
zoom now 2.8×"), and the group's `title` lists the gestures. A polite live region in the frame
says "Zoom 2.8×" once the zoom has rested for 300ms, so a pinch is one announcement, and "Zoom
1×, the whole frame" on the way back. The focus ring is 2px of white on the button, forced
colors draw an outline for it and a border for the chip, and the chip is whole there.

The 44px touch target is by hit area, not by looks. On a coarse pointer an invisible 44px box
is centered on each 28px button and the gap widens to 16px so no two targets overlap; the chip
is then 130px wide at every zoom. With a mouse the target is the button
itself and the chip is 98px wide.

- **Mouse.** Ctrl or Cmd with the wheel zooms about the pointer, and so does a trackpad's
  pinch, which the browser reports as that wheel (Safari's own gesture events are handled the
  same way). The plain wheel is never taken: it scrolls the page, zoomed or not. Zoomed in, a
  drag on the picture moves it, with a grab and a grabbing cursor, and the picture follows the
  hand with no easing. A double click goes between 1× and 2.5× about the pointer.
- **Touch.** Two fingers pinch about their midpoint, and the second finger takes over from a
  divider drag that the first had begun. One finger drags the picture, only while zoomed:
  `touch-action` is `pan-y` at 1× so a swipe still scrolls the page, and `none` when zoomed. A
  double tap goes between 1× and 2.5× like a double click.
- **Keys.** `+` or `=` zooms in and `-` or `_` zooms out, a factor of the square root of 2 a
  step, so four steps from 1× to 4×, and `0` shows the whole frame, from anywhere in the frame.
  The browser's own zoom keys, with Ctrl, Cmd or Alt, are left alone. The arrows keep their
  meanings: on the divider's handle they move the divider at any zoom, elsewhere in the player
  they seek, and they move the picture only with a zoom button focused while zoomed, by 10 percent
  of the frame, 30 with Shift. At 1× they are not the zoom's at all.
- **Motion.** A button, a key or a double tap eases the change in 180ms with `cubic-bezier(0.23, 1, 0.32, 1)`
  on the transform alone. A drag, a pinch and the wheel follow the hand at once, and with reduced
  motion every change is instant. The transform is `translate3d()` and `scale()` from the top
  left corner of a wrapper that holds a layer's poster and its videos, so the strength swap
  does not know of it, and `will-change: transform` is set only while the picture moves and for
  300ms after.
- **Reset.** A change of the bokeh strength keeps the zoom and the part in view, since only the
  clip on top is swapped. A new sequence, which remounts the video, and entering or leaving
  fullscreen, which changes the frame's size and shape, take it back to 1×.

### Picture viewer

A picture opens in a modal `dialog` that fills the window. It is the one dark surface on the
page: an Obsidian stage with Paper White controls, because a frame is judged against a neutral
dark ground and nothing around it should compete. The dialog is opaque, so the page does not
show through, and the page behind it does not scroll.

- The top bar has the position as "2 / 6" at the left, then zoom out, the zoom as "N×", zoom in,
  and a Close button, in Geist and plain icons with no fills. The caption sits at the
  bottom, centered. Previous and next buttons float at the sides.
- The picture opens fitted. Zoom is relative to the fitted picture, in steps of 2 up to 16.
  The wheel and a pinch zoom about the pointer, drag pans, and a double click or double tap
  toggles between the fitted picture and the picture's own pixels, or 3 times if that is more
  (a 2048-pixel stream is 3 to 6 times its fitted size on most screens). At 3 times and above
  the picture is drawn with hard pixels, so a person can see what a pixel holds. Zoom and pan stay when the visitor
  pages to the next picture.
- Left and Right page, `+`, `-` and `0` zoom and fit, Escape closes, wherever in the dialog the
  last click landed (the keys are handled on the dialog). A swipe pages a picture
  that is fitted, and a tap beside the picture closes the viewer. The first and last pictures
  do not wrap: the button at an end is dimmed and carries `aria-disabled` instead of
  `disabled`, so keyboard focus does not jump away from it.
- Focus goes to Close when the viewer opens, Tab and Shift Tab stay inside it, and focus
  returns to the thumbnail that opened it when it closes. A group's pictures page in document
  order, and the position and caption are announced as the picture changes.
- A group is the stream grid or the Pipeline figures visible when the viewer opens. Every picture opens
  the same file the page shows, so nothing is fetched when the viewer opens, and the neighbors
  are fetched in advance.

### Tables

A results table is a real `table` with a `caption` above it, column headers with `scope`, and
rows grouped by what the method is given. Numbers are right aligned with tabular figures. A cell with no value, a width a method was not
run at, is an en dash, which a screen reader hears as "no value". Our
row is bold and has a small dot before its name: the mark is not a color. The row is named
"LayerWise", the page's own name, so a screen reader needs no extra mark. On a narrow screen a table scrolls sideways inside a focusable,
named box.

## Do's and Don'ts

Keep interface text and surfaces on the monochrome scale.
Reserve color for data legends, the demo's error treatment and the project page's two
institution logos.
Use Geist Sans for all reading, identifiers and counters. Use the serif, Newsreader, only for
the project page's headings, numbers and the footer's name.
Keep borders thin, corners compact, and keyboard focus visible.
