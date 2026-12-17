/**
 * Everything the project page says, in one place, so no fact is typed twice.
 *
 * Text and numbers come from the paper (private repository layerwise-bokeh-paper). Each
 * block names its source, so a changed number there is a one-line change here. Nothing
 * on the page is a number this file does not hold.
 */

export type Author = {
  name: string;
  /** Indexes into AFFILIATIONS, one-based, as printed in the superscript. */
  affiliations: number[];
};

export const TITLE =
  "LayerWise: Composing Layered Video on the Fly for Depth-Aware Bokeh Training";

/**
 * The institutions, in the order the superscripts count them. `logo` is the mark the hero shows
 * in a row under this list, and the institution's `name` is its text alternative. The files in
 * `public/logos/` are trimmed to the mark's own bounds and keep the institution's colors: UPF's
 * red emblem with its name, and Huawei's red flower with its near-black wordmark. `width` and
 * `height` are the file's own size, which fixes its ratio, and `shownHeight` is the height in
 * CSS pixels it is drawn at. The two differ (40 and 35) so the marks weigh the same to the eye.
 * UPF's is a square outline with three lines of text beside it, and Huawei's a single dense
 * line. Equal inked area would make UPF 1.3 times taller than Huawei, but its thin strokes and
 * dark text read heavier than their area, so the ratio is 1.14. The owner chose this pair by eye
 * from three candidates, and 40px keeps the italic "Barcelona" legible.
 */
export const AFFILIATIONS = [
  {
    name: "Pompeu Fabra University",
    place: "Barcelona, Spain",
    logo: {
      src: "/logos/upf.svg",
      width: 10236,
      height: 3544,
      shownHeight: 40,
    },
  },
  {
    name: "Huawei",
    place: "Nice, France",
    logo: {
      src: "/logos/huawei.svg",
      width: 6623,
      height: 2050,
      shownHeight: 35,
    },
  },
] as const;

export const AUTHORS: Author[] = [
  { name: "Viacheslav Danilov", affiliations: [1] },
  { name: "Valéry Dewil", affiliations: [1] },
  { name: "Nicola Brandonisio", affiliations: [2] },
  { name: "Pablo Arias", affiliations: [1] },
];

/**
 * The hero's links, in the order of the row. A link with no URL yet, `href: null`, keeps its
 * place as a "Soon" placeholder that is not a link, and the structured data leaves it out.
 * Setting its URL makes it a normal button: nothing else changes.
 */
export const LINKS: {
  id: "demo" | "paper" | "code" | "dataset";
  label: string;
  href: string | null;
}[] = [
  { id: "demo", label: "Demo", href: "/demo" },
  { id: "paper", label: "Paper", href: null },
  {
    id: "code",
    label: "Code",
    href: "https://github.com/ViacheslavDanilov/layerwise-bokeh",
  },
  {
    id: "dataset",
    label: "Dataset",
    href: "https://huggingface.co/datasets/vdanilov/layerwise-bokeh",
  },
];

/** The paper's abstract, shortened and put in plain words. Source: cvpr/sec/0_abstract.tex. */
export const SUMMARY =
  "Models for depth-aware video bokeh learn from pairs of an all-in-focus video and the same video with a shallow depth of field. Such pairs are hard to capture, so these models train on synthetic video. LayerWise composes it from foregrounds with alpha mattes and background photographs, and gives every frame its disparity, optical flow, amodal alpha masks and bokeh, all computed from the same mattes.";

/**
 * The project's own film of the demo, the one the README plays: the app, the night scene and a
 * voice-over. Source: .assets/demo/README.md; the voice is synthesized there with Kokoro. It
 * sits under the abstract with no caption and no transcript. Files: film.mp4, 1920 by 1080,
 * H.264 and AAC, 98.7 s; film-poster.webp is the frame at 52 s, the app with its six streams,
 * since the title card of the first frame sits where the Play button is; the recording's mouse
 * pointer is painted out of it.
 */
export const FILM = {
  video: "/media/film.mp4",
  poster: "/media/film-poster.webp",
  width: 1920,
  height: 1080,
  label:
    "The project's demo film: the app builds a sequence from a depth estimator and a seed and shows its streams, with a voice-over",
} as const;

