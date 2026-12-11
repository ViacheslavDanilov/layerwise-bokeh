import { expect, type Page, test } from "@playwright/test";
import {
  AFFILIATIONS,
  AUTHORS,
  COMPARE_CLIPS,
  CONCEPT,
  LAYERS,
  LINKS,
  PIPELINE,
} from "../src/content/site";

// The project page needs nothing from the API, so none of these tests generates a sequence
// or reads a library. They share the run's servers with smoke.spec.ts and nothing else.
// The 360 px overflow check for "/" lives in smoke.spec.ts, next to the one for "/demo".

const SECTIONS = [
  "Abstract",
  "Pipeline",
  "Streams",
  "Compare",
  "Results",
  "Dataset",
  "Cite",
];

/** Count calls to `HTMLMediaElement.play`, so a test can tell "never tried" from "could not". */
async function countPlayCalls(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __plays: number };
    w.__plays = 0;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      w.__plays += 1;
      return play.call(this);
    };
  });
}

const playCalls = (page: Page) =>
  page.evaluate(() => (window as unknown as { __plays: number }).__plays);

/** Scroll the hero clip into view and let the observers and effects settle. */
async function showHeroVideo(page: Page) {
  await page.locator("video").first().scrollIntoViewIfNeeded();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

test("names the authors and both affiliations", async ({ page }) => {
  await page.goto("/");
  const authors = page.getByRole("list", { name: "Authors" });
  await expect(authors.getByRole("listitem")).toHaveCount(AUTHORS.length);
  for (const author of AUTHORS) {
    await expect(authors.getByText(author.name)).toBeVisible();
  }
  const affiliations = page.getByRole("list", { name: "Affiliations" });
  for (const affiliation of AFFILIATIONS) {
    await expect(
      affiliations.getByText(`${affiliation.name}, ${affiliation.place}`),
    ).toBeVisible();
  }
});

test("has a heading for each section, in order", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "LayerWise",
  );
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(SECTIONS);
});

test("puts the film in the Abstract, with no caption and no transcript", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Film" })).toHaveCount(0);
  const abstract = page.getByRole("region", { name: "Abstract" });
  const paragraphs = abstract.locator("p");
  const film = abstract.locator("video");
  await expect(film).toHaveCount(1);
  await expect(paragraphs.last()).toBeVisible();
  // The film sits below the abstract's last paragraph.
  const last = (await paragraphs.last().boundingBox())!;
  const player = (await film.boundingBox())!;
  expect(player.y).toBeGreaterThan(last.y + last.height);
  await expect(page.getByText(/transcript/i)).toHaveCount(0);
  await expect(page.locator("details")).toHaveCount(0);
});

/** An accessible name that may carry the new-tab notice screen readers hear. */
const named = (label: string) =>
  new RegExp(`^${label}( \\(opens in a new tab\\))?$`);

test("links only to what exists", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  for (const { label, href } of LINKS) {
    const link = main.getByRole("link", { name: named(label) });
    if (href === null) await expect(link).toHaveCount(0);
    else await expect(link.first()).toHaveAttribute("href", href);
  }
});

test("opens every external link in a new tab, and the demo in the same one", async ({
  page,
}) => {
  await page.goto("/");
  const main = page.getByRole("main");
  for (const { label, href } of LINKS) {
    if (href === null) continue;
    const links = main.getByRole("link", { name: named(label) });
    const external = href.startsWith("http");
    // The hero and the Dataset section both have a Dataset and a Code button.
    expect(await links.count()).toBeGreaterThan(0);
    for (const link of await links.all()) {
      if (external) {
        await expect(link).toHaveAttribute("target", "_blank");
        await expect(link).toHaveAttribute("rel", /noopener/);
        await expect(link).toHaveAttribute("rel", /noreferrer/);
        await expect(link).toHaveAccessibleName(
          `${label} (opens in a new tab)`,
        );
      } else {
        await expect(link).not.toHaveAttribute("target", /.+/);
        await expect(link).toHaveAccessibleName(label);
      }
    }
  }
  // A press really opens a tab, and the page stays where it is.
  await page
    .context()
    .route("https://github.com/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<title>code</title>" }),
    );
  const [popup] = await Promise.all([
    page.waitForEvent("popup"),
    main
      .getByRole("link", { name: named("Code") })
      .first()
      .click(),
  ]);
  expect(popup.url()).toContain("github.com");
  await expect(page).toHaveURL(/\/$/);
});

