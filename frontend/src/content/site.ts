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

export const AFFILIATIONS = [
  { name: "Universitat Pompeu Fabra", country: "Spain" },
  { name: "Huawei Technologies Ltd.", country: "France" },
] as const;

export const AUTHORS: Author[] = [
  { name: "Viacheslav Danilov", affiliations: [1] },
  { name: "Valéry Dewil", affiliations: [1] },
  { name: "Nicola Brandonisio", affiliations: [2] },
  { name: "Pablo Arias", affiliations: [1] },
];

/** A link is shown only when it has a URL, so a missing one never renders a dead button. */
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
 * The looping clip above the abstract: a sharp frame on the left, the same frame with bokeh
 * on the right.
 *
 * Where the page's real frames come from: sequences the pipeline generated on the lab
 * machine from the full da2-large library, with the repository's own renderers, at
 * layerwise-bokeh 7725839 (#211). Hero clip and streams: seed 6 (frames 1 to 80 and frame
 * 60). Slider 1: seed 4, frame 20. Slider 2: seed 7, frame 60.
 */
export const HERO = {
  video: "/media/hero.mp4",
  poster: "/media/hero-poster.webp",
  width: 960,
  height: 480,
  label:
    "A looping clip of a generated sequence: the sharp frame on the left, the same frame with bokeh on the right",
} as const;

export const ABSTRACT = [
  "Rendering 3D scenes is costly, so bokeh datasets commonly composite 2D layers. In these datasets each object is a plane of disparity, and its alpha matte gives its edge. Disparity from a depth estimator gives objects their shape but misses thin structures such as hair.",
  "LayerWise is a two-stage pipeline. Each object's disparity keeps both the estimated shape, which we call relief, and the edge of the object's matte. Stage A builds an asset library once, offline. Stage B can run on the fly, inside a training loop's data loader, and computes the streams that a run selects. Its objects move in depth, with their size on screen tied to their disparity, and can change their order without colliding.",
  "We compare our layered bokeh renderer with four published ones. On a single 32 GB GPU it takes about 5 ms per frame at 1024 by 1024 pixels. The asset library and a fixed set of 300 sequences from its test split are publicly available.",
];

/** Source: cvpr/sec/teaser.tex, the caption of Fig. 1. */
export const PIPELINE = {
  diagram: {
    src: "/diagrams/pipeline.svg",
    width: 960,
    height: 620,
    alt: "The LayerWise pipeline. Stage A runs once, offline: a depth estimator gives every foreground and background image a disparity map, each foreground's matte refines the edge, and the results form the asset library. Stage B composes a new sequence per seed from that library: it places the layers, moves the objects, composites the frames and renders bokeh, and writes all-in-focus frames, disparity, optical flow, alpha and occlusion masks, and bokeh.",
  },
  stageA:
    "Stage A builds the asset library once, offline. A depth estimator, Depth Anything V2 by default, gives every image a disparity map, and each foreground's matte refines it at the object's edge.",
  stageB:
    "Stage B composes sequences from the library. Objects move by homographies with disparity tied to their scale on screen, and can change order. It writes the sequence to disk or runs on the fly in a data loader, a new sequence per seed.",
};

/** The line above the gallery. */
export const STREAMS_INTRO =
  "One frame of a generated sequence in each of its streams. All of them are computed from the same mattes.";

/** The streams of one sequence, in the order the gallery shows them. Files: public/media/<id>.webp, 640 by 640. */
export const STREAMS_IMAGE = { width: 640, height: 640 } as const;

export const STREAMS = [
  {
    id: "allinfocus",
    label: "All in focus",
    text: "The composed frame, sharp everywhere.",
  },
  {
    id: "bokeh",
    label: "Bokeh",
    text: "The same frame blurred by its disparity with a layered renderer.",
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
    id: "flow",
    label: "Optical flow",
    text: "Hue gives the direction of motion and saturation the speed.",
  },
  {
    id: "occlusion",
    label: "Occlusion",
    text: "White where the next frame does not show the front-most surface.",
  },
] as const;

/** The line above the sliders. */
export const COMPARE_INTRO =
  "Drag the divider, or focus it and use the arrow keys, to see the same frame sharp and with bokeh.";

/**
 * Before and after pairs for the slider. Files are in public/media. Source: sequences
 * generated with the pipeline's own renderer; HERO above names the commit, seeds and frames.
 */