/**
 * The paper's abstract, sentence for sentence, without the markup: three paragraphs, the
 * context, what LayerWise is, and the comparison. A tilde in the source is a non-breaking
 * space. Source: cvpr/sec/0_abstract.tex.
 */
export const ABSTRACT = [
  "Models for depth-aware video bokeh train on pairs of an all-in-focus video and the same video with shallow depth of field. Because such video pairs are hard to capture, video models train on synthetic data. Because rendering 3D scenes is costly, bokeh datasets commonly composite 2D layers. In these datasets, each object is a plane of disparity, and its alpha matte gives its edge. Disparity from a depth estimator gives objects their shape but misses thin structures such as hair.",
  "We present LayerWise, a two-stage pipeline that composes such video from foregrounds with alpha mattes and background photographs, and a dataset made with it. Each object's disparity keeps both the estimated shape, which we call relief, and the edge of the object's matte. A sequence's all-in-focus frames, disparity, optical flow, soft amodal alpha masks and bokeh are all computed from the same mattes. Stage A builds an asset library once, offline: a depth estimator, Depth Anything V2 by default, gives every image a disparity map, which each foreground's matte refines at the object's edge. Stage B can run on the fly, inside a training loop's data loader, and computes the streams that a run selects. Its objects move in depth, with their size on screen tied to their disparity, and can change their order without colliding.",
  "We compare our layered bokeh renderer with four published ones. On a single 32\u00a0GB GPU, it takes about 5\u00a0ms per frame at 1024 by 1024 pixels. Near object edges, it is on average the closest to a published layered ray tracer, which we modified to composite in display values (stored pixel values) like our pipeline. Its lead comes from sequences with one object. Against the published version, which composites in linear light, it ranks third of four. The asset library and a fixed set of 300 sequences from its test split are publicly available.",
];

/**
 * The pipeline figure and the layer-wise bokeh figure, with the concept figure (CONCEPT)
 * between them on the page: these two are SVG files that embed real renders, so each loads as
 * one request and can be opened in the viewer.
 *
 * Where their frames come from: frame 60 of the paper's night scene, the same sequence as the
 * streams and the first compare clip (seed 245, da2-large library of backend/data/library_demo,
 * layerwise-bokeh 5c8a3e0, #212). `python -m layerwise_bokeh.scenes.generate --library-root
 * data/library_demo/da2-large --count 1 --frames 80 --size 1024 --seed 245 --n-objects-min 2
 * --n-objects-max 2 --bokeh --bokeh-strength 16 --layers --flow forward --occlusion forward`.
 * Stage A shows the library assets of the two objects and the background, 8V__8V95zPFQAb (the
 * woman), 7M__7M7iteGLJW (the lantern) and train__h_6dbbc3f6, with their disparity in the demo's
 * spectral_r colors. Stage B shows that frame's layers, each object's path (the alpha-weighted
 * centroid in all 80 frames), each layer's disparity range, the focus disparity from
 * bokeh/focus.json, and its streams as the demo colors them.
 *
 * The sources are in docs/attachments/project-site/, which git ignores: `figure_media.py` writes
 * the renders and blurs each layer with the layered renderer's own `_blur_layer` and
 * `_blur_object`, and `build_figures.py` draws the SVGs, with Geist subset into each file because
 * an SVG shown through `img` cannot load a font. Their drawing is the diagram-design skill's
 * editorial style in DESIGN.md's tokens.
 *
 * Stage text: cvpr/sec/teaser.tex, the caption of Fig. 1, and cvpr/sec/3_pipeline.tex.
 * Layer text: cvpr/sec/3_pipeline.tex and layered/_renderer.py, as for LAYERS.
 */