test("opens the demo from the first screen and comes back", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("main")
    .getByRole("link", { name: "Demo", exact: true })
    .click();
  await expect(page).toHaveURL(/\/demo$/);
  await page.getByRole("link", { name: "Project", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("names the tab LayerWise on both pages, each with its own canonical address", async ({
  page,
}) => {
  for (const path of ["/", "/demo"]) {
    await page.goto(path);
    await expect(page).toHaveTitle("LayerWise");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      path === "/" ? /:\d+\/?$/ : /\/demo$/,
    );
  }
});

test("has one header on both pages, with the brand at the left and the nav at the right", async ({
  page,
}) => {
  // The nav's box on each page, at a laptop's width and a phone's.
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const seen: { right: number; top: number; brand: number }[] = [];
    for (const path of ["/", "/demo"]) {
      await page.goto(path);
      const header = page.getByRole("banner");
      const brand = header.getByRole("link", { name: "LayerWise" });
      await expect(brand).toHaveAttribute("href", "/");
      const nav = header.getByRole("navigation", { name: "Site" });
      await expect(nav.getByRole("link", { name: "Demo" })).toBeVisible();
      const last = (await nav.getByRole("link").last().boundingBox())!;
      const first = (await brand.boundingBox())!;
      seen.push({
        right: last.x + last.width,
        top: last.y,
        brand: first.x + first.width / 2,
      });
      // The nav is the last thing in the header's first row, at its far right.
      expect(last.x + last.width).toBeCloseTo(width - 24, 0);
      expect(first.x + first.width).toBeLessThan(last.x);
    }
    expect(Math.abs(seen[0].right - seen[1].right)).toBeLessThan(1);
    expect(Math.abs(seen[0].top - seen[1].top)).toBeLessThan(1);
  }
  // The demo names itself for a screen reader, now that its brand is a link.
  await page.goto("/demo");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "LayerWise demo",
  );
});

test("sets the body text justified and hyphenated, and the hero's summary centered", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const abstract = page.getByRole("region", { name: "Abstract" }).locator("p");
  await expect(abstract.first()).toHaveCSS("text-align", "justify");
  await expect(abstract.first()).toHaveCSS("hyphens", "auto");
  const hero = page.locator('section[aria-labelledby="title"]');
  await expect(hero.locator("p")).toHaveCSS("text-align", "center");
  // The caption under the layers figure and the streams' intro are body text too.
  await expect(
    page
      .getByRole("figure")
      .filter({ hasText: LAYERS.caption })
      .locator("figcaption"),
  ).toHaveCSS("text-align", "justify");
});

/** The compare video's divider, the page's one before and after slider. */
const divider = (page: Page) =>
  page.getByRole("slider", { name: "Compare sharp and bokeh, video" });

test("moves the before and after divider with the keyboard", async ({
  page,
}) => {
  await page.goto("/");
  const slider = divider(page);
  await slider.scrollIntoViewIfNeeded();
  await slider.focus();
  await expect(slider).toHaveAttribute("aria-valuemin", "0");
  await expect(slider).toHaveAttribute("aria-valuemax", "100");
  await expect(slider).toHaveAttribute("aria-orientation", "horizontal");
  await expect(slider).toHaveAttribute("aria-valuenow", "50");

  await slider.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuenow", "52");
  await slider.press("Shift+ArrowLeft");
  await expect(slider).toHaveAttribute("aria-valuenow", "42");
  await slider.press("PageUp");
  await expect(slider).toHaveAttribute("aria-valuenow", "52");

  await slider.press("End");
  await expect(slider).toHaveAttribute("aria-valuenow", "100");
  await slider.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuenow", "100");
  await slider.press("Home");
  await expect(slider).toHaveAttribute("aria-valuenow", "0");
  await slider.press("ArrowLeft");
  await expect(slider).toHaveAttribute("aria-valuenow", "0");
});

