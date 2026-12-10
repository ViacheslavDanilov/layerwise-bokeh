import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import "@fontsource/instrument-serif/latin-400.css";
import { CitationBlock } from "@/components/home/citation-block";
import { CompareSlider } from "@/components/home/compare-slider";
import { CompareVideo } from "@/components/home/compare-video";
import { Zoomable, ViewerProvider } from "@/components/home/image-viewer";
import { LoopVideo } from "@/components/home/loop-video";
import { ResultsTable } from "@/components/home/results-table";
import { ScrollRegion } from "@/components/home/scroll-region";
import { VideoPlayer } from "@/components/home/video-player";
import { SiteNav } from "@/components/site-nav";
import { buttonVariants } from "@/components/ui/button";
import {
  ABSTRACT,
  AFFILIATIONS,
  AUTHORS,
  CITATION,
  COMPARE_INTRO,
  COMPARE_VIDEO,
  COMPARISON,
  DATASET,
  FILM,
  HERO,
  LAYERS,
  LINKS,
  PIPELINE,
  SLIDERS,
  SLIDERS_IMAGE,
  SPEED,
  STREAMS,
  STREAMS_FULL,
  STREAMS_IMAGE,
  STREAMS_INTRO,
  SUMMARY,
  TITLE,
} from "@/content/site";
import { SITE_URL } from "@/lib/site-url";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "LayerWise",
  alternates: { canonical: "/" },
};

/** The width of figures and tables; the reading column is narrower (see DESIGN.md). */
const WIDE = "mx-auto w-full max-w-[68rem] px-6";
const COLUMN = "mx-auto max-w-[42rem]";
const BODY = "text-[1.0625rem] leading-[1.7] text-pretty";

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

function LinkButton({
  href,
  primary,
  className,
  children,
}: {
  href: string;
  primary?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const classes = cn(
    buttonVariants({ variant: primary ? "default" : "outline" }),
    "h-10 px-5 text-sm",
    className,
  );
  return href.startsWith("/") ? (
    <Link href={href} className={classes}>
      {children}
    </Link>
  ) : (
    <a href={href} className={classes}>
      {children}
    </a>
  );
}

/** The links that have a URL: a missing one never renders a dead button. */
const SHOWN = LINKS.flatMap(({ id, label, href }) =>
  href === null ? [] : [{ id, label, href }],
);

function link(id: (typeof LINKS)[number]["id"]) {
  return SHOWN.find((entry) => entry.id === id);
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
      className={cn(
        WIDE,
        "hero-enter pt-12 pb-16 text-center sm:pt-20 sm:pb-24",
      )}
    >
      <h1 id="title" className="font-display tracking-[-0.01em]">
        {subtitle ? (
          <>
            <span className="block text-[3.5rem] leading-none sm:text-[5.5rem]">
              {name}
              <span className="sr-only">: </span>
            </span>
            <span className="mx-auto mt-4 block max-w-[26ch] font-sans text-[1.25rem] leading-[1.25] font-medium text-balance sm:mt-5 sm:max-w-[30ch] sm:text-[1.75rem]">
              <NoBreakHyphens text={subtitle} />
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
            {affiliation.name}, {affiliation.country}
          </li>
        ))}
      </ol>

      <ul className="mt-8 flex flex-wrap justify-center gap-3">
        {SHOWN.map((entry) => (
          <li key={entry.id}>
            <LinkButton href={entry.href} primary={entry.id === "demo"}>
              {entry.label}
            </LinkButton>
          </li>
        ))}
      </ul>

      <p className={cn(BODY, "mx-auto mt-9 max-w-[38rem] sm:text-lg")}>
        {SUMMARY}
      </p>

      <div className="mt-12 sm:mt-14">
        <LoopVideo
          src={HERO.video}
          poster={HERO.poster}
          width={HERO.width}
          height={HERO.height}
          label={HERO.label}
        />
      </div>
    </section>
  );
}

function Film() {
  return (
    <Section id="film" title="Film">
      <p className={cn(COLUMN, BODY, "mb-10 text-center")}>{FILM.text}</p>
      <VideoPlayer
        src={FILM.video}
        poster={FILM.poster}
        width={FILM.width}
        height={FILM.height}
        duration={FILM.duration}
        hasAudio
        label={FILM.label}
        subject="the film"
      />
      <details className="group mx-auto mt-8 max-w-[42rem]">
        <summary className="text-muted-foreground hover:text-foreground focus-visible:ring-ring mx-auto flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-sm text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#fafafa] focus-visible:outline-none motion-reduce:transition-none [&::-webkit-details-marker]:hidden">
          Transcript of the voice-over
          <ChevronDown
            aria-hidden
            className="size-4 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <ol className="mt-6 space-y-3">
          {FILM.transcript.map((line) => (
            <li key={line.at} className="flex gap-4">
              <span className="text-muted-foreground w-10 shrink-0 pt-0.5 text-right font-mono text-xs tabular-nums">
                {Math.floor(line.at / 60)}:
                {String(line.at % 60).padStart(2, "0")}
              </span>
              <span className="text-[0.9375rem] leading-relaxed text-pretty">
                {line.text}
              </span>
            </li>
          ))}
        </ol>
      </details>
    </Section>
  );
}

function Abstract() {
  return (
    <Section id="overview" title="Overview">
      <div className={cn(COLUMN, "space-y-5")}>
        {ABSTRACT.map((paragraph) => (
          <p key={paragraph} className={BODY}>
            {paragraph}
          </p>
        ))}
      </div>
    </Section>
  );
}