export const PIPELINE = {
  diagram: {
    src: "/diagrams/pipeline.svg",
    width: 912,
    height: 836,
    alt: "The LayerWise pipeline in two stages, drawn with frames of one generated scene, Fireworks. Stage A runs once, offline, for every image. A foreground, a woman with white hair and an alpha matte from MAGICK, and a background, a photograph of fireworks over a lake from BG-20k, go through a depth estimator, Depth Anything V2 by default. Each comes out with a disparity map, the foreground's refined with its matte, and the image, the matte and the disparity of each asset form the asset library. Stage B composes a new sequence per seed from the library. Three layers stand in depth on a disparity axis that runs from far to near: the background, the woman and a lantern, with the woman's and the lantern's trajectories drawn on their layers and the focus disparity marked at the woman. Compositing the layers gives the all-in-focus frame. The layered renderer blurs each layer by its distance from the focus and gives the bokeh frame. The disparity, alpha, optical flow and occlusion streams are computed from the same mattes. A sequence is written to disk, such as the fixed set, or made on the fly: the sequence stream, with bokeh in its CPU workers or on the training GPU.",
    caption:
      "Stage A turns every image into an asset with a disparity map, once and offline. Stage B composes a new sequence from the library for each seed and computes its streams.",
  },
  stageA:
    "The diagram below follows one scene, Fireworks, through LayerWise's two stages. Stage A does the costly work once, offline. A depth estimator, Depth Anything V2 by default, gives each foreground and each background photograph a disparity map, which says how near each pixel is. A foreground's alpha matte refines its map at soft edges such as hair, where the estimate is unreliable. The images with their maps form the asset library.",
  stageB:
    "Stage B skips depth estimation, so it is cheap enough to compose a new sequence from the library for every seed. By default it draws one to five objects and a background. Each object moves across the frame and in depth, growing as it comes nearer, and can pass in front of or behind the others without colliding. Stage B writes sequences to disk or runs on the fly in a training loop.",
  layers:
    "Blurring a finished frame by its disparity fails at object edges: a blurred background bleeds over a sharp object in front, and a blurred object in front cannot show what it hides. LayerWise instead blurs each layer on its own, every pixel by the strength times the distance of its disparity from the focus, and composites the layers from far to near. A blurred layer in front then thins out at its edges, so the layers behind it show through.",
};

/**
 * Source: the repository's docs/diagrams/layered-bokeh.svg, prepared for <img> use
 * by embedding Geist subsets and raising the smallest labels to 11 px.
 * Text: cvpr/sec/3_pipeline.tex and layered/_renderer.py, as for LAYERS.
 */
export const CONCEPT = {
  src: "/diagrams/layered-bokeh.svg",
  width: 960,
  height: 600,
  alt: "An isometric diagram shows three whole layers in far-to-near paint order. The background layer holds color and disparity and is blurred behind the focus. Object A and Object B hold color, alpha, and disparity. Object A is sharp at the focus, and Object B is blurred in front. At a frame width of 1024 pixels, each pixel's blur radius is the blur strength times the absolute difference between its disparity and the focus disparity. An inset shows the composited layers, where Object A's sharp edge is visible through Object B's faded rim.",
  caption:
    "The isometric view pairs the three-layer stack with a close-up of the overlap.",
} as const;

/**
 * The layer-wise bokeh figure: a detail of frame 60 (see PIPELINE for where it comes from) with
 * its three layers sharp and then each blurred on its own with the layered renderer's
 * `_blur_layer` and `_blur_object`, at strength 16 with the focus at the woman. Composited back
 * to front, the blurred layers match the bokeh the generator wrote: 6 of the frame's 1,048,576
 * pixels differ by more than 1 in 255. The radii are the mean of strength times the distance
 * from the focus disparity over each layer's pixels, in pixels of the 1024-pixel frame; the
 * numbers are in docs/attachments/project-site/media/numbers.json.
 *
 * Source: cvpr/sec/3_pipeline.tex and layered/_renderer.py, which says a blurred object in front
 * "thins out at its edges to show the whole background behind it".
 */
const LAYER_RADIUS = { background: 5.6, woman: 0.2, lantern: 4.8 } as const;
const LAYER_DETAIL = 430;
export const LAYERS = {
  src: "/diagrams/layers.svg",
  width: 960,
  height: 544,
  alt: `A detail of frame 60 of the Fireworks scene, ${LAYER_DETAIL} pixels square of the 1024-pixel frame, in two rows. The top row has the three layers sharp: the background of a firework's smoke over a lake, the woman's shoulder and white dress, and the lantern, each shown on a checkerboard where it is transparent. Composited, they give the all-in-focus frame. The bottom row has the same layers each blurred on its own, at strength 16 with the focus at the woman: the background by a radius of ${LAYER_RADIUS.background} pixels, farther than the focus, the woman by ${LAYER_RADIUS.woman}, so she stays sharp, and the lantern by ${LAYER_RADIUS.lantern}, nearer than the focus. The blurred lantern thins out at its edges and turns translucent. Composited back to front, the layers give the bokeh, where the woman's shoulder and the dress show through the lantern's soft edge.`,
  caption:
    "Each layer is blurred on its own by its distance from the focus, here the woman, and the layers are then composited back to front. A blurred layer in front thins out at its edges, so the lantern lets the woman and the lake behind it show through.",
} as const;