test("drags the divider with a pointer, even outside its frame, and keeps pan-y for touch", async ({
  page,
}) => {
  await page.goto("/");
  const slider = divider(page);
  await slider.scrollIntoViewIfNeeded();
  const frame = slider.locator("xpath=..");
  await expect(frame).toHaveCSS("touch-action", "pan-y");

  const box = (await frame.boundingBox())!;
  const y = box.y + box.height * 0.7;
  await page.mouse.move(box.x + box.width * 0.5, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.25, y, { steps: 4 });
  await expect(slider).toHaveAttribute("aria-valuenow", "25");
  // The pointer is captured, so leaving the frame still moves the divider, to its end.
  await page.mouse.move(box.x - 80, y, { steps: 4 });
  await expect(slider).toHaveAttribute("aria-valuenow", "0");
  await page.mouse.up();
  await page.mouse.move(box.x + box.width * 0.6, y);
  await expect(slider).toHaveAttribute("aria-valuenow", "0");
  // A drag that began on the picture leaves the handle focused, so the keys go on from there.
  await expect(slider).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuenow", "2");
});

test("plays the hero clip while it is on screen", async ({ page }) => {
  await countPlayCalls(page);
  await page.goto("/");
  await showHeroVideo(page);
  await expect.poll(() => playCalls(page)).toBeGreaterThan(0);
});

test("gives the hero clip the browser's own controls and no bar of ours", async ({
  page,
}) => {
  await page.goto("/");
  await showHeroVideo(page);
  const video = page.locator("video").first();
  await expect(video).toHaveJSProperty("controls", true);
  await expect(video).toHaveJSProperty("muted", true);
  await expect(video).toHaveJSProperty("loop", true);
  // No bar of ours over it: the compare video's is the only one on the page.
  const hero = page.locator('section[aria-labelledby="title"]');
  await expect(hero.getByRole("group", { name: /Controls for/ })).toHaveCount(
    0,
  );
  await expect(hero.getByRole("button")).toHaveCount(0);
});

test("pauses the hero clip off screen, and a visitor's own pause or play wins", async ({
  page,
}) => {
  await page.goto("/");
  await showHeroVideo(page);
  const video = page.locator("video").first();
  await expect(video).toHaveJSProperty("paused", false);

  // Off screen the gate pauses it, and on screen it plays again by itself.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(video).toHaveJSProperty("paused", true);
  await showHeroVideo(page);
  await expect(video).toHaveJSProperty("paused", false);

  // What the native pause button does: the page's own pause is told apart from it.
  await video.evaluate((el: HTMLVideoElement) => el.pause());
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await showHeroVideo(page);
  await page.waitForTimeout(400);
  await expect(video).toHaveJSProperty("paused", true);

  // And the native play button brings it back, which off screen and on again keeps.
  await video.evaluate((el: HTMLVideoElement) => el.play());
  await expect(video).toHaveJSProperty("paused", false);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(video).toHaveJSProperty("paused", true);
  await showHeroVideo(page);
  await expect(video).toHaveJSProperty("paused", false);
});

test("keeps a visitor's pause of the hero clip made while only its controls showed", async ({
  page,
}) => {
  await page.goto("/");
  await showHeroVideo(page);
  const video = page.locator("video").first();
  await expect(video).toHaveJSProperty("paused", false);

  // Scrolled until only the bottom 5 percent shows, the native bar's strip: the gate pauses.
  const box = (await video.boundingBox())!;
  await page.evaluate(
    (top) => window.scrollTo(0, window.scrollY + top),
    box.y + box.height * 0.95,
  );
  await expect(video).toHaveJSProperty("paused", true);
  // The visitor plays it there, then pauses it, both with the native buttons.
  await video.evaluate((el: HTMLVideoElement) => el.play());
  await expect(video).toHaveJSProperty("paused", false);
  await video.evaluate((el: HTMLVideoElement) => el.pause());

  // Back on screen, their pause stands.
  await showHeroVideo(page);
  await page.waitForTimeout(400);
  await expect(video).toHaveJSProperty("paused", true);
});