export const SLIDERS_IMAGE = { width: 960, height: 960 } as const;

export const SLIDERS = [
  {
    id: "slider-1",
    sharp: "/media/slider-1-sharp.webp",
    bokeh: "/media/slider-1-bokeh.webp",
    alt: "One frame of a generated sequence, sharp on the left and with bokeh on the right",
  },
  {
    id: "slider-2",
    sharp: "/media/slider-2-sharp.webp",
    bokeh: "/media/slider-2-bokeh.webp",
    alt: "A second generated frame, sharp on the left and with bokeh on the right",
  },
] as const;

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
        { method: "LayerWise (ours)", values: [45.8, 39.1], ours: true },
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
    "PSNR in dB against the display-value ray tracer, higher is better. The edge band is the 16 pixels around every object's edge.",
  caveats: [
    "The lead comes from the 65 sequences with only one object, in focus, where our renderer and the ray tracer agree on occlusion. In the 55 sequences with two objects, BokehMe is closer than ours in 34. The ray tracer fits one plane of disparity to each layer, so this distance also counts our relief as error.",
    "Against the linear-light ray tracer, MPIB's as published, our renderer ranks third of four in the edge band, 5.7 dB below Dr.Bokeh. The two ray tracers agree at only 33.3 dB there, so an edge-band score measures how a renderer composites as much as how it blurs.",
    "The comparison set draws on both splits, because it was built before the split, though no compared method was trained on our data. Any-to-Bokeh renders 1024 by 576 pixels and is stretched vertically.",
  ],
} as const;

/** Median time in ms per frame. Source: results/method-speed.csv, cvpr/sec/5_experiments.tex. */
export const SPEED = {
  widthLabel: "Frame width, pixels",
  widths: [512, 1024, 2048],
  groups: [
    {
      input: "On a GPU, our layers",
      rows: [
        { method: "LayerWise (ours)", values: [3.7, 4.9, 11.7], ours: true },
        { method: "MPIB's ray tracer", values: [114, 373, 1400], ours: false },
        { method: "Dr.Bokeh", values: [492, 2130, 8450], ours: false },
      ],
    },
    {
      input: "On a GPU, the all-in-focus frame",
      rows: [
        { method: "BokehMe", values: [3.4, 17.9, 116], ours: false },
        { method: "BokehMe scatter", values: [0.6, 5.7, 83.9], ours: false },
      ],
    },
    {
      input: "On a CPU, 8 threads",
      rows: [
        { method: "LayerWise (ours)", values: [20.8, 118, 939], ours: true },
      ],
    },
  ],
  caption:
    "Median milliseconds per frame by frame width in pixels, on one RTX 5090 with 32 GB. Any-to-Bokeh renders 1024 by 576 pixels, eight frames per call, and takes 485 ms per frame at 1024 pixels.",
} as const;

/** Source: results/fixed-set-stats.json, results/asset-split.csv, cvpr/sec/4_dataset.tex. */
export const DATASET = {
  intro:
    "The asset library and a fixed set of 300 sequences from its test split are public. The foregrounds, the disparity maps and the sequences are for non-commercial use only.",
  noncommercial: "The dataset is for non-commercial use only.",
  facts: [
    { value: "8,586", label: "foregrounds with alpha mattes" },
    { value: "20,000", label: "background photographs" },
    { value: "300", label: "fixed test sequences" },
    { value: "24,000", label: "frames in those sequences" },
  ],
  split:
    "Foregrounds: 7,727 train and 859 test. Backgrounds follow BG-20K's own split, 15,000 train and 5,000 test.",
  streams:
    "Each sequence has all-in-focus frames, bokeh, disparity, optical flow forward and backward, alpha masks and occlusion masks forward and backward.",
} as const;

/** The citation. Edit here when the paper has its own entry. */
export const CITATION = `@misc{danilov2026layerwise,
  author = {Danilov, Viacheslav and Dewil, Val{\\'e}ry and Brandonisio, Nicola and Arias, Pablo},
  title  = {LayerWise: Composing Layered Video on the Fly for Depth-Aware Bokeh Training},
  year   = {2026},
  howpublished = {\\url{https://github.com/ViacheslavDanilov/layerwise-bokeh}}
}`;