/** The line above the gallery. */
export const STREAMS_INTRO =
  "Besides its all-in-focus frames, a sequence holds the disparity, alpha masks, optical flow, occlusion masks and bokeh of every frame, all computed from the same mattes. Below is one frame in each stream. Open one to enlarge it and to page through the rest.";

/**
 * The streams of one sequence, in the order the gallery shows them. Each is one file,
 * public/media/<id>.webp, 2048 by 2048, which the page shows and the viewer opens, so it matches
 * the 2048-pixel clips of Compare. The id is the stream's name with its words joined by hyphens.
 *
 * They are frame 60 of the night scene (see COMPARE_CLIPS) rendered at `--size 2048` on a copy
 * of the library in which the scene's two foregrounds and its background are doubled, with
 * `--flow forward --occlusion forward` added, at layerwise-bokeh 5c8a3e0. The colors are the
 * demo's: disparity in spectral_r, alpha in Set1 (one color per object), flow by hue and saturation at the sequence's fastest
 * valid motion, occlusion white on black. Encoded with PIL, WebP at quality 90, and lossless for
 * the two flat masks, alpha and occlusion (8 KB each). Scaled to 1024 pixels they match the
 * earlier 1024-pixel renders at 36 to 45 dB PSNR (occlusion 27 dB, which is its binary edge).
 */
export const STREAMS_IMAGE = { width: 2048, height: 2048 } as const;

export const STREAMS = [
  {
    id: "all-in-focus",
    label: "All in focus",
    text: "The composed frame, sharp everywhere.",
  },
  {
    id: "bokeh",
    label: "Bokeh",
    text: "Each layer blurred by its distance from the focus, then composited from far to near.",
  },
  {
    id: "disparity",
    label: "Disparity",
    text: "Warm colors are near and cool colors are far. Each object keeps its estimated shape and the edge of its matte.",
  },
  {
    id: "alpha",
    label: "Alpha",
    text: "A soft mask for every object, including the part another object hides.",
  },
  {
    id: "optical-flow",
    label: "Optical flow",
    text: "Hue gives the direction of motion and saturation the speed.",
  },
  {
    id: "occlusion",
    label: "Occlusion",
    text: "White where the surface a pixel shows is not visible in the next frame.",
  },
] as const;

/** The line above the compare clip. */
export const COMPARE_INTRO =
  "Each sequence is shown sharp on one side of the divider and with bokeh on the other. In Fireworks, watch the lantern pass in front of the woman: its blurred edge thins out and shows her behind it. Drag the divider, or focus it and use the arrow keys. Pause the clip to compare one frame, and choose another sequence or a bokeh strength below.";

/** Names the divider's handle on the compare clip. */
export const COMPARE_HANDLE_LABEL = "Compare sharp and bokeh, video";

/** The bokeh strengths the Compare section offers, and the one it opens with. */
export const COMPARE_STRENGTHS = [4, 8, 16, 24, 32] as const;
export const COMPARE_DEFAULT_STRENGTH = 16;

export type CompareStrength = (typeof COMPARE_STRENGTHS)[number];

/**
 * The bokeh clip of a sequence at each strength: `<id>-bokeh-s4.mp4` and its poster, and the
 * same at 8, 24 and 32. The strength the page opens with, 16, is the sequence's own
 * `<id>-bokeh.mp4`, so a visitor who never moves the control fetches what it did before.
 */
function bokehByStrength(id: string) {
  const clip = (suffix: string) => ({
    src: `/media/${id}-bokeh${suffix}.mp4`,
    poster: `/media/${id}-bokeh${suffix}-poster.webp`,
  });
  return {
    4: clip("-s4"),
    8: clip("-s8"),
    16: clip(""),
    24: clip("-s24"),
    32: clip("-s32"),
  } satisfies Record<CompareStrength, { src: string; poster: string }>;
}