test("never starts the hero clip when motion is reduced, and plays it when asked", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await countPlayCalls(page);
  await page.goto("/");
  await showHeroVideo(page);
  // A press at the wrong moment would come within a few frames; give it a quarter second.
  await page.waitForTimeout(250);
  const video = page.locator("video").first();
  await expect(video).toHaveJSProperty("paused", true);
  await expect(video).toHaveJSProperty("controls", true);
  expect(await playCalls(page)).toBe(0);
  // The native play button is the visitor's own press, and the clip then plays.
  await video.evaluate((el: HTMLVideoElement) => el.play());
  await expect(video).toHaveJSProperty("paused", false);
});

test("describes the diagram and scrolls it in its own box on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  const region = page.getByRole("region", { name: /Pipeline diagram/ });
  await expect(region).toHaveAttribute("tabindex", "0");
  await expect(
    region.getByRole("button", { name: /Open full size: .*Stage A/ }),
  ).toBeVisible();
  const scrolls = await region.evaluate(
    (el) => el.scrollWidth > el.clientWidth,
  );
  expect(scrolls).toBe(true);
});

test("shows both bokeh captions and loads all three pipeline figures", async ({
  page,
}) => {
  const failed: string[] = [];
  page.on("requestfailed", (request) => failed.push(request.url()));
  page.on("response", (response) => {
    if (response.status() >= 400) failed.push(response.url());
  });
  await page.goto("/");
  const pipeline = page.getByRole("region", { name: "Pipeline", exact: true });
  for (const { alt, caption } of [CONCEPT, LAYERS]) {
    const figure = pipeline.getByRole("figure").filter({ hasText: caption });
    await expect(figure.locator("figcaption")).toHaveText(caption);
    await expect(
      figure.getByRole("button", { name: `Open full size: ${alt}` }),
    ).toBeVisible();
  }
  const images = pipeline.locator("img");
  await expect(images).toHaveCount(3);
  for (const img of await images.all()) {
    await img.scrollIntoViewIfNeeded();
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);
  }
  expect(failed.filter((url) => url.includes("/diagrams/"))).toEqual([]);
});

test("caps the width and height of each pipeline figure at 1440 by 900", async ({
  page,
}) => {
  const viewportHeight = 900;
  await page.setViewportSize({ width: 1440, height: viewportHeight });
  await page.goto("/");
  const pipeline = page.getByRole("region", { name: "Pipeline", exact: true });
  const figures = [
    { src: PIPELINE.diagram.src, maxWidth: 736 },
    { src: CONCEPT.src, maxWidth: 960 },
    { src: LAYERS.src, maxWidth: 896 },
  ];
  for (const { src, maxWidth } of figures) {
    const image = pipeline.locator(`img[src="${src}"]`);
    await image.scrollIntoViewIfNeeded();
    await expect
      .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);
    const { width, height, ratio } = await image.evaluate(
      (img: HTMLImageElement) => {
        const { width, height } = img.getBoundingClientRect();
        return { width, height, ratio: img.naturalWidth / img.naturalHeight };
      },
    );
    // The window is wide enough for every cap, so each figure shows at exactly its cap.
    expect(width, src).toBeCloseTo(maxWidth, 0);
    expect(width / height, src).toBeCloseTo(ratio, 2);
    expect(height, src).toBeLessThanOrEqual(viewportHeight * 0.8);
  }
});

test("opens the concept figure and pages through all three pipeline figures", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: `Open full size: ${CONCEPT.alt}` })
    .click();

  const viewer = page.getByRole("dialog", { name: "Picture viewer" });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByText("2 / 3")).toBeVisible();
  await expect(viewer.getByRole("img", { name: CONCEPT.alt })).toHaveAttribute(
    "src",
    CONCEPT.src,
  );
  await expect(
    viewer.getByText(CONCEPT.caption, { exact: true }),
  ).toBeVisible();

  await page.keyboard.press("ArrowLeft");
  await expect(viewer.getByText("1 / 3")).toBeVisible();
  await expect(
    viewer.getByRole("img", { name: PIPELINE.diagram.alt }),
  ).toHaveAttribute("src", PIPELINE.diagram.src);

  await page.keyboard.press("ArrowRight");
  await expect(viewer.getByText("2 / 3")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(viewer.getByText("3 / 3")).toBeVisible();
  await expect(viewer.getByRole("img", { name: LAYERS.alt })).toHaveAttribute(
    "src",
    LAYERS.src,
  );
});

