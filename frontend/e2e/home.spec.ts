import { expect, type Page, test } from "@playwright/test";
import { AFFILIATIONS, AUTHORS, LAYERS, LINKS } from "../src/content/site";

// The project page needs nothing from the API, so none of these tests generates a sequence
// or reads a library. They share the run's servers with smoke.spec.ts and nothing else.
// The 360 px overflow check for "/" lives in smoke.spec.ts, next to the one for "/demo".

const SECTIONS = [
  "Film",
  "Overview",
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
      affiliations.getByText(`${affiliation.name}, ${affiliation.country}`),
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

test("links only to what exists", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  for (const { label, href } of LINKS) {
    const link = main.getByRole("link", { name: label, exact: true });
    if (href === null) await expect(link).toHaveCount(0);
    else await expect(link.first()).toHaveAttribute("href", href);
  }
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

test("moves a before and after slider with the keyboard", async ({ page }) => {
  await page.goto("/");
  const slider = page
    .getByRole("slider", { name: /Compare sharp and bokeh/ })
    .first();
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
  const slider = page
    .getByRole("slider", { name: /Compare sharp and bokeh/ })
    .first();
  await slider.scrollIntoViewIfNeeded();
  const frame = slider.locator("xpath=..");
  await expect(frame).toHaveCSS("touch-action", "pan-y");

  const box = (await frame.boundingBox())!;
  const y = box.y + box.height * 0.8;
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

test("starts the hero clip from its Play button when autoplay is refused", async ({
  page,
}) => {
  // As iOS Low Power Mode does: play() fails until the visitor has pressed something.
  await page.addInitScript(() => {
    let pressed = false;
    document.addEventListener("pointerdown", () => (pressed = true), true);
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      if (!pressed) {
        return Promise.reject(new DOMException("refused", "NotAllowedError"));
      }
      return play.call(this);
    };
  });
  await page.goto("/");
  await showHeroVideo(page);
  const video = page.locator("video").first();
  await expect(video).toHaveJSProperty("paused", true);
  await page.getByRole("button", { name: "Play the looping clip" }).click();
  await expect(video).toHaveJSProperty("paused", false);
  await expect(
    page.getByRole("button", { name: "Pause the looping clip" }),
  ).toBeVisible();
});

test("lets the visitor scrub the hero clip, not only pause it", async ({
  page,
}) => {
  // Paused, so only the scrubber can move the time: a playing 3.3 s clip passes 2 s by itself.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await showHeroVideo(page);
  const video = page.locator("video").first();
  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => el.duration))
    .toBeGreaterThan(2);
  const slider = page.getByRole("slider", { name: "Seek the looping clip" });
  await expect(slider).toBeVisible();
  await slider.focus();
  await page.keyboard.press("End");
  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime))
    .toBeGreaterThan(2);
  await expect(video).toHaveJSProperty("paused", true);
});

test("steps the hero clip by a twentieth with the arrows and plays it with K", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await showHeroVideo(page);
  const video = page.locator("video").first();
  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => el.duration))
    .toBeGreaterThan(2);
  await page.getByRole("slider", { name: "Seek the looping clip" }).focus();
  await page.keyboard.press("ArrowRight");
  // 3.3 s / 20 is about 0.17 s; the scrubber's own step would be 0.01 s, under a frame.
  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime))
    .toBeGreaterThan(0.1);
  await page.keyboard.press("k");
  await expect(video).toHaveJSProperty("paused", false);
});