/**
 * The compare clips, in the order the picker lists them: each the all_in_focus clip and the
 * bokeh clips of one sequence at strengths 4, 8, 16, 24 and 32, 80 frames at 24 per second,
 * 2048 by 2048, H.264 at CRF 16; the posters are their first frames at 1024 by 1024. Only the
 * chosen sequence and strength are fetched.
 *
 * The repository's own renderers generated these sequences. The blossom clip comes from the
 * full da2-large library, generated on the lab machine at layerwise-bokeh 2bef3f3 with
 * `python -m layerwise_bokeh.scenes.generate --library-root data/library/da2-large --count 8
 * --frames 80 --size 1024 --seed 0 --n-objects-min 2 --n-objects-max 4 --layers --bokeh
 * --bokeh-strength 16 --flow both --occlusion both`. Sequence 000N is seed N-1, and the blossom
 * is 0006 (seed 5).
 *
 * The paper's night scene is seed 245 from the da2-large library of backend/data/library_demo,
 * at layerwise-bokeh 5c8a3e0 (#212): `python -m layerwise_bokeh.scenes.generate --library-root
 * data/library_demo/da2-large --count 1 --frames 80 --size 1024 --seed 245 --n-objects-min 2
 * --n-objects-max 2 --bokeh --bokeh-strength 16`. Its compare clips
 * are all 80 frames of all_in_focus and bokeh, and the streams are its frame 60 in the colors
 * the demo gives them, at 2048 by 2048 pixels.
 *
 * The street, the canopy and the skyline are seeds 451, 345 and 492 of the full da2-large
 * library, like the blossom: a woman with a camera above a tram on a steep black-and-white
 * street; a toy helicopter under a tall pine, seen from below; a girl's portrait and a rusted
 * ship fragment above a city at night. Their backgrounds have texture at every depth, so a
 * change of strength reads across the whole frame. Generated on the lab machine from a copy of
 * the sources at layerwise-bokeh 2bef3f3 with `python -m layerwise_bokeh.scenes.generate
 * --library-root data/library/da2-large --count 1 --frames 80 --size 1024 --seed S
 * --n-objects-min 1 --n-objects-max N --split all --bokeh --bokeh-strength 16`, with S and N
 * 451 and 1 for the street, 345 and 1 for the canopy, 492 and 2 for the skyline. The seeds
 * pick the foregrounds 8E__8EVCG7Xs0P (street), 6t__6tbWgG9ran (canopy), 7U__7UXLTSlkPc and
 * 6H__6HJ3hctgKN (skyline), and the backgrounds train__h_e976240f, train__h_61d69016 and
 * train__h_459ac2ed.
 *
 * Strengths 4, 8, 24 and 32 re-run `scenes.generate` with the recorded arguments and only
 * `--bokeh-strength` changed: the night scene at 5c8a3e0, the blossom, the street, the canopy
 * and the skyline at 2bef3f3. Each strength is the same sequence.
 *
 * The clips are 2048 by 2048 so the Compare zoom has detail to show. All five strengths of
 * each sequence change two more of the recorded arguments: `--size 2048`, and `--library-root`
 * on a copy of the library in which the assets each sequence uses are doubled (RGB and alpha
 * with a Lanczos filter, depth with a bicubic one). The copy is needed because the generator
 * samples a background in its own pixels, a window the size of the frame, instead of scaling
 * it to the frame. The seeds pick the same assets, and the blur radius scales with the frame
 * width. Frame 40 of each,
 * scaled down to 1024, matches the 1024-pixel clips at 34 to 44 dB PSNR (the street, the canopy
 * and the skyline at 35 to 45 dB against fresh 1024-pixel renders). The
 * foregrounds are 1024-pixel images, so they are used at about their own size, while the
 * backgrounds, about 1080 pixels, are stretched and gain no detail.
 */