test("opens a stream full size, zooms and pages, and closes back onto its picture", async ({
  page,
}) => {
  await page.goto("/");
  const thumbnail = page.getByRole("button", {
    name: /Open full size: All in focus/,
  });
  await thumbnail.scrollIntoViewIfNeeded();
  const scrolled = await page.evaluate(() => window.scrollY);
  await thumbnail.click();

  const viewer = page.getByRole("dialog", { name: "Picture viewer" });
  await expect(viewer).toBeVisible();
  // Focus is inside, on Close, and stays inside however the Tab key is used.
  await expect(viewer.getByRole("button", { name: "Close" })).toBeFocused();
  for (let press = 0; press < 12; press++) {
    await page.keyboard.press(press % 2 ? "Shift+Tab" : "Tab");
    expect(
      await page.evaluate(() => document.activeElement?.closest("dialog")),
    ).not.toBeNull();
  }

  // The large file opens, and the arrow keys page through the six streams.
  await expect(
    viewer.getByRole("img", { name: /All in focus/ }),
  ).toHaveAttribute("src", "/media/allinfocus-full.webp");
  await expect(viewer.getByText("1 / 6")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(viewer.getByText("2 / 6")).toBeVisible();
  await expect(viewer.getByRole("img", { name: /Bokeh stream/ })).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(viewer.getByText("1 / 6")).toBeVisible();

  // The wheel zooms the picture about the pointer, and the page behind does not move.
  const picture = viewer.locator("[data-viewer-image]");
  const zoom = viewer.getByRole("button", { name: /^Zoom .*whole picture/ });
  await expect(zoom).toHaveText("1×");
  const fitted = await picture.evaluate((el) => el.style.transform);
  await page.mouse.move(720, 420);
  await page.mouse.wheel(0, -500);
  await expect
    .poll(() => picture.evaluate((el) => el.style.transform))
    .not.toBe(fitted);
  await expect(zoom).not.toHaveText("1×");
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
  await expect(page.locator("html")).toHaveCSS("overflow", "hidden");

  // The keys, then a double click, between the whole picture and a closer look.
  await page.keyboard.press("0");
  await expect(zoom).toHaveText("1×");
  await page.keyboard.press("+");
  await expect(zoom).toHaveText("2×");
  await page.keyboard.press("-");
  await expect(zoom).toHaveText("1×");
  await page.mouse.dblclick(720, 420);
  await expect(zoom).toHaveText("3×");
  await page.mouse.dblclick(720, 420);
  await expect(zoom).toHaveText("1×");

  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  await expect(thumbnail).toBeFocused();
  await expect(page.locator("html")).not.toHaveCSS("overflow", "hidden");
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
});

test("closes the viewer with its Close button and on a click beside the picture", async ({
  page,
}) => {
  await page.goto("/");
  const thumbnail = page.getByRole("button", { name: /Open full size: Alpha/ });
  await thumbnail.scrollIntoViewIfNeeded();
  const viewer = page.getByRole("dialog", { name: "Picture viewer" });
  await thumbnail.click();
  await expect(viewer.getByText("4 / 6")).toBeVisible();
  await viewer.getByRole("button", { name: "Close" }).click();
  await expect(viewer).toBeHidden();
  await expect(thumbnail).toBeFocused();

  await thumbnail.click();
  await expect(viewer).toBeVisible();
  await page.mouse.click(20, 300);
  await expect(viewer).toBeHidden();
});

test("eases the viewer's button zoom, and not when motion is reduced", async ({
  page,
}) => {
  await page.goto("/");
  const thumbnail = page.getByRole("button", {
    name: /Open full size: Disparity/,
  });
  await thumbnail.scrollIntoViewIfNeeded();
  await thumbnail.click();
  const viewer = page.getByRole("dialog", { name: "Picture viewer" });
  const picture = viewer.locator("[data-viewer-image]");
  const zoomIn = viewer.getByRole("button", { name: "Zoom in" });
  const zoomOut = viewer.getByRole("button", { name: "Zoom out" });
  await expect(viewer).not.toHaveCSS("animation-name", "none");

  await zoomIn.click();
  await expect(picture).toHaveAttribute("data-smooth", "");
  await expect(picture).toHaveCSS("transition-duration", "0.2s");
  // Dragging follows the pointer with no easing at all.
  const box = (await picture.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, {
    steps: 3,
  });
  await expect(picture).not.toHaveAttribute("data-smooth", "");
  await page.mouse.up();

  await page.emulateMedia({ reducedMotion: "reduce" });
  await zoomOut.click();
  await expect(picture).not.toHaveAttribute("data-smooth", "");
  await expect(viewer).toHaveCSS("animation-name", "none");
});

test("fetches nothing of the film until Play, then plays it with the browser's controls", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/media/film.mp4")) requests.push(request.url());
  });
  await page.goto("/");
  const abstract = page.getByRole("region", { name: "Abstract" });
  const video = abstract.locator("video");
  await video.scrollIntoViewIfNeeded();
  await expect(video).toHaveAttribute("preload", "none");
  // The native bar, and no bar of ours or Play button over the poster.
  await expect(video).toHaveJSProperty("controls", true);
  await expect(abstract.getByRole("button")).toHaveCount(0);
  await expect(
    abstract.getByRole("group", { name: /Controls for/ }),
  ).toHaveCount(0);
  await page.waitForTimeout(750);
  expect(requests).toHaveLength(0);

  // What the native Play button does: the file is asked for only then, and the video plays.
  await video.evaluate((el: HTMLVideoElement) => el.play());
  await expect.poll(() => requests.length).toBeGreaterThan(0);
  await expect(video).toHaveJSProperty("paused", false);
  await video.evaluate((el: HTMLVideoElement) => el.pause());
  await expect(video).toHaveJSProperty("paused", true);
});

