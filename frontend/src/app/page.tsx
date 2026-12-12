import { ChevronDown, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import localFont from "next/font/local";
import { CitationBlock } from "@/components/home/citation-block";
import { ICONS } from "@/components/site-icons";
import { CompareClips } from "@/components/home/compare-clips";
import { Zoomable, ViewerProvider } from "@/components/home/image-viewer";
import { ResultsTable } from "@/components/home/results-table";
import { VideoPlayer } from "@/components/home/video-player";
import { ActionLink, ActionSoon } from "@/components/ui/action-button";
import {
  ABSTRACT,
  AFFILIATIONS,
  AUTHORS,
  CITATION,
  CITATION_INTRO,
  COMPARE_CLIPS,
  COMPARE_DEFAULT_STRENGTH,
  COMPARE_HANDLE_LABEL,
  COMPARE_INTRO,
  COMPARE_STRENGTHS,
  COMPARISON,
  CONCEPT,
  DATASET,
  FILM,
  LAYERS,
  LINKS,
  PIPELINE,
  RESULTS_INTRO,
  SPEED,
  STREAMS,
  STREAMS_IMAGE,
  STREAMS_INTRO,
  SUMMARY,
  TITLE,
} from "@/content/site";
import { SITE_URL } from "@/lib/site-url";
import { cn } from "@/lib/utils";

/*
 * Newsreader, the headings' serif, from `@fontsource-variable/newsreader`: the Latin subset with
 * the optical-size axis. `next/font` preloads the file on this page and only here, so the
 * demo never draws with it (the router's prefetch of Home from the header links may still fetch it
 * on `/demo`). The headings stay hidden until the face is there, which a preload
 * makes a few milliseconds, instead of showing in a serif that is then swapped for another;
 * the fallback face is sized to match, so the layout does not move either way.
 */
const newsreader = localFont({
  src: "../../node_modules/@fontsource-variable/newsreader/files/newsreader-latin-opsz-normal.woff2",
  variable: "--font-newsreader",
  weight: "200 800",
  display: "block",
  adjustFontFallback: "Times New Roman",
  fallback: ["Georgia", "Times New Roman", "serif"],
});

export const metadata: Metadata = {
  title: "LayerWise",
  description: SUMMARY,
  alternates: { canonical: "/" },
};

/** The width of figures and tables; the reading column is narrower (see DESIGN.md). */
const WIDE = "mx-auto w-full max-w-[68rem] px-6";
const COLUMN = "mx-auto max-w-[42rem]";
const TEXT = "text-[1.0625rem] leading-[1.7]";
/** Body text is justified and hyphenated, as on the author's personal site. */
const BODY = cn(TEXT, "text-justify text-pretty hyphens-auto");

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-title`} className={WIDE}>
      <div className="border-border border-t py-16 sm:py-24">
        <h2
          id={`${id}-title`}
          className="font-display mb-8 text-center text-[2rem] leading-tight tracking-[-0.01em] text-balance sm:mb-10 sm:text-[2.5rem]"
        >
          {title}
        </h2>
        {children}
      </div>
    </section>
  );
}

/**
 * A subsection title inside a section: the display face, a step below the section's own.
 * `first` leaves out the space above, for the one that follows the section's lead-in directly.
 */
function Subheading({
  first,
  children,
}: {
  first?: boolean;
  children: React.ReactNode;
}) {
  return (
    <h3
      className={cn(
        "font-display mb-6 text-center text-[1.75rem] leading-tight font-normal tracking-[-0.01em] text-balance sm:text-[2rem]",
        !first && "mt-16 sm:mt-20",
      )}
    >
      {children}
    </h3>
  );
}

/** What each link is about, shown in the button once its slider fills the pill. */
const LINK_ICONS: Record<(typeof LINKS)[number]["id"], LucideIcon> = {
  demo: ICONS.demo,
  paper: ICONS.paper,
  code: ICONS.code,
  dataset: ICONS.dataset,
};

/** The links that have a URL: the structured data lists only these. */
const SHOWN = LINKS.flatMap(({ id, label, href }) =>
  href === null ? [] : [{ id, label, href }],
);

/**
 * A link of the page as a button: Demo stays in the tab, the rest open a new one. A link with
 * no address yet (`href: null` in `LINKS`) is a quiet "Soon" placeholder, not a link. This is
 * the one place that branches on it, so giving the link a URL makes it a normal button here
 * with no other edit.
 */
function LinkButton({ entry }: { entry: (typeof LINKS)[number] }) {
  const Icon = LINK_ICONS[entry.id];
  return entry.href === null ? (
    <ActionSoon icon={Icon}>{entry.label}</ActionSoon>
  ) : (
    <ActionLink href={entry.href} icon={Icon}>
      {entry.label}
    </ActionLink>
  );
}

/** Keeps a hyphenated word whole, so a title never breaks between "Depth-" and "Aware". */
function NoBreakHyphens({ text }: { text: string }) {
  return text.split(" ").map((word, index) => (
    <span
      key={index}
      className={word.includes("-") ? "whitespace-nowrap" : undefined}
    >
      {index > 0 ? " " : null}
      {word}
    </span>
  ));
}

function Hero() {
  // The title is "Name: what it does". The name leads and the rest sets under it.
  const [name, ...rest] = TITLE.split(": ");
  const subtitle = rest.join(": ");
  return (
    <section
      aria-labelledby="title"
      className={cn(WIDE, "py-10 text-center sm:py-14")}
    >
      <h1 id="title" className="font-display tracking-[-0.01em]">
        {subtitle ? (
          <>
            <span className="block text-[3.5rem] leading-none sm:text-[5.5rem]">
              {name}
              <span className="sr-only">: </span>
            </span>
            <span className="mx-auto mt-4 block max-w-[26ch] text-[1.375rem] leading-[1.25] font-normal text-balance sm:mt-5 sm:max-w-[30ch] sm:text-[1.75rem]">
              <NoBreakHyphens
                text={subtitle.replace("on the Fly", "on\u00a0the\u00a0Fly")}
              />
            </span>
          </>
        ) : (
          <span className="block text-[2.5rem] leading-[1.05] text-balance sm:text-[4rem]">
            {TITLE}
          </span>
        )}
      </h1>

      <ul
        aria-label="Authors"
        className="mx-auto mt-9 flex max-w-[40rem] flex-wrap justify-center gap-x-5 gap-y-1 text-base sm:text-[1.0625rem]"
      >
        {AUTHORS.map((author) => (
          <li key={author.name}>
            {author.name}
            <sup className="text-muted-foreground ml-0.5 text-[0.7em]">
              <span className="sr-only">Affiliation </span>
              {author.affiliations.join(",")}
            </sup>
          </li>
        ))}
      </ul>
      <ol
        aria-label="Affiliations"
        className="text-muted-foreground mx-auto mt-3 flex max-w-[40rem] flex-wrap justify-center gap-x-6 gap-y-0.5 text-sm"
      >
        {AFFILIATIONS.map((affiliation, index) => (
          <li key={affiliation.name}>
            <sup className="mr-1 text-[0.7em]" aria-hidden>
              {index + 1}
            </sup>
            {affiliation.name} ({affiliation.place})
          </li>
        ))}
      </ol>

      <ul className="mt-8 flex flex-wrap justify-center gap-3">
        {LINKS.map((entry) => (
          <li key={entry.id}>
            <LinkButton entry={entry} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Abstract() {
  return (
    <Section id="abstract" title="Abstract">
      <div className={cn(COLUMN, "space-y-5")}>
        {ABSTRACT.map((paragraph) => (
          <p key={paragraph} className={BODY}>
            {paragraph}
          </p>
        ))}
      </div>
      <VideoPlayer
        src={FILM.video}
        poster={FILM.poster}
        width={FILM.width}
        height={FILM.height}
        label={FILM.label}
        className="mx-auto mt-12 max-w-[46rem] sm:mt-14"
      />
    </Section>
  );
}

/**
 * What a phone is told under a figure: its small labels are read in the viewer, where a pinch
 * zooms, instead of by scrolling the page sideways.
 */
const FIGURE_HINT = "Tap a figure to open it and zoom in.";

function FigureHint() {
  return (
    <p className="text-muted-foreground mt-3 text-center text-xs md:hidden">
      {FIGURE_HINT}
    </p>
  );
}

function CaptionedPipelineFigure({
  image,
  className,
}: {
  image: {
    src: string;
    alt: string;
    caption: string;
    width: number;
    height: number;
  };
  className: string;
}) {
  return (
    <figure className={cn("mx-auto mt-6 w-full", className)}>
      <Zoomable group="figures" {...image}>
        {/* eslint-disable-next-line @next/next/no-img-element -- an SVG drawn for the page */}
        <img
          src={image.src}
          alt=""
          width={image.width}
          height={image.height}
          loading="lazy"
          decoding="async"
          className="h-auto w-full"
        />
      </Zoomable>
      <FigureHint />
      <figcaption
        className={cn(
          COLUMN,
          "text-muted-foreground mt-4 text-justify text-[0.9375rem] leading-relaxed hyphens-auto",
        )}
      >
        {image.caption}
      </figcaption>
    </figure>
  );
}

function HowItWorks() {
  const { diagram } = PIPELINE;
  return (
    <Section id="pipeline" title="Pipeline">
      <div className={cn(COLUMN, "mb-10 space-y-5")}>
        <p className={BODY}>{PIPELINE.stageA}</p>
        <p className={BODY}>{PIPELINE.stageB}</p>
      </div>
      <div className="mx-auto w-full max-w-[46rem]">
        <Zoomable
          group="figures"
          src={diagram.src}
          alt={diagram.alt}
          caption={diagram.caption}
          width={diagram.width}
          height={diagram.height}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- an SVG drawn for the page */}
          <img
            src={diagram.src}
            alt=""
            width={diagram.width}
            height={diagram.height}
            loading="lazy"
            decoding="async"
            className="h-auto w-full"
          />
        </Zoomable>
        <FigureHint />
      </div>
    </Section>
  );
}

/** The idea behind the renderer, in a section of its own: the concept, then real frames. */
function LayerwiseBokeh() {
  return (
    <Section id="layerwise" title="Layer-wise bokeh">
      <p className={cn(COLUMN, BODY)}>{PIPELINE.layers}</p>
      <CaptionedPipelineFigure image={CONCEPT} className="max-w-[45rem]" />
      <details className="group mx-auto mt-8">
        <summary className="text-muted-foreground hover:text-foreground focus-visible:ring-ring mx-auto flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-sm text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#fafafa] focus-visible:outline-hidden motion-reduce:transition-none [&::-webkit-details-marker]:hidden">
          The same on real frames
          <ChevronDown
            aria-hidden
            className="size-4 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <CaptionedPipelineFigure image={LAYERS} className="max-w-[56rem]" />
      </details>
    </Section>
  );
}

function Streams() {
  return (
    <Section id="streams" title="Streams">
      <p className={cn(COLUMN, BODY, "mb-10")}>{STREAMS_INTRO}</p>
      <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {STREAMS.map((stream) => (
          <li key={stream.id}>
            <figure>
              <Zoomable
                group="streams"
                src={`/media/${stream.id}.webp`}
                alt={`${stream.label} stream of the example frame`}
                caption={`${stream.label}. ${stream.text}`}
                width={STREAMS_IMAGE.width}
                height={STREAMS_IMAGE.height}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- a WebP file served as it is */}
                <img
                  src={`/media/${stream.id}.webp`}
                  alt=""
                  width={STREAMS_IMAGE.width}
                  height={STREAMS_IMAGE.height}
                  loading="lazy"
                  decoding="async"
                  className="border-border aspect-square w-full rounded-md border bg-white object-cover"
                />
              </Zoomable>
              <figcaption className="mt-3">
                <span className="block text-[0.9375rem] font-medium">
                  {stream.label}
                </span>
                <span className="text-muted-foreground mt-0.5 block text-sm text-pretty">
                  {stream.text}
                </span>
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Compare() {
  return (
    <Section id="compare" title="Compare">
      <p className={cn(COLUMN, BODY, "mb-10")}>{COMPARE_INTRO}</p>
      <CompareClips
        clips={COMPARE_CLIPS}
        strengths={COMPARE_STRENGTHS}
        defaultStrength={COMPARE_DEFAULT_STRENGTH}
        handleLabel={COMPARE_HANDLE_LABEL}
        className="mx-auto max-w-[max(20rem,min(44rem,calc(100svh-16rem)))]"
      />
    </Section>
  );
}

function Results() {
  return (
    <Section id="results" title="Results">
      <p className={cn(COLUMN, BODY, "mb-10")}>{RESULTS_INTRO}</p>
      <Subheading first>Image quality</Subheading>
      <div className={COLUMN}>
        <ResultsTable
          label="Image quality table, scrolls sideways on a narrow screen"
          caption={COMPARISON.caption}
          columns={COMPARISON.columns}
          groups={COMPARISON.groups}
          format={(value) => value.toFixed(1)}
        />
      </div>
      {COMPARISON.caveats.map((text) => (
        <p key={text} className={cn(COLUMN, BODY, "mt-6")}>
          {text}
        </p>
      ))}

      <Subheading>Speed</Subheading>
      <p className={cn(COLUMN, BODY, "mb-8")}>{SPEED.intro}</p>
      <div className={COLUMN}>
        <ResultsTable
          label="Speed table, scrolls sideways on a narrow screen"
          caption={SPEED.caption}
          heading={SPEED.widthLabel}
          columns={SPEED.widths.map(String)}
          groups={SPEED.groups}
          format={(value) => value.toLocaleString("en-US")}
        />
      </div>
    </Section>
  );
}

function Dataset() {
  return (
    <Section id="dataset" title="Dataset">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
        {DATASET.facts.map((fact) => (
          <div
            key={fact.label}
            className="border-border flex flex-col-reverse items-center justify-end border-t pt-4 text-center"
          >
            <dt className="text-muted-foreground mt-2 text-sm text-balance">
              {fact.label}
            </dt>
            <dd className="font-display text-[2.75rem] leading-none tabular-nums sm:text-6xl">
              {fact.value}
            </dd>
          </div>
        ))}
      </dl>
      <div className={cn(COLUMN, "mt-14 space-y-5")}>
        <p className={BODY}>{DATASET.intro}</p>
        <p className={BODY}>{DATASET.split}</p>
        <p className={BODY}>{DATASET.streams}</p>
        <p className={BODY}>{DATASET.release}</p>
      </div>
    </Section>
  );
}

function Citation() {
  return (
    <Section id="cite" title="Cite">
      <div className={COLUMN}>
        <p className={cn(TEXT, "mb-6")}>{CITATION_INTRO}</p>
        <CitationBlock text={CITATION} />
      </div>
    </Section>
  );
}

/** The footer sets the title's name and the rest of it under it, as the hero does. */
const [FOOTER_NAME, ...FOOTER_REST] = TITLE.split(": ");
const FOOTER_TAGLINE = FOOTER_REST.join(": ");

/** A footer link is plain text, with room round it for a finger where the pointer is coarse. */
const FOOTER_LINK =
  "text-foreground focus-visible:ring-ring -mx-1 inline-block rounded-sm px-1 py-1.5 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-hidden pointer-coarse:py-3";

/**
 * A link of the footer, the hero's rule for an address in plain text: Demo stays in the tab,
 * the others open a new one. A link with no address yet (`href: null` in `LINKS`) is a muted
 * entry with a "Soon" tag, `aria-disabled` and out of the tab order, not a link.
 */
function FooterLink({ entry }: { entry: (typeof LINKS)[number] }) {
  if (entry.href === null) {
    return (
      <span
        role="link"
        aria-disabled="true"
        className="text-muted-foreground inline-flex cursor-default items-center gap-2 py-1.5 select-none pointer-coarse:py-3"
      >
        {entry.label}
        <span
          aria-hidden
          className="bg-muted rounded-full px-2 py-1 text-xs leading-none"
        >
          Soon
        </span>
      </span>
    );
  }
  if (entry.href.startsWith("/")) {
    return (
      <Link href={entry.href} className={FOOTER_LINK}>
        {entry.label}
      </Link>
    );
  }
  return (
    <a
      href={entry.href}
      target="_blank"
      rel="noopener noreferrer"
      className={FOOTER_LINK}
    >
      {entry.label}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

function Footer() {
  return (
    <footer className="border-border border-t">
      <div className={cn(WIDE, "py-10 sm:py-12")}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-baseline lg:justify-between lg:gap-8">
          <div>
            <p className="font-display text-2xl leading-none tracking-[-0.01em]">
              {FOOTER_NAME}
            </p>
            <p className="text-muted-foreground mt-3 text-sm text-balance">
              <NoBreakHyphens text={FOOTER_TAGLINE} />
            </p>
          </div>
          <ul
            aria-label="Project links"
            className="flex flex-wrap gap-x-6 text-sm"
          >
            {LINKS.map((entry) => (
              <li key={entry.id}>
                <FooterLink entry={entry} />
              </li>
            ))}
          </ul>
        </div>
        <div className="border-border text-muted-foreground mt-8 flex flex-col gap-3 border-t pt-6 text-xs lg:flex-row lg:justify-between lg:gap-8">
          <ul className="flex flex-wrap gap-x-6">
            {AFFILIATIONS.map((affiliation) => (
              <li key={affiliation.name}>
                {affiliation.name} ({affiliation.place})
              </li>
            ))}
          </ul>
          <p>{DATASET.noncommercial}</p>
        </div>
      </div>
    </footer>
  );
}

/** What a search engine reads about the page: the project as a dataset, with its authors. */
const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "Dataset",
  name: "LayerWise",
  alternateName: TITLE,
  description: SUMMARY,
  url: `${SITE_URL}/`,
  creator: AUTHORS.map((author) => ({
    "@type": "Person",
    name: author.name,
  })),
  sameAs: SHOWN.filter((entry) => entry.id !== "demo").map(
    (entry) => entry.href,
  ),
  keywords: [
    "video bokeh",
    "depth of field",
    "synthetic video",
    "depth estimation",
    "optical flow",
    "alpha matting",
  ],
};

export default function HomePage() {
  return (
    <ViewerProvider>
      <div className={cn(newsreader.variable, "flex flex-1 flex-col")}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
        />
        <main className="flex-1">
          <Hero />
          <Abstract />
          <HowItWorks />
          <LayerwiseBokeh />
          <Streams />
          <Compare />
          <Results />
          <Dataset />
          <Citation />
        </main>
        <Footer />
      </div>
    </ViewerProvider>
  );
}