function HowItWorks() {
  const { diagram } = PIPELINE;
  return (
    <Section id="pipeline" title="Pipeline">
      <ScrollRegion label="Pipeline diagram, scrolls sideways on a narrow screen">
        {/* The box holds the minimum width, so the viewer can wrap the img inside it. */}
        <div className="mx-auto min-w-[45rem]">
          <Zoomable
            group="figures"
            src={diagram.src}
            alt={diagram.alt}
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
        </div>
      </ScrollRegion>
      <p className="text-muted-foreground mt-3 text-center text-xs md:hidden">
        Scroll sideways to see the whole diagram.
      </p>
      <figure className="mt-12 md:mt-16">
        <ScrollRegion label="Layer-wise bokeh figure, scrolls sideways on a narrow screen">
          <div className="mx-auto min-w-[45rem]">
            <Zoomable
              group="figures"
              src={LAYERS.src}
              alt={LAYERS.alt}
              caption={LAYERS.caption}
              width={LAYERS.width}
              height={LAYERS.height}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- an SVG drawn for the page */}
              <img
                src={LAYERS.src}
                alt=""
                width={LAYERS.width}
                height={LAYERS.height}
                loading="lazy"
                decoding="async"
                className="h-auto w-full"
              />
            </Zoomable>
          </div>
        </ScrollRegion>
        <p className="text-muted-foreground mt-3 text-center text-xs md:hidden">
          Scroll sideways to see the whole figure.
        </p>
        <figcaption
          className={cn(
            COLUMN,
            "text-muted-foreground mt-4 text-center text-[0.9375rem] leading-relaxed text-pretty",
          )}
        >
          {LAYERS.caption}
        </figcaption>
      </figure>
      <div className="mt-10 grid gap-5 md:grid-cols-2 md:gap-12">
        <p className={BODY}>{PIPELINE.stageA}</p>
        <p className={BODY}>{PIPELINE.stageB}</p>
      </div>
    </Section>
  );
}

function Streams() {
  return (
    <Section id="streams" title="Streams">
      <p className={cn(COLUMN, BODY, "mb-10 text-center")}>{STREAMS_INTRO}</p>
      <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {STREAMS.map((stream) => (
          <li key={stream.id}>
            <figure>
              <Zoomable
                group="streams"
                src={`/media/${stream.id}-full.webp`}
                preview={`/media/${stream.id}.webp`}
                alt={`${stream.label} stream of the example frame`}
                caption={`${stream.label}. ${stream.text}`}
                width={STREAMS_FULL.width}
                height={STREAMS_FULL.height}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- already sized WebP */}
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
      <p className={cn(COLUMN, BODY, "mb-10 text-center")}>{COMPARE_INTRO}</p>
      <CompareVideo
        sharp={COMPARE_VIDEO.sharp}
        bokeh={COMPARE_VIDEO.bokeh}
        width={COMPARE_VIDEO.width}
        height={COMPARE_VIDEO.height}
        duration={COMPARE_VIDEO.duration}
        label={COMPARE_VIDEO.label}
        handleLabel={COMPARE_VIDEO.handleLabel}
        className="mx-auto max-w-[max(20rem,min(44rem,calc(100svh-16rem)))]"
      />
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        {SLIDERS.map((pair, index) => (
          <CompareSlider
            key={pair.id}
            sharp={pair.sharp}
            bokeh={pair.bokeh}
            alt={pair.alt}
            label={`Compare sharp and bokeh, example ${index + 1} of ${SLIDERS.length}`}
            width={SLIDERS_IMAGE.width}
            height={SLIDERS_IMAGE.height}
            zoom={{
              group: pair.id,
              label: `Open the sharp and bokeh frames full size, example ${index + 1} of ${SLIDERS.length}`,
            }}
          />
        ))}
      </div>
    </Section>
  );
}

function Results() {
  return (
    <Section id="results" title="Results">
      <h3 className="mb-5 text-center text-base font-medium">Image quality</h3>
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
        <p key={text} className={cn(COLUMN, BODY, "mt-6 first:mt-8")}>
          {text}
        </p>
      ))}

      <h3 className="mt-16 mb-5 text-center text-base font-medium">Speed</h3>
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
  const dataset = link("dataset");
  const code = link("code");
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
      </div>
      <ul className="mt-10 flex flex-wrap justify-center gap-3">
        {dataset ? (
          <li>
            <LinkButton href={dataset.href} primary>
              Dataset
            </LinkButton>
          </li>
        ) : null}
        {code ? (
          <li>
            <LinkButton href={code.href}>Code</LinkButton>
          </li>
        ) : null}
      </ul>
    </Section>
  );
}

function Citation() {
  return (
    <Section id="cite" title="Cite">
      <div className={COLUMN}>
        <CitationBlock text={CITATION} />
      </div>
    </Section>
  );
}

function Footer() {
  return (
    <footer className="border-border border-t">
      <p className="text-muted-foreground mx-auto max-w-[68rem] px-6 py-8 text-center text-sm text-balance">
        {AFFILIATIONS.map((a) => `${a.name}, ${a.country}`).join("; ")}.{" "}
        {DATASET.noncommercial}{" "}
        <Link
          href="/demo"
          className="text-foreground focus-visible:ring-ring rounded-sm underline underline-offset-4 focus-visible:ring-2 focus-visible:outline-none"
        >
          Try the demo
        </Link>
      </p>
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
      <div className="flex min-h-full flex-1 flex-col">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
        />
        <header className="border-border flex items-baseline justify-between border-b px-6 py-4">
          <span className="text-lg font-medium tracking-tight">LayerWise</span>
          <SiteNav />
        </header>
        <main className="flex-1">
          <Hero />
          <Film />
          <Abstract />
          <HowItWorks />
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