/** Both compare clips' current times, in seconds. */
const compareTimes = (page: Page) =>
  page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLVideoElement>(
        'section[aria-labelledby="compare-title"] video',
      ),
    ].map((video) => video.currentTime),
  );

test("loads the compare clips only near the section, and plays both on one clock", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/media/night-")) requests.push(request.url());
  });
  await page.goto("/");
  await page.waitForTimeout(750);
  expect(requests).toHaveLength(0);

  const compare = page.getByRole("region", { name: "Compare" });
  const bar = compare.getByRole("group", {
    name: "Controls for the comparison",
  });
  await bar.scrollIntoViewIfNeeded();
  await expect
    .poll(() => requests.some((url) => url.endsWith(".mp4")))
    .toBe(true);
  const videos = compare.locator("video");
  await expect(videos).toHaveCount(2);
  // It plays by itself while visible; pause it and seek with the keyboard.
  await expect(videos.first()).toHaveJSProperty("paused", false);
  await bar.getByRole("button", { name: "Pause the comparison" }).click();
  await expect(videos.first()).toHaveJSProperty("paused", true);
  await expect(videos.last()).toHaveJSProperty("paused", true);

  const seek = bar.getByRole("slider", { name: "Seek the comparison" });
  await seek.focus();
  const [before] = await compareTimes(page);
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(async () => {
      const [first, second] = await compareTimes(page);
      return first > before + 0.05 && Math.abs(first - second) < 0.05;
    })
    .toBe(true);
  await page.keyboard.press("Home");
  await expect
    .poll(async () => {
      const [first, second] = await compareTimes(page);
      return first < 0.05 && Math.abs(first - second) < 0.05;
    })
    .toBe(true);

  // K plays both, and they stay together while they play.
  await page.keyboard.press("k");
  await expect(videos.first()).toHaveJSProperty("paused", false);
  await expect(videos.last()).toHaveJSProperty("paused", false);
  await page.waitForTimeout(800);
  const [first, second] = await compareTimes(page);
  expect(Math.abs(first - second)).toBeLessThan(0.1);
});