export const COMPARE_CLIPS = [
  {
    id: "night",
    label: "Fireworks",
    sharp: {
      src: "/media/night-allinfocus.mp4",
      poster: "/media/night-allinfocus-poster.webp",
    },
    bokehByStrength: bokehByStrength("night"),
    width: 2048,
    height: 2048,
    duration: 80 / 24,
    description:
      "The Fireworks scene's 80 frames, a woman with white hair and a lantern against fireworks over a lake, sharp left of the divider and with bokeh right of it",
  },
  {
    id: "street",
    label: "Street",
    sharp: {
      src: "/media/street-allinfocus.mp4",
      poster: "/media/street-allinfocus-poster.webp",
    },
    bokehByStrength: bokehByStrength("street"),
    width: 2048,
    height: 2048,
    duration: 80 / 24,
    description:
      "A generated sequence of 80 frames, a woman with a camera above a tram on a steep black-and-white street, sharp left of the divider and with bokeh right of it",
  },
  {
    id: "canopy",
    label: "Canopy",
    sharp: {
      src: "/media/canopy-allinfocus.mp4",
      poster: "/media/canopy-allinfocus-poster.webp",
    },
    bokehByStrength: bokehByStrength("canopy"),
    width: 2048,
    height: 2048,
    duration: 80 / 24,
    description:
      "A generated sequence of 80 frames, a toy helicopter flying under a tall pine seen from below, sharp left of the divider and with bokeh right of it",
  },
  {
    id: "skyline",
    label: "Skyline",
    sharp: {
      src: "/media/skyline-allinfocus.mp4",
      poster: "/media/skyline-allinfocus-poster.webp",
    },
    bokehByStrength: bokehByStrength("skyline"),
    width: 2048,
    height: 2048,
    duration: 80 / 24,
    description:
      "A generated sequence of 80 frames, a girl's portrait and a rusted ship fragment above a city at night, sharp left of the divider and with bokeh right of it",
  },
  {
    id: "blossom",
    label: "Blossom",
    sharp: {
      src: "/media/blossom-allinfocus.mp4",
      poster: "/media/blossom-allinfocus-poster.webp",
    },
    bokehByStrength: bokehByStrength("blossom"),
    width: 2048,
    height: 2048,
    duration: 80 / 24,
    description:
      "A generated sequence of 80 frames, three people in front of a blossoming tree, sharp left of the divider and with bokeh right of it",
  },
] as const;

/**
 * The lead-in of Results, before its first table. Source: cvpr/sec/5_experiments.tex and
 * results/comparison-balanced.csv (120 sequences, four published renderers).
 */
export const RESULTS_INTRO =
  "We compare our layered renderer with published ones on 120 sequences, scoring each by its PSNR against MPIB's ray tracer, which follows light rays through the layers. We modified that reference to composite in display values (stored pixel values), as ours does. Near object edges, our renderer is on average the closest to it. Against the ray tracer as published, which composites in linear light, it ranks third in the edge band, behind Dr.Bokeh and BokehMe.";

/**
 * PSNR in dB against the display-value ray tracer, MPIB's ray tracer on our layers, on 120
 * sequences of 24 frames at 1024 by 1024 pixels. Source: results/comparison-balanced.csv and
 * the table in cvpr/sec/5_experiments.tex.
 */
export const COMPARISON = {
  columns: ["Whole frame", "Edge band"],
  groups: [
    {
      input: "Input: our layers",
      rows: [
        { method: "LayerWise", values: [45.8, 39.1], ours: true },
        { method: "Dr.Bokeh", values: [39.5, 31.2], ours: false },
      ],
    },
    {
      input: "Input: the all-in-focus frame",
      rows: [
        { method: "BokehMe", values: [43.8, 35.6], ours: false },
        { method: "BokehMe scatter", values: [38.7, 29.1], ours: false },
        { method: "Any-to-Bokeh", values: [29.3, 26.9], ours: false },
      ],
    },
  ],
  caption:
    "PSNR in dB against the display-value ray tracer, higher is better. The edge band is the 16 pixels around every object's edge. BokehMe scatter is BokehMe's classical renderer alone.",
  caveats: [
    "Our lead comes from the 65 sequences with only one object, in focus, where our renderer and the ray tracer agree on occlusion. In the 55 sequences with two objects, BokehMe is closer than ours in 34. The ray tracer fits one plane of disparity to each layer, so this distance also counts our relief as error.",
    "Against the ray tracer as published, our renderer is 5.7 dB below Dr.Bokeh in the edge band. The two ray tracers agree at only 33.3 dB there, so an edge-band score measures how a renderer composites as much as how it blurs.",
    "The comparison set is not the fixed set: it draws on both splits, because it was built before the split, though no compared method was trained on our data. Any-to-Bokeh renders 1024 by 576 pixels and is stretched vertically.",
  ],
} as const;

/**
 * Median time in ms per frame; a null is a width the method was not run at (the paper's
 * dash). The paper's table has one more column, how many times slower than ours each method
 * is at 1024 pixels, which this page leaves out.
 * Source: results/method-speed.csv, figures/speed-table.tex, cvpr/sec/5_experiments.tex.
 */