test("never starts the hero clip when motion is reduced", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await countPlayCalls(page);
  await page.goto("/");
  await showHeroVideo(page);
  // A press at the wrong moment would come within a few frames; give it a quarter second.
  await page.waitForTimeout(250);
  await expect(page.locator("video").first()).toHaveJSProperty("paused", true);
  expect(await playCalls(page)).toBe(0);
  await expect(
    page.getByRole("button", { name: "Play the looping clip" }),
  ).toBeVisible();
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

test("shows the layer-wise bokeh figure with its caption, and both figures load", async ({
  page,
}) => {
  const failed: string[] = [];
  page.on("requestfailed", (request) => failed.push(request.url()));
  page.on("response", (response) => {
    if (response.status() >= 400) failed.push(response.url());
  });
  await page.goto("/");
  const figure = page.getByRole("figure").filter({ hasText: LAYERS.caption });
  const image = figure.locator("img");
  await image.scrollIntoViewIfNeeded();
  await expect(image).toBeVisible();
  await expect(
    figure.getByRole("button", { name: `Open full size: ${LAYERS.alt}` }),
  ).toBeVisible();
  await expect(figure.getByText(LAYERS.caption)).toBeVisible();
  const diagram = page.getByRole("region", { name: /Pipeline diagram/ });
  await diagram.locator("img").scrollIntoViewIfNeeded();
  for (const img of [image, diagram.locator("img")]) {
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);
  }
  expect(failed.filter((url) => url.includes("/diagrams/"))).toEqual([]);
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

test("opens a before and after pair and flips between its frames", async ({
  page,
}) => {
  await page.goto("/");
  const open = page.getByRole("button", {
    name: /Open the sharp and bokeh frames full size, example 1/,
  });
  await open.scrollIntoViewIfNeeded();
  await open.click();
  const viewer = page.getByRole("dialog", { name: "Picture viewer" });
  await expect(viewer.getByText("1 / 2")).toBeVisible();
  await expect(viewer.getByText("Sharp", { exact: true })).toBeVisible();
  await expect(viewer.getByRole("img")).toHaveAttribute(
    "src",
    "/media/slider-1-sharp.webp",
  );
  await page.keyboard.press("ArrowRight");
  await expect(viewer.getByText("Bokeh", { exact: true })).toBeVisible();
  await expect(viewer.getByRole("img")).toHaveAttribute(
    "src",
    "/media/slider-1-bokeh.webp",
  );
  // There is nothing past the last one.
  await page.keyboard.press("ArrowRight");
  await expect(viewer.getByText("2 / 2")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
});

test("fetches nothing of the film until Play, then plays it from the controls and the keyboard", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/media/film.mp4")) requests.push(request.url());
  });
  await page.goto("/");
  const film = page.getByRole("region", { name: "Film" });
  await film.scrollIntoViewIfNeeded();
  const video = film.locator("video");
  await expect(video).toHaveAttribute("preload", "none");
  await page.waitForTimeout(750);
  expect(requests).toHaveLength(0);
  // No bar yet, only a Play button on the poster.
  await expect(film.getByRole("group", { name: /Controls for/ })).toHaveCount(
    0,
  );

  await film.getByRole("button", { name: "Play the film" }).click();
  await expect.poll(() => requests.length).toBeGreaterThan(0);
  await expect(video).toHaveJSProperty("paused", false);
  // The bar took the Play button's place, with the keyboard's focus.
  const pause = film.getByRole("button", { name: "Pause the film" });
  await expect(pause).toBeFocused();
  await expect(
    film.getByRole("button", { name: "Mute the film" }),
  ).toBeVisible();
  await expect(
    film.getByRole("slider", { name: "Seek the film" }),
  ).toBeVisible();

  await pause.click();
  await expect(video).toHaveJSProperty("paused", true);
  await expect(
    film.getByRole("button", { name: "Play the film" }),
  ).toBeVisible();

  // Space and K play and pause from anywhere inside the player.
  await page.keyboard.press("k");
  await expect(video).toHaveJSProperty("paused", false);
  await page.keyboard.press("k");
  await expect(video).toHaveJSProperty("paused", true);
  const start = await video.evaluate((el: HTMLVideoElement) => el.currentTime);
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime))
    .toBeGreaterThan(start + 4);
  await page.keyboard.press("ArrowLeft");
  await expect
    .poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime))
    .toBeLessThan(start + 1);
  await page.keyboard.press("m");
  await expect(video).toHaveJSProperty("muted", true);
  await expect(
    film.getByRole("button", { name: "Unmute the film" }),
  ).toBeVisible();
});

test("gives the film a transcript of its voice-over", async ({ page }) => {
  await page.goto("/");
  const film = page.getByRole("region", { name: "Film" });
  await expect(
    film.getByText("voice-over", { exact: false }).first(),
  ).toBeVisible();
  const transcript = film.getByText("Transcript of the voice-over");
  await transcript.click();
  await expect(film.getByText("Real video records neither.")).toBeVisible();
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