test("chooses another sequence under the clip and fetches only the chosen one", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    const match = request
      .url()
      .match(/\/media\/(night|sea|blossom)-(?:allinfocus|bokeh)\.mp4/);
    if (match) requests.push(match[1]);
  });
  await page.goto("/");
  const compare = page.getByRole("region", { name: "Compare" });
  const picker = compare.getByRole("group", { name: "Sequence" });
  await picker.scrollIntoViewIfNeeded();
  const buttons = picker.getByRole("button");
  await expect(buttons).toHaveText(COMPARE_CLIPS.map((clip) => clip.label));
  await expect(
    picker.getByRole("button", { name: COMPARE_CLIPS[0].label }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => requests.includes("night")).toBe(true);
  expect(requests.filter((name) => name !== "night")).toEqual([]);

  // Moved off the middle, so the reset below shows the remount.
  await divider(page).focus();
  await page.keyboard.press("End");
  await expect(divider(page)).toHaveAttribute("aria-valuenow", "100");

  // The keyboard works the buttons: focus, then Enter. The video remounts on the new clip.
  const sea = picker.getByRole("button", { name: "Sea" });
  await sea.focus();
  await page.keyboard.press("Enter");
  await expect(sea).toHaveAttribute("aria-pressed", "true");
  await expect(
    picker.getByRole("button", { name: "Fireworks" }),
  ).toHaveAttribute("aria-pressed", "false");
  const videos = compare.locator("video");
  await expect(videos).toHaveCount(2);
  await expect(videos.first()).toHaveAttribute("src", /sea-allinfocus\.mp4$/);
  await expect(videos.last()).toHaveAttribute("src", /sea-bokeh\.mp4$/);
  await expect.poll(() => requests.includes("sea")).toBe(true);
  // One divider, back in the middle, and the clip that was not chosen was never asked for.
  await expect(divider(page)).toHaveAttribute("aria-valuenow", "50");
  expect(requests).not.toContain("blossom");

  await picker.getByRole("button", { name: "Blossom" }).click();
  await expect(videos.first()).toHaveAttribute(
    "src",
    /blossom-allinfocus\.mp4$/,
  );
  await expect.poll(() => requests.includes("blossom")).toBe(true);
});

