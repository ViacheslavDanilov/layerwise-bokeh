import { expect, type Page, test } from "@playwright/test";
import { AFFILIATIONS, AUTHORS, LINKS } from "../src/content/site";

// The project page needs nothing from the API, so none of these tests generates a sequence
// or reads a library. They share the run's servers with smoke.spec.ts and nothing else.
// The 360 px overflow check for "/" lives in smoke.spec.ts, next to the one for "/demo".

const SECTIONS = [
  "Abstract",
  "How it works",
  "Streams",
  "Compare",
  "Results",
  "Dataset",
  "Citation",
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
  await page.locator("video").scrollIntoViewIfNeeded();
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
  const video = page.locator("video");
  await expect(video).toHaveJSProperty("paused", true);
  await page.getByRole("button", { name: "Play the video" }).click();
  await expect(video).toHaveJSProperty("paused", false);
  await expect(
    page.getByRole("button", { name: "Pause the video" }),
  ).toBeVisible();
});

test("never starts the hero clip when motion is reduced", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await countPlayCalls(page);
  await page.goto("/");
  await showHeroVideo(page);
  // A press at the wrong moment would come within a few frames; give it a quarter second.
  await page.waitForTimeout(250);
  await expect(page.locator("video")).toHaveJSProperty("paused", true);
  expect(await playCalls(page)).toBe(0);
  await expect(
    page.getByRole("button", { name: "Play the video" }),
  ).toBeVisible();
});

test("describes the diagram and scrolls it in its own box on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  const region = page.getByRole("region", { name: /Pipeline diagram/ });
  await expect(region).toHaveAttribute("tabindex", "0");
  await expect(region.getByRole("img")).toHaveAttribute("alt", /Stage A/);
  const scrolls = await region.evaluate(
    (el) => el.scrollWidth > el.clientWidth,
  );
  expect(scrolls).toBe(true);
});