export const SPEED = {
  intro:
    "Stage B can render bokeh inside a training loop, so speed matters. Among the renderers that take our layers, ours is more than ten times faster on a GPU at every tested width. BokehMe, which takes the all-in-focus frame, is faster only at 512 pixels.",
  widthLabel: "Frame width, pixels",
  widths: [512, 1024, 2048],
  groups: [
    {
      input: "On a GPU, our layers",
      rows: [
        { method: "LayerWise", values: [3.7, 4.9, 11.7], ours: true },
        { method: "MPIB's ray tracer", values: [114, 373, 1400], ours: false },
        { method: "Dr.Bokeh", values: [492, 2130, 8450], ours: false },
      ],
    },
    {
      input: "On a GPU, the all-in-focus frame",
      rows: [
        { method: "BokehMe", values: [3.4, 17.9, 116], ours: false },
        { method: "BokehMe scatter", values: [0.6, 5.7, 83.9], ours: false },
        { method: "Any-to-Bokeh", values: [null, 485, null], ours: false },
      ],
    },
    {
      input: "On a CPU, 8 threads",
      rows: [{ method: "LayerWise", values: [20.8, 118, 939], ours: true }],
    },
  ],
  caption:
    "Median milliseconds per frame by frame width in pixels, on one RTX 5090 with 32 GB. Any-to-Bokeh renders 1024 by 576 pixels, eight frames per call. BokehMe scatter is BokehMe's classical renderer alone.",
} as const;

/**
 * What may not be used commercially: the foregrounds, their disparity maps and the sequences,
 * not the BG-20k backgrounds. The Dataset section prints it: `DATASET.release` starts with it, and
 * `DATASET.noncommercial` holds it alone.
 */
const NONCOMMERCIAL =
  "The foregrounds, the disparity maps and the sequences are for non-commercial use only.";

/**
 * Source: results/fixed-set-stats.json, results/fixed-set-shards.json, results/asset-split.csv,
 * results/test-foreground-prompts.json, cvpr/sec/4_dataset.tex and cvpr/supp/6_licenses.tex.
 */
export const DATASET = {
  intro:
    "LayerWise releases an asset library and a fixed set of sequences made from it. The library holds the foregrounds, generated objects with alpha mattes from MAGICK, and the background photographs from BG-20k, each with its disparity map. The fixed set has one bokeh strength and one length, so the library comes with Stage B, our code, which composes new sequences from it with a seed, a strength and a length of your choice.",
  noncommercial: NONCOMMERCIAL,
  facts: [
    { value: "8,586", label: "foregrounds with alpha mattes" },
    { value: "20,000", label: "background photographs" },
    { value: "300", label: "fixed test sequences" },
    { value: "24,000", label: "frames in those sequences" },
  ],
  split:
    "Every asset is in a train or a test split. The backgrounds follow BG-20k's own split, 15,000 train and 5,000 test. MAGICK has none, so we drew 10% of the foregrounds of each subject for the test split, which leaves 7,727 train and 859 test. The fixed set is made from the test split alone, so a network trained on the train split has seen none of its assets. The split separates images, not prompts: about one in six test foregrounds shares its MAGICK prompt with a train one.",
  streams:
    "Each sequence has 80 frames of 1024 by 1024 pixels and one to five objects. Its streams are the all-in-focus frames, the bokeh at strength 16, the disparity, the alpha masks, and the optical flow and occlusion masks in both directions. The layers are left out for their size, and the fixed set takes 79 GB. Stage B can write the layers again from the recorded seeds and settings.",
  release: `${NONCOMMERCIAL} The library and the fixed set are on Hugging Face.`,
} as const;

/** The line above the citation. */
export const CITATION_INTRO =
  "If you use the pipeline, the code or the data, please cite this entry.";

/** The citation. Edit here when the paper has its own entry. */
export const CITATION = `@misc{danilov2026layerwise,
  title = {{LayerWise}: Composing Layered Video on the Fly for Depth-Aware Bokeh Training},
  author = {Danilov, Viacheslav and Dewil, Valéry and Brandonisio, Nicola and Arias, Pablo},
  year = {2026},
  howpublished = {https://github.com/ViacheslavDanilov/layerwise-bokeh}
}`;