test("stops both compare clips on the same frame, however long they played", async ({
  page,
}) => {
  await page.goto("/");
  const compare = page.getByRole("region", { name: "Compare" });
  const videos = compare.locator("video");
  await compare
    .getByRole("group", { name: "Controls for the comparison" })
    .scrollIntoViewIfNeeded();
  await expect(videos.first()).toHaveJSProperty("paused", false);

  /** Equal times are not enough: a paused video shows the last frame it presented, and Chrome
   * skips a seek to the time a paused video already has. Both must be seeked to the middle of
   * a frame, which the clock's own time almost never is. */
  async function expectOneFrame() {
    await page.waitForTimeout(300);
    await expect(videos.first()).toHaveJSProperty("paused", true);
    await expect(videos.last()).toHaveJSProperty("paused", true);
    const [first, second] = await compareTimes(page);
    expect(Math.abs(first - second)).toBeLessThan(1 / 48);
    expect(Math.abs(((first * 24) % 1) - 0.5)).toBeLessThan(0.01);
  }

  // Pause with the key after different stretches of play, as a visitor does at any moment.
  await compare.getByRole("slider", { name: "Seek the comparison" }).focus();
  await page.keyboard.press("k");
  await expect(videos.first()).toHaveJSProperty("paused", true);
  for (const played of [700, 733, 781, 1019]) {
    await page.keyboard.press("k");
    await expect(videos.first()).toHaveJSProperty("paused", false);
    await page.waitForTimeout(played);
    await page.keyboard.press("k");
    await expect(videos.first()).toHaveJSProperty("paused", true);
    await expectOneFrame();
  }

  // A seek while paused moves the clock a twentieth of the 3.3 s clip, away from its nearer
  // end so the step is never cut short, and takes the other clip to the same time.
  const [before] = await compareTimes(page);
  const forward = before < 1.6;
  await page.keyboard.press(forward ? "ArrowRight" : "ArrowLeft");
  await page.waitForTimeout(300);
  const [first, second] = await compareTimes(page);
  expect(Math.abs(first - before)).toBeGreaterThan(0.1);
  expect(first > before).toBe(forward);
  expect(Math.abs(first - second)).toBeLessThan(1 / 48);

  // The page's own pause, when the section leaves the screen, stops them on one frame too.
  await page.keyboard.press("k");
  await expect(videos.first()).toHaveJSProperty("paused", false);
  await page.waitForTimeout(600);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(videos.first()).toHaveJSProperty("paused", true);
  await expectOneFrame();

  // Another clip, chosen with the picker, stops on one frame as well.
  const sea = compare.getByRole("button", { name: "Sea" });
  await sea.scrollIntoViewIfNeeded();
  await sea.click();
  await expect(videos.first()).toHaveAttribute("src", /sea-allinfocus\.mp4$/);
  await expect(videos.first()).toHaveJSProperty("paused", false);
  // Both new files have frames to show; a slow runner takes a while to fetch them.
  for (const video of [videos.first(), videos.last()]) {
    await expect
      .poll(() => video.evaluate((el: HTMLVideoElement) => el.readyState), {
        timeout: 20_000,
      })
      .toBeGreaterThanOrEqual(3);
  }
  await compare.getByRole("slider", { name: "Seek the comparison" }).focus();
  for (const played of [650, 917]) {
    await page.waitForTimeout(played);
    await page.keyboard.press("k");
    await expectOneFrame();
    await page.keyboard.press("k");
    await expect(videos.first()).toHaveJSProperty("paused", false);
  }
});

test("moves the compare video's divider with the keyboard without seeking", async ({
  page,
}) => {
  await page.goto("/");
  const handle = page.getByRole("slider", {
    name: "Compare sharp and bokeh, video",
  });
  await handle.scrollIntoViewIfNeeded();
  await handle.focus();
  const [before] = await compareTimes(page);
  await page.keyboard.press("ArrowRight");
  await expect(handle).toHaveAttribute("aria-valuenow", "52");
  // The arrows on the divider are the divider's, not the clip's.
  const [after] = await compareTimes(page);
  expect(Math.abs(after - before)).toBeLessThan(1);
});

test("offers fullscreen for the comparison only where the page can go fullscreen", async ({
  page,
}) => {
  const compare = page.getByRole("region", { name: "Compare" });
  const button = compare.getByRole("button", {
    name: "Fullscreen the comparison",
  });
  await page.goto("/");
  await expect(button).toBeVisible();

  // An iPhone: no Fullscreen API, only a video's own fullscreen, which would show one clip.
  await page.addInitScript(() => {
    Object.defineProperty(Document.prototype, "fullscreenEnabled", {
      get: () => false,
    });
    Object.defineProperty(HTMLVideoElement.prototype, "webkitEnterFullscreen", {
      value: () => {},
    });
  });
  await page.reload();
  await expect(
    compare
      .getByRole("button", { name: "Pause the comparison" })
      .or(compare.getByRole("button", { name: "Play the comparison" })),
  ).toBeVisible();
  await expect(button).toHaveCount(0);
});

test("never plays the compare clips by itself when motion is reduced", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await countPlayCalls(page);
  await page.goto("/");
  const compare = page.getByRole("region", { name: "Compare" });
  await compare
    .getByRole("group", { name: "Controls for the comparison" })
    .scrollIntoViewIfNeeded();
  await page.waitForTimeout(750);
  await expect(compare.locator("video").first()).toHaveJSProperty(
    "paused",
    true,
  );
  expect(await playCalls(page)).toBe(0);
  await compare.getByRole("button", { name: "Play the comparison" }).click();
  await expect(compare.locator("video").first()).toHaveJSProperty(
    "paused",
    false,
  );
  await expect(compare.locator("video").last()).toHaveJSProperty(
    "paused",
    false,
  );
});
