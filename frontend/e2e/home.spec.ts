import { statSync } from "node:fs";
import path from "node:path";
import {
  type CDPSession,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";
import {
  AFFILIATIONS,
  AUTHORS,
  CITATION,
  COMPARE_CLIPS,
  COMPARE_STRENGTHS,
  CONCEPT,
  DATASET,
  LAYERS,
  LINKS,
  PIPELINE,
  TITLE,
} from "../src/content/site";
import {
  clampView,
  MAX_ZOOM,
  panBy,
  viewTransform,
  WHOLE_FRAME,
  ZOOM_STEP,
  zoomAbout,
  zoomLabel,
} from "../src/components/home/zoom-math";

// The project page needs nothing from the API, so none of these tests generates a sequence
// or reads a library. They share the run's servers with smoke.spec.ts and nothing else.
// The 360 px overflow check for "/" lives in smoke.spec.ts, next to the one for "/demo".

const SECTIONS = [
  "Abstract",
  "Pipeline",
  "Layer-wise bokeh",
  "Streams",
  "Compare",
  "Results",
  "Dataset",
  "Cite",
];

/** The Pipeline and Layer-wise bokeh sections together: where the page's three figures are. */
const pipelineFigures = (page: Page) =>
  page.locator(
    "section[aria-labelledby='pipeline-title'], section[aria-labelledby='layerwise-title']",
  );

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
      affiliations.getByText(`${affiliation.name} (${affiliation.place})`),
    ).toBeVisible();
  }
});

test("shows each institution's logo under the affiliations, named after it and not a link", async ({
  page,
}) => {
  await page.goto("/");
  const hero = page.locator('section[aria-labelledby="title"]');
  const affiliations = hero.getByRole("list", { name: "Affiliations" });
  const logos = hero.getByRole("img");
  // One image per affiliation, in the list's order, each named after its institution.
  await expect(logos).toHaveCount(AFFILIATIONS.length);
  for (const [index, affiliation] of AFFILIATIONS.entries()) {
    const logo = logos.nth(index);
    await expect(logo).toHaveAccessibleName(affiliation.name);
    await expect(logo).toBeVisible();
    // The file is there and decoded, and it is drawn at the height the data gives.
    expect(
      await logo.evaluate((img: HTMLImageElement) => img.naturalWidth),
    ).toBeGreaterThan(0);
    const box = (await logo.boundingBox())!;
    expect(box.height).toBeCloseTo(affiliation.logo.shownHeight, 0);
    // The text of the list stays, so nothing is lost for a reader who cannot see the marks.
    await expect(
      affiliations.getByText(`${affiliation.name} (${affiliation.place})`),
    ).toBeVisible();
  }
  // Marks, not links: nothing wraps them and nothing in the row takes the keyboard.
  await expect(hero.locator("a:has(img), button:has(img)")).toHaveCount(0);
  // The row sits between the affiliations and the link buttons.
  const list = (await affiliations.boundingBox())!;
  const first = (await logos.first().boundingBox())!;
  const last = (await logos.last().boundingBox())!;
  const demo = (await hero
    .getByRole("link", { name: named("Demo") })
    .boundingBox())!;
  expect(first.y).toBeGreaterThanOrEqual(list.y + list.height);
  expect(last.y + last.height).toBeLessThanOrEqual(demo.y);
});

test("hides the institution logos in forced colors, where the list names them", async ({
  page,
}) => {
  // The files keep their own colors, and Huawei's near-black wordmark would vanish on a dark
  // forced-colors canvas, so the marks give way to the text that names the same institutions.
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/");
  const hero = page.locator('section[aria-labelledby="title"]');
  await expect(hero.locator("img")).toHaveCount(AFFILIATIONS.length);
  await expect(hero.locator("img").first()).toBeHidden();
  await expect(hero.locator("img").last()).toBeHidden();
  await expect(hero.getByRole("list", { name: "Affiliations" })).toBeVisible();
});

test("puts the Abstract directly after the hero and keeps the sections in order", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.locator("h1, h2")).toHaveText([TITLE, ...SECTIONS]);
  const abstract = main.getByRole("region", { name: "Abstract", exact: true });
  await expect(
    main.locator('section[aria-labelledby="title"] + section'),
  ).toHaveAttribute("aria-labelledby", "abstract-title");
  await expect(abstract.getByRole("heading", { level: 2 })).toBeInViewport();
});

test("keeps the hero free of summary text and video", async ({ page }) => {
  await page.goto("/");
  const hero = page.locator('section[aria-labelledby="title"]');
  await expect(hero).toBeVisible();
  await expect(hero.locator("p, video")).toHaveCount(0);
});

test("the hero has no entrance animation", async ({ page }) => {
  await page.goto("/");
  const hero = page.locator("main section").first();
  await expect(hero).toHaveCSS("animation-name", "none");
});

test("the header has no entrance animation, so a reload shows it still", async ({
  page,
}) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Site" });
  await expect(nav).toHaveCSS("animation-name", "none");
  await expect(nav).toHaveCSS("transform", "none");
  await expect(nav).toHaveCSS("opacity", "1");
});

test("sets the Abstract as the paper's three paragraphs", async ({ page }) => {
  await page.goto("/");
  const paragraphs = page
    .getByRole("region", { name: "Abstract" })
    .locator("p");
  await expect(paragraphs).toHaveText([
    /^Models for depth-aware video bokeh train on pairs .* thin structures such as hair\.$/,
    /^We present LayerWise, a two-stage pipeline .* change their order without colliding\.$/,
    /^We compare our layered bokeh renderer with four published ones\. .* are publicly available\.$/,
  ]);
  // The paper's figures, with their units kept to the number.
  await expect(paragraphs.nth(2)).toContainText(
    "On a single 32\u00a0GB GPU, it takes about 5\u00a0ms per frame at 1024 by 1024 pixels.",
  );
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
  await expect(abstract.locator("details, figcaption")).toHaveCount(0);
});

test("centers the film and caps its width at 736 pixels at 1440 by 900", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const abstract = page.getByRole("region", { name: "Abstract" });
  const film = abstract.locator("video");
  const player = film.locator("xpath=..");
  await expect(film).toBeVisible();
  const box = (await player.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(736);
  // Centered in the width the page lays out in: the window less the scrollbar's gutter.
  const usable = await page.evaluate(
    () => document.documentElement.getBoundingClientRect().width,
  );
  expect(box.x + box.width / 2).toBeCloseTo(usable / 2, 0);

  await page.setViewportSize({ width: 360, height: 740 });
  const paragraph = (await abstract.locator("p").first().boundingBox())!;
  expect((await player.boundingBox())!.width).toBeCloseTo(paragraph.width, 0);
});

/** An accessible name that may carry the new-tab notice screen readers hear. */
const named = (label: string) =>
  new RegExp(`^${label}( \\(opens in a new tab\\))?$`);

test("preloads the fonts and holds the text for them, the heading font on the home page only", async ({
  page,
}) => {
  const preloaded = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('link[rel="preload"][as="font"]')].map(
        (link) => link.getAttribute("href")!,
      ),
    );
  await page.goto("/");
  expect(
    (await preloaded()).filter((href) => /newsreader/i.test(href)),
  ).toHaveLength(1);
  // The headings are set in it, and it is there before the page settles.
  await expect(page.locator("h1")).toHaveCSS("font-family", /newsreader/i);
  // Both faces hold their text back until the file is there: with `swap` a stand-in showed and
  // the layout moved when the face arrived.
  await expect
    .poll(() =>
      page.evaluate(() =>
        ["newsreader", "geistsans"].map((name) =>
          [...document.fonts].some(
            (face) =>
              face.family.replace(/"/g, "").toLowerCase() === name &&
              face.status === "loaded" &&
              face.display === "block",
          ),
        ),
      ),
    )
    .toEqual([true, true]);
  await page.goto("/demo");
  expect(
    (await preloaded()).filter((href) => /newsreader/i.test(href)),
  ).toHaveLength(0);
});

test("links only to what exists", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  for (const { label, href } of LINKS) {
    const link = main.getByRole("link", { name: named(label) });
    if (href === null) await expect(link).toHaveCount(0);
    else await expect(link.first()).toHaveAttribute("href", href);
  }
});

test("keeps the link buttons in the hero row only", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  const dataset = page.getByRole("region", { name: "Dataset" });
  await expect(dataset.getByRole("link")).toHaveCount(0);
  await expect(dataset.getByRole("button")).toHaveCount(0);
  for (const { label, href } of LINKS) {
    if (href === null) continue;
    await expect(main.getByRole("link", { name: named(label) })).toHaveCount(1);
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

/**
 * The footer closes the page: the project's name and what it does, a column of the page's
 * sections and one of the hero's links, the copyright line, and the name again, large and
 * faded, as decoration. All of it sits under the page's one `contentinfo` landmark.
 */
test.describe("the footer", () => {
  const [NAME, ...REST] = TITLE.split(": ");
  const SECTION_LINKS = [
    "Pipeline",
    "Streams",
    "Compare",
    "Results",
    "Dataset",
  ];
  /** The big name: the footer's second copy of it, the one a screen reader never reaches. */
  const wordmark = (page: Page) =>
    page.getByRole("contentinfo").locator("p[aria-hidden='true']");

  test("is the page's contentinfo landmark and comes after the main content", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("contentinfo")).toHaveCount(1);
    await expect(page.locator("main + footer")).toHaveCount(1);
    await expect(page.getByRole("main").getByRole("contentinfo")).toHaveCount(
      0,
    );
    // The name is not a heading, so the page's outline ends with its last section.
    await expect(
      page.getByRole("contentinfo").getByRole("heading"),
    ).toHaveCount(0);
  });

  test("keeps the copyright line level with the last link on a desktop and under the columns on a phone", async ({
    browser,
    baseURL,
  }) => {
    for (const [width, level, touch] of [
      [1440, true, false],
      [768, true, false],
      [768, true, true],
      [390, false, false],
    ] as const) {
      const context = await browser.newContext({
        baseURL,
        hasTouch: touch,
        isMobile: touch,
        viewport: { width, height: 900 },
      });
      try {
        const page = await context.newPage();
        await page.goto("/");
        const footer = page.getByRole("contentinfo");
        const line = (await footer
          .getByText(`© 2026 ${NAME}`, { exact: true })
          .boundingBox())!;
        const links = await footer.getByRole("navigation").boundingBox();
        if (level) {
          // The line is as low as the grid lets it, whatever its padding, so compare the
          // text itself: its bottom is the last link's text bottom with a mouse and with a
          // finger, where the link's box is taller. It also sits in the left half.
          const [lineText, linkText] = await page.evaluate(() => {
            const bottom = (element: Element | null) => {
              const range = document.createRange();
              range.selectNodeContents(element!.firstChild!);
              return range.getBoundingClientRect().bottom;
            };
            const footer = document.querySelector("footer")!;
            const copyright = [...footer.querySelectorAll("p")].find((p) =>
              p.textContent?.startsWith("©"),
            )!;
            const links = footer
              .querySelectorAll("nav ul")[0]
              .querySelectorAll("a");
            return [bottom(copyright), bottom(links[links.length - 1])];
          });
          expect(lineText).toBeCloseTo(linkText, 0);
          expect(line.x + line.width).toBeLessThan(links!.x);
        } else {
          // Under the columns, 32 px below them as before the line moved.
          expect(line.y - (links!.y + links!.height)).toBeCloseTo(32, 0);
        }
      } finally {
        await context.close();
      }
    }
  });

  test("has one navigation labeled Footer at every width, none of them a duplicate", async ({
    page,
  }) => {
    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await expect(
        page.getByRole("navigation", { name: "Footer" }),
        `${width} px`,
      ).toHaveCount(1);
      await expect(
        page.getByRole("contentinfo").getByRole("navigation"),
      ).toHaveCount(1);
      // With the header's own, "Site", that is every navigation the page has.
      await expect(page.getByRole("navigation")).toHaveCount(2);
    }
  });

  test("names the project in the heading face, with what it does in the title's own words", async ({
    page,
  }) => {
    await page.goto("/");
    const footer = page.getByRole("contentinfo");
    // The name is there twice: small, at the top left, and large at the bottom.
    const names = footer.getByText(NAME, { exact: true });
    await expect(names).toHaveCount(2);
    await expect(names.first()).toBeVisible();
    await expect(names.first()).toHaveCSS("font-family", /newsreader/i);
    await expect(names.first()).toHaveCSS("font-size", "24px");
    await expect(
      footer.getByText(REST.join(": "), { exact: true }),
    ).toBeVisible();
    await expect(
      footer.getByText(`© 2026 ${NAME}`, { exact: true }),
    ).toBeVisible();
  });

  test("lists the page's sections, and each address is a real section's id", async ({
    page,
  }) => {
    await page.goto("/");
    const column = page
      .getByRole("contentinfo")
      .getByRole("list", { name: "Project", exact: true });
    await expect(column.getByRole("listitem")).toHaveText(SECTION_LINKS);
    for (const label of SECTION_LINKS) {
      const link = column.getByRole("link", { name: label, exact: true });
      const id = label.toLowerCase();
      await expect(link).toHaveAttribute("href", `#${id}`);
      // One section with that id, and its heading is the link's own text.
      const section = page.locator(`section[id='${id}']`);
      await expect(section).toHaveCount(1);
      await expect(section.getByRole("heading", { level: 2 })).toHaveText(
        label,
      );
      await expect(link).not.toHaveAttribute("target", /.+/);
    }
  });

  test("scrolls to a section from its link and stays on the page", async ({
    page,
  }) => {
    await page.goto("/");
    const link = page
      .getByRole("contentinfo")
      .getByRole("link", { name: "Pipeline", exact: true });
    await link.click();
    await expect(page).toHaveURL(/\/#pipeline$/);
    await expect(
      page.getByRole("heading", { name: "Pipeline", level: 2 }),
    ).toBeInViewport();
  });

  test("repeats the hero's links, in the hero's order and with its addresses", async ({
    page,
  }) => {
    await page.goto("/");
    const footer = page.getByRole("contentinfo");
    const main = page.getByRole("main");
    const links = footer.getByRole("list", { name: "Resources", exact: true });
    await expect(links.getByRole("listitem")).toHaveText(
      LINKS.map(({ label, href }) =>
        href === null
          ? `${label}SoonComing soon`
          : href.startsWith("/")
            ? label
            : `${label} (opens in a new tab)`,
      ),
    );
    for (const { label, href } of LINKS) {
      if (href === null) continue;
      const link = links.getByRole("link", { name: named(label) });
      await expect(link).toHaveCount(1);
      await expect(link).toHaveAttribute("href", href);
      await expect(
        main.getByRole("link", { name: named(label) }).first(),
      ).toHaveAttribute("href", href);
      if (href.startsWith("http")) {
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
  });

  test("keeps a link with no address as an inactive, muted entry", async ({
    page,
  }) => {
    const soon = LINKS.filter(({ href }) => href === null);
    test.skip(soon.length === 0, "every link has an address");
    await page.goto("/");
    const links = page
      .getByRole("contentinfo")
      .getByRole("list", { name: "Resources", exact: true });
    for (const { label } of soon) {
      const entry = links.getByRole("link", { name: label, exact: true });
      await expect(entry).toHaveAttribute("aria-disabled", "true");
      await expect(entry).toHaveAccessibleDescription("Coming soon");
      await expect(entry).not.toHaveAttribute("href", /.*/);
      await expect(entry).not.toHaveAttribute("tabindex", /.*/);
      await expect(entry).toHaveCSS("color", "rgb(102, 102, 102)");
      expect(
        await entry.evaluate((element) => {
          (element as HTMLElement).focus();
          return document.activeElement === element;
        }),
      ).toBe(false);
    }
  });

  test("leaves the affiliations and the license sentence to the hero and the Dataset section", async ({
    page,
  }) => {
    await page.goto("/");
    const footer = page.getByRole("contentinfo");
    for (const affiliation of AFFILIATIONS) {
      await expect(footer).not.toContainText(affiliation.name);
      await expect(footer).not.toContainText(affiliation.place);
      await expect(
        page.getByRole("list", { name: "Affiliations" }),
      ).toContainText(`${affiliation.name} (${affiliation.place})`);
    }
    await expect(footer).not.toContainText(/commercial|licen[sc]e|BG-20K/i);
    await expect(
      page
        .getByRole("region", { name: "Dataset" })
        .getByText(DATASET.noncommercial),
    ).toBeVisible();
  });

  test("sets the big name as decoration: out of the accessibility tree, no pointer, no selection, no motion", async ({
    page,
  }) => {
    await page.goto("/");
    const big = wordmark(page);
    await expect(big).toHaveCount(1);
    await expect(big).toBeVisible();
    await expect(big).toHaveText(NAME);
    await expect(big).toHaveAttribute("aria-hidden", "true");
    await expect(big).toHaveCSS("pointer-events", "none");
    await expect(big).toHaveCSS("user-select", "none");
    await expect(big).toHaveCSS("font-family", /newsreader/i);
    await expect(big).toHaveCSS("animation-name", "none");
    await expect(big).toHaveCSS("transition-duration", "0s");
    // A reader hears the name once, not twice.
    await expect(
      page.getByRole("contentinfo").getByText(NAME, { exact: true }),
    ).toHaveCount(2);
    await expect(
      page
        .getByRole("contentinfo")
        .getByRole("paragraph")
        .filter({
          hasText: new RegExp(`^${NAME}$`),
        }),
    ).toHaveCount(1);
  });

  for (const width of [360, 390, 768, 1024, 1440, 1920]) {
    test(`fits ${width} px: the big name inside its box, the footer and the page without a sideways scroll`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      const footer = page.getByRole("contentinfo");
      await footer.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);
      const doc = await page.evaluate(() => ({
        width: document.documentElement.getBoundingClientRect().width,
        scroll: document.documentElement.scrollWidth,
      }));
      expect(doc.scroll).toBeLessThanOrEqual(doc.width);
      const overflowing = await footer.evaluate(
        (element, limit) =>
          [...element.querySelectorAll("*")].filter(
            (child) => child.getBoundingClientRect().right > limit + 0.5,
          ).length,
        doc.width,
      );
      expect(overflowing).toBe(0);
      // The name fits its box, so the footer's clip hides none of it.
      const big = await wordmark(page).evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const text = range.getBoundingClientRect();
        const box = element.getBoundingClientRect();
        return {
          right: text.right - box.right,
          width: text.width,
          box: box.width,
        };
      });
      expect(big.right).toBeLessThanOrEqual(1);
      // And it is as wide as the content: a name much narrower than its box has lost its size.
      expect(big.width).toBeGreaterThanOrEqual(big.box * 0.97);
    });
  }

  test("hides the big name in forced colors and draws a focus outline on every link", async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/");
    await expect(wordmark(page)).toHaveCount(1);
    await expect(wordmark(page)).toBeHidden();
    // The keyboard was the last input, so a focused link shows its focus ring.
    await page.keyboard.press("Tab");
    const links = page.getByRole("contentinfo").getByRole("link");
    // The footer's link columns, the "Soon" entry among them, which is not a tab stop.
    expect(await links.count()).toBe(SECTION_LINKS.length + LINKS.length);
    for (const link of await links.all()) {
      if ((await link.getAttribute("href")) === null) continue;
      await link.focus();
      await expect(link).toHaveCSS("outline-style", "solid");
      await expect(link).not.toHaveCSS("outline-width", "0px");
    }
  });

  test("rings a focused link in Obsidian", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/");
    const links = page
      .getByRole("contentinfo")
      .getByRole("link", { name: /^(Pipeline|Streams)$/ });
    await links.first().focus();
    await page.keyboard.press("Tab");
    await expect(links.last()).toBeFocused();
    await expect(links.last()).toHaveCSS(
      "box-shadow",
      /rgb\(23, 23, 23\) 0px 0px 0px 2px/,
    );
  });

  test("sizes a link at 32 px with a mouse and 44 px where the pointer is coarse", async ({
    browser,
    baseURL,
  }) => {
    for (const touch of [false, true]) {
      const context = await browser.newContext({
        baseURL,
        hasTouch: touch,
        isMobile: touch,
        viewport: { width: 390, height: 800 },
      });
      try {
        const page = await context.newPage();
        await page.goto("/");
        expect(
          await page.evaluate(() => matchMedia("(pointer: coarse)").matches),
        ).toBe(touch);
        const items = page
          .getByRole("contentinfo")
          .locator("li > a, li > span[role='link']");
        // Five sections and four resources, the "Soon" entry among them.
        await expect(items).toHaveCount(SECTION_LINKS.length + LINKS.length);
        for (const item of await items.all()) {
          const { height, width } = (await item.boundingBox())!;
          if (touch) {
            expect(height).toBeGreaterThanOrEqual(44);
            expect(width).toBeGreaterThanOrEqual(44);
          } else expect(height).toBeCloseTo(32, 0);
        }
      } finally {
        await context.close();
      }
    }
  });

  test("is in the server's HTML, with its links, before any script runs", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    try {
      const page = await context.newPage();
      await page.goto("/");
      const footer = page.getByRole("contentinfo");
      await expect(footer.getByRole("link")).toHaveCount(
        SECTION_LINKS.length + LINKS.length,
      );
      await expect(wordmark(page)).toHaveCount(1);
    } finally {
      await context.close();
    }
  });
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

test("names each tab, with its own canonical address", async ({ page }) => {
  for (const path of ["/", "/demo"]) {
    await page.goto(path);
    await expect(page).toHaveTitle(
      path === "/" ? "LayerWise" : "LayerWise demo",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      path === "/" ? /:\d+\/?$/ : /\/demo$/,
    );
  }
});

for (const width of [1280, 390]) {
  test(`keeps the header and the nav pill the same across pages at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });

    async function measure(path: string) {
      await page.goto(path);
      const header = page.getByRole("banner");
      const brand = header.getByRole("link", { name: "LayerWise" });
      await expect(brand).toHaveAttribute("href", "/");
      const nav = header.getByRole("navigation", { name: "Site" });
      await expect(nav.getByRole("link")).toHaveText(["Project", "Demo"]);
      // Nothing of the page itself sits in the bar: no toggle, no library line.
      await expect(header).toHaveText("LayerWiseProjectDemo");
      await expect(header.getByRole("button")).toHaveCount(0);
      const index = path === "/" ? 0 : 1;
      const current = ["Project", "Demo"][index];
      await expect(nav.getByRole("link", { name: current })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
      await page.evaluate(async () => {
        await document.fonts.ready;
      });

      // Both pages reserve the scrollbar's gutter, so the page lays out in the same width
      // and the header's boxes match to the pixel, whether or not either page scrolls.
      const geometry = await header.evaluate((element) => {
        const measureBox = (target: Element) => {
          const { x, y, width, height } = target.getBoundingClientRect();
          return { x, y, width, height };
        };
        return {
          page: document.documentElement.getBoundingClientRect().width,
          layout: {
            header: measureBox(element),
            brand: measureBox(element.querySelector("a")!),
            nav: measureBox(element.querySelector("nav")!),
            links: Array.from(element.querySelectorAll("nav a"), measureBox),
          },
          indicator: measureBox(
            element.querySelector(
              'nav [aria-current="page"] > span[aria-hidden]',
            )!,
          ),
        };
      });
      const { brand: brandBox, nav: pill, links } = geometry.layout;
      const [project, demo] = links;
      expect(brandBox.x).toBeCloseTo(24, 0);
      expect(geometry.page - (pill.x + pill.width)).toBeCloseTo(24, 0);
      expect(project.y).toBe(demo.y);
      // With a mouse both links are 36 px tall, in two columns of one width, and the header
      // is 62 px and its rule. A coarse pointer is tested below.
      expect(project.height).toBeCloseTo(36, 0);
      expect(demo.height).toBeCloseTo(36, 0);
      expect(geometry.layout.header.height).toBeCloseTo(63, 0);
      expect(demo.width).toBeCloseTo(project.width, 0);
      expect(brandBox.y + brandBox.height / 2).toBeCloseTo(
        project.y + project.height / 2,
        0,
      );
      // The indicator sits exactly behind the current link.
      const behind = links[index];
      expect(geometry.indicator.x).toBeCloseTo(behind.x, 0);
      expect(geometry.indicator.y).toBeCloseTo(behind.y, 0);
      expect(geometry.indicator.width).toBeCloseTo(behind.width, 0);
      expect(geometry.indicator.height).toBeCloseTo(behind.height, 0);
      return geometry;
    }

    const project = await measure("/");
    const demo = await measure("/demo");
    expect(demo.page).toBe(project.page);
    expect(demo.layout).toEqual(project.layout);
    // Only the indicator differs, by one column.
    expect(demo.indicator.x - project.indicator.x).toBeCloseTo(
      project.layout.links[0].width,
      0,
    );
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "LayerWise demo",
    );
  });
}

test("keeps the nav links 44 px tall where the pointer is coarse", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 800 },
  });
  try {
    const page = await context.newPage();
    for (const path of ["/", "/demo"]) {
      await page.goto(path);
      expect(
        await page.evaluate(() => matchMedia("(pointer: coarse)").matches),
      ).toBe(true);
      const header = page.getByRole("banner");
      const nav = header.getByRole("navigation", { name: "Site" });
      for (const link of await nav.getByRole("link").all()) {
        expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      // 70 px of padding and pill, and the rule.
      expect((await header.boundingBox())!.height).toBeCloseTo(71, 0);
    }
  } finally {
    await context.close();
  }
});

/** Without script, as before the motion chunk arrives, the nav pill is on screen. */
test("shows the nav pill in the server's HTML, before any script runs", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Site" });
    await expect(nav.getByRole("link", { name: "Demo" })).toBeVisible();
    // Visible to Playwright even at opacity 0, so the pill's own state is checked too.
    await expect(nav).toHaveCSS("opacity", "1");
    await expect(nav).toHaveCSS("transform", "none");
  } finally {
    await context.close();
  }
});

/** The nav's current-page background, which sits inside the current link. */
const NAV_INDICATOR = 'header nav [aria-current="page"] > span[aria-hidden]';

/**
 * Where the indicator's left edge is, once per frame, until it has stayed at `rest` for a
 * dozen frames (or `ms` has passed): a slide shows values between. The route may take a while
 * to load on a busy machine, so the end is the indicator's arrival, not a fixed time.
 */
const trackIndicator = (
  page: Page,
  rest: number,
  ms: number,
  selector = NAV_INDICATOR,
) =>
  page.evaluate(
    ({ selector, rest, ms }) =>
      new Promise<number[]>((resolve) => {
        const edges: number[] = [];
        const start = performance.now();
        let still = 0;
        const tick = () => {
          const indicator = document.querySelector(selector);
          if (indicator) {
            const x = indicator.getBoundingClientRect().x;
            edges.push(x);
            still = Math.abs(x - rest) < 0.5 ? still + 1 : 0;
          }
          if (still < 12 && performance.now() - start < ms)
            requestAnimationFrame(tick);
          else resolve(edges);
        };
        requestAnimationFrame(tick);
      }),
    { selector, rest, ms },
  );

/**
 * Press Demo and watch where the indicator goes: it ends behind Demo, and passes between the
 * two links on the way unless it moves at once.
 */
async function slideToDemo(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const header = page.getByRole("banner");
  const nav = header.getByRole("navigation", { name: "Site" });
  const project = nav.getByRole("link", { name: "Project" });
  const demo = nav.getByRole("link", { name: "Demo" });
  // A press before hydration would load the page afresh and prove nothing.
  await page.waitForFunction(() =>
    Object.keys(document.querySelector("header nav a")!).some((key) =>
      key.startsWith("__reactProps"),
    ),
  );
  // The root layout renders the header once, so a mark on it outlives the navigation.
  await header.evaluate((element) => element.setAttribute("data-kept", ""));
  const from = (await project.boundingBox())!.x;
  const to = (await demo.boundingBox())!.x;
  expect((await page.locator(NAV_INDICATOR).boundingBox())!.x).toBeCloseTo(
    from,
    0,
  );

  const sliding = trackIndicator(page, to, 10_000);
  await demo.click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(header).toHaveAttribute("data-kept", "");
  await expect(demo).toHaveAttribute("aria-current", "page");
  await expect(project).not.toHaveAttribute("aria-current", /.+/);
  const edges = await sliding;
  expect(edges.at(-1)).toBeCloseTo(to, 0);
  return { edges, from, to, project, demo, header };
}

test("keeps one header while navigating and slides the indicator to the page", async ({
  page,
}) => {
  const { edges, from, to, project, header } = await slideToDemo(page);
  // On its way it was drawn between the two links, not only at either.
  expect(edges.some((x) => x > from + 8 && x < to - 8)).toBe(true);

  await project.click();
  await expect(page).toHaveURL(/\/$/);
  await expect(header).toHaveAttribute("data-kept", "");
  await expect(project).toHaveAttribute("aria-current", "page");
  await expect
    .poll(async () => (await page.locator(NAV_INDICATOR).boundingBox())!.x)
    .toBeCloseTo(from, 0);
});

test("moves the nav indicator at once when motion is reduced", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { edges, from, to } = await slideToDemo(page);
  // It never takes a position between the two links.
  expect(edges.filter((x) => x > from + 2 && x < to - 2)).toEqual([]);
});

test("sizes the link buttons for touch, as pills", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  // The hero's buttons are all 44 px tall, and the Copy button beside the BibTeX is too.
  const buttons: Locator[] = [];
  for (const { label, href } of LINKS) {
    if (href === null) continue;
    buttons.push(
      ...(await main.getByRole("link", { name: named(label) }).all()),
    );
  }
  buttons.push(main.getByRole("button", { name: "Copy" }));
  expect(buttons.length).toBeGreaterThanOrEqual(4);
  for (const button of buttons) {
    expect((await button.boundingBox())!.height).toBeCloseTo(44, 0);
    // A pill: its radius is more than half its height.
    const radius = await button.evaluate((element) =>
      parseFloat(getComputedStyle(element).borderTopLeftRadius),
    );
    expect(radius).toBeGreaterThan(22);
    // A hairline border, and no shadow outside focus.
    await expect(button).toHaveCSS("border-top-width", "1px");
    await expect(button).toHaveCSS("box-shadow", "none");
  }
});

/**
 * A link with no address yet keeps its place in the hero's row as a quiet "Soon" placeholder,
 * not a link. Once the Paper link has an address it is a normal button, which the tests above
 * cover, so these have nothing to check.
 */
test.describe("a link with no address yet", () => {
  const SOON = LINKS.filter(({ href }) => href === null);
  test.skip(SOON.length === 0, "every link has an address");
  // Empty once every link has an address, when the tests below are skipped.
  const label = SOON[0]?.label ?? "";
  const heroLinks = (page: Page) =>
    page.getByRole("main").locator("section").first().locator("ul").last();
  const placeholder = (page: Page) =>
    heroLinks(page).getByRole("button", { name: label, exact: true });

  test("keeps its place in the hero's row as a muted placeholder, not a link", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const main = page.getByRole("main");
    const button = placeholder(page);
    await expect(button).toBeVisible();
    await expect(button).toBeDisabled();
    // In the row's order, between Demo and Code, and it is no link.
    const names = await heroLinks(page)
      .locator(":scope > li")
      .evaluateAll((items) =>
        items.map((item) =>
          item
            .querySelector("a, button")!
            .textContent!.replace(/\s+/g, " ")
            .trim(),
        ),
      );
    expect(names).toEqual(
      LINKS.map(({ label, href }) =>
        href === null
          ? `${label}Soon`
          : href.startsWith("/")
            ? label
            : `${label} (opens in a new tab)`,
      ),
    );
    await expect(
      main.getByRole("link", { name: new RegExp(`^${label}`) }),
    ).toHaveCount(0);
    // Its name is the label and its description says why it does nothing; the tag is for the
    // eye, so it is not in the name.
    await expect(button).toHaveAccessibleName(label);
    await expect(button).toHaveAccessibleDescription("Coming soon");
    await expect(button.getByText("Soon", { exact: true })).toBeVisible();
    // The same pill as the live buttons, 44 px tall, with the paper's icon at 16 px and a
    // Hairline border, in Stone text and no Obsidian.
    const box = (await button.boundingBox())!;
    expect(box.height).toBeCloseTo(44, 0);
    expect(
      await button.evaluate((element) =>
        parseFloat(getComputedStyle(element).borderTopLeftRadius),
      ),
    ).toBeGreaterThan(22);
    await expect(button).toHaveCSS("border-top-width", "1px");
    await expect(button).toHaveCSS("border-top-color", "rgb(235, 235, 235)");
    await expect(button).toHaveCSS("color", "rgb(102, 102, 102)");
    const icon = button.locator("svg.lucide-file-text");
    await expect(icon).toHaveCount(1);
    expect((await icon.boundingBox())!.width).toBeCloseTo(16, 0);
    await expect(button.locator("svg.lucide-arrow-right")).toHaveCount(0);
    expect(
      await button.evaluate((element) =>
        [...element.querySelectorAll(":scope > span[aria-hidden]")].map(
          (span) => getComputedStyle(span).backgroundColor,
        ),
      ),
    ).not.toContain("rgb(23, 23, 23)");
    // Same height as its neighbors.
    const demo = main.getByRole("link", { name: "Demo", exact: true });
    expect((await demo.last().boundingBox())!.height).toBeCloseTo(
      box.height,
      0,
    );
  });

  test("does nothing: no pointer, no hover, no press, no tab stop", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const button = placeholder(page);
    await button.scrollIntoViewIfNeeded();
    await expect(button).toHaveCSS("cursor", "default");
    const look = () =>
      button.evaluate((element) => {
        const style = getComputedStyle(element);
        return [
          style.borderTopColor,
          style.color,
          style.opacity,
          ...[...element.querySelectorAll(":scope > span[aria-hidden]")].map(
            (span) => {
              const s = getComputedStyle(span);
              return `${s.clipPath} ${s.transform} ${s.backgroundColor}`;
            },
          ),
        ];
      });
    const rest = await look();
    const box = (await button.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    expect(await look()).toEqual(rest);
    // A press opens nothing and leaves the page where it is.
    let opened = false;
    page.context().on("page", () => (opened = true));
    await page.mouse.down();
    expect(await look()).toEqual(rest);
    await page.mouse.up();
    await page.waitForTimeout(300);
    expect(opened).toBe(false);
    await expect(page).toHaveURL(/\/$/);

    // The keyboard goes from the link before it to the link after it.
    const links = heroLinks(page).getByRole("link");
    await links.first().focus();
    for (let index = 1; index < (await links.count()); index++) {
      await page.keyboard.press("Tab");
      await expect(links.nth(index)).toBeFocused();
      await expect(button).not.toBeFocused();
    }
  });

  test("is left out of the structured data", async ({ page }) => {
    await page.goto("/");
    const ld = JSON.parse(
      (await page.locator('script[type="application/ld+json"]').textContent())!,
    );
    expect(ld.sameAs).toEqual(
      LINKS.filter(({ id, href }) => id !== "demo" && href !== null).map(
        ({ href }) => href,
      ),
    );
  });

  test("wraps with the live buttons into centered rows that fit a phone", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const row = heroLinks(page);
    await row.scrollIntoViewIfNeeded();
    // The width the page lays out in: the window less the scrollbar's gutter.
    const usable = await page.evaluate(
      () => document.documentElement.getBoundingClientRect().width,
    );
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    const boxes = await row.locator(":scope > li").evaluateAll((items) =>
      items.map((item) => {
        const { x, y, width, height } = item
          .querySelector("a, button")!
          .getBoundingClientRect();
        return { x, y, width, height };
      }),
    );
    expect(boxes).toHaveLength(LINKS.length);
    // Every button is whole and 44 px tall, in the order of the row.
    for (const box of boxes) {
      expect(box.height).toBeCloseTo(44, 0);
      expect(box.x).toBeGreaterThanOrEqual(24 - 0.5);
      expect(box.x + box.width).toBeLessThanOrEqual(usable - 24 + 0.5);
    }
    // Two or three rows, each centered on the page, and the buttons in reading order.
    const rows = [...new Set(boxes.map((box) => Math.round(box.y)))];
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows.length).toBeLessThanOrEqual(3);
    for (const y of rows) {
      const inRow = boxes.filter((box) => Math.round(box.y) === y);
      const left = Math.min(...inRow.map((box) => box.x));
      const right = Math.max(...inRow.map((box) => box.x + box.width));
      expect((left + right) / 2).toBeCloseTo(usable / 2, 0);
    }
    for (let index = 1; index < boxes.length; index++) {
      const before = boxes[index - 1];
      const after = boxes[index];
      expect(after.y > before.y + 1 || after.x >= before.x + before.width).toBe(
        true,
      );
    }
  });
});

test("gives the same thing one icon, and every button the same cursor and slide", async ({
  page,
}) => {
  await page.goto("/");
  const icon = (link: Locator) =>
    link
      .locator("svg")
      .evaluateAll((svgs) =>
        svgs.map((svg) => [...svg.classList].find((c) => /^lucide-/.test(c))),
      );
  const navDemo = page
    .getByRole("banner")
    .getByRole("navigation", { name: "Site" })
    .getByRole("link", { name: "Demo" });
  const buttonDemo = page
    .getByRole("main")
    .getByRole("link", { name: "Demo", exact: false })
    .first();
  // The Demo button holds its arrow and, under it, its own icon, the one the nav's Demo has.
  expect(await icon(navDemo)).toContain("lucide-play");
  expect(await icon(buttonDemo)).toContain("lucide-play");

  const copy = page.getByRole("main").getByRole("button", { name: "Copy" });
  const code = page
    .getByRole("main")
    .getByRole("link", { name: /^Code/ })
    .first();
  const feel = (button: Locator) =>
    button.evaluate((element) => {
      const fill = element.querySelector(":scope > span[aria-hidden]")!;
      return {
        cursor: getComputedStyle(element).cursor,
        slide: getComputedStyle(fill).transitionDuration,
      };
    });
  expect(await feel(copy)).toEqual(await feel(code));
  expect((await feel(copy)).cursor).toBe("pointer");
});

/** The pieces of an action button: its filling circle and the two icons over it. */
const parts = (button: Locator) => ({
  fill: button.locator(":scope > span[aria-hidden]").first(),
  lead: button.locator(":scope > span[aria-hidden]").nth(1),
  cameIn: button.locator(":scope > span[aria-hidden]").nth(2),
});

test("fills a link button's pill on hover and on focus, and swaps its icon", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const main = page.getByRole("main");
  const icons = { Demo: "play", Code: "code-xml", Dataset: "database" };
  for (const [name, icon] of Object.entries(icons)) {
    const button = main.getByRole("link", { name: named(name) }).first();
    const { fill, lead, cameIn } = parts(button);
    await button.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    // At rest: a small circle at the left, the arrow in it, the button's own icon out of
    // sight at the left.
    await expect(fill).toHaveCSS("clip-path", /calc\(100% - 39px\)/);
    const pill = (await button.boundingBox())!;
    // The same right arrow on every button, the ones that open a new tab included.
    await expect(lead.locator("svg.lucide-arrow-right")).toHaveCount(1);
    await expect(cameIn.locator(`svg.lucide-${icon}`)).toHaveCount(1);
    expect((await lead.boundingBox())!.x).toBeLessThan(pill.x + 40);
    expect((await cameIn.boundingBox())!.x).toBeLessThan(pill.x);

    // Pointer over it: the circle fills the pill, the arrow leaves at the right and the
    // icon takes its place.
    await button.hover();
    await expect(fill).toHaveCSS("clip-path", /^inset\(0px/);
    await expect
      .poll(async () => (await lead.boundingBox())!.x)
      .toBeGreaterThan(pill.x + pill.width);
    await expect
      .poll(async () => (await cameIn.boundingBox())!.x)
      .toBeCloseTo(pill.x + 4, 0);

    // The same for the keyboard, with the pointer elsewhere, and the focus ring shows.
    await page.mouse.move(0, 0);
    await expect(fill).toHaveCSS("clip-path", /calc\(100% - 39px\)/);
    await button.focus();
    await expect(fill).toHaveCSS("clip-path", /^inset\(0px/);
    await expect(button).not.toHaveCSS("box-shadow", "none");
    await button.blur();
  }
});

test("shows a link button's change at once when motion is reduced", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const demo = page
    .getByRole("main")
    .getByRole("link", { name: "Demo", exact: true });
  const { fill, lead, cameIn } = parts(demo);
  for (const piece of [demo, fill, lead, cameIn]) {
    await expect(piece).toHaveCSS("transition-property", "none");
  }
  await demo.hover();
  await expect(fill).toHaveCSS("clip-path", /^inset\(0px/);
});

test("copies the BibTeX from a button that shows it was copied", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  try {
    const page = await context.newPage();
    await page.goto("/");
    const copy = page.getByRole("button", { name: "Copy", exact: true });
    await copy.scrollIntoViewIfNeeded();
    const { cameIn } = parts(copy);
    await expect(cameIn.locator("svg.lucide-copy")).toHaveCount(1);
    await copy.click();
    await expect(page.getByRole("status")).toHaveText(
      "Copied to the clipboard.",
    );
    await expect(cameIn.locator("svg.lucide-check")).toHaveCount(1);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      CITATION,
    );
  } finally {
    await context.close();
  }
});

test("prints the name and the address in the BibTeX, and sets the lead-in left aligned", async ({
  page,
}) => {
  await page.goto("/");
  const entry = page.locator("pre", { hasText: "@misc{" });
  await entry.scrollIntoViewIfNeeded();
  // BibTeX lowercases a bare title, so the name is braced. The address is plain text in
  // `howpublished`: `\url` needs the url or hyperref package and fails to compile without
  // it, and a `url` field would print the address twice in the styles that print it.
  await expect(entry).toContainText("title = {{LayerWise}: ");
  await expect(entry).toContainText(
    "howpublished = {https://github.com/ViacheslavDanilov/layerwise-bokeh}",
  );
  expect(await entry.innerText()).not.toMatch(/\\url|^\s*url\s*=/m);
  await expect(
    page.getByRole("region", { name: "Cite" }).locator("p").first(),
  ).not.toHaveCSS("text-align", "justify");
  // Every line stays one line, on a phone too: the entry scrolls sideways instead of
  // breaking the address, and a keyboard can reach it to scroll.
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const m = await entry.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        height: el.getBoundingClientRect().height,
        lines: (el.textContent ?? "").split("\n").length,
        lineHeight: parseFloat(cs.lineHeight),
        chrome:
          parseFloat(cs.paddingTop) +
          parseFloat(cs.paddingBottom) +
          parseFloat(cs.borderTopWidth) +
          parseFloat(cs.borderBottomWidth),
      };
    });
    expect(m.height).toBeCloseTo(m.lines * m.lineHeight + m.chrome, 0);
  }
  await entry.focus();
  await expect(entry).toBeFocused();
  await expect(entry).toHaveAccessibleName("BibTeX entry");
});

test("explains BokehMe scatter under both tables, and keeps 'on the Fly' on one line", async ({
  page,
}) => {
  await page.goto("/");
  const note = "BokehMe scatter is BokehMe's classical renderer alone.";
  await expect(page.locator("caption", { hasText: note })).toHaveCount(2);
  await expect(page.locator("h1")).toContainText(
    "on\u00a0the\u00a0Fly for Depth-Aware",
  );
});

test("gives each page its own share title, address and the same image", async ({
  page,
}) => {
  const meta = (property: string) =>
    page.locator(`meta[property="${property}"], meta[name="${property}"]`);
  for (const [path, title] of [
    ["/", "LayerWise"],
    ["/demo", "LayerWise demo"],
  ] as const) {
    await page.goto(path);
    await expect(meta("og:title")).toHaveAttribute("content", title);
    await expect(meta("twitter:title")).toHaveAttribute("content", title);
    await expect(meta("og:url")).toHaveAttribute(
      "content",
      path === "/" ? /^https?:\/\/[^/]+\/?$/ : /\/demo$/,
    );
    // Next replaces a parent's share tags whole, so the image must be given again.
    await expect(meta("og:image")).toHaveAttribute("content", /\/og\.jpg$/);
    await expect(meta("twitter:image")).toHaveAttribute(
      "content",
      /\/og\.jpg$/,
    );
    await expect(meta("og:site_name")).toHaveAttribute("content", "LayerWise");
  }
});

test("caches the films and clips for a day, not for a year", async ({
  request,
}) => {
  const response = await request.get("/media/film-poster.webp");
  expect(response.ok()).toBe(true);
  expect(response.headers()["cache-control"]).toBe(
    "public, max-age=86400, stale-while-revalidate=604800",
  );
});

test("gives the share card's image a description", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('meta[name="twitter:image:alt"]')).toHaveAttribute(
    "content",
    /Four glass layers/,
  );
});

test("keeps the header and the title inside a phone at a 150 percent text size", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ["/", "/demo"]) {
    await page.goto(route);
    // What a browser's text-size setting does: it scales the root size.
    await page.addStyleTag({ content: "html { font-size: 150%; }" });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    for (const link of await page
      .getByRole("navigation", { name: "Site" })
      .getByRole("link")
      .all()) {
      const box = await link.boundingBox();
      expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    }
  }
  // The demo's empty canvas keeps its near and far legend inside its card.
  const near = page.getByText("near", { exact: true });
  const far = page.getByText("far", { exact: true });
  const card = page
    .getByText(/^No sequence yet/)
    .locator("xpath=ancestor::div[1]");
  const frame = (await card.boundingBox())!;
  for (const end of [near, far]) {
    const box = (await end.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(frame.x);
    expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width);
  }
});

test("sets the body text justified and hyphenated, left aligned on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const phone = page.getByRole("region", { name: "Abstract" }).locator("p");
  await expect(phone.first()).toHaveCSS("text-align", "left");
  await expect(phone.first()).toHaveCSS("hyphens", "auto");
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const abstract = page.getByRole("region", { name: "Abstract" }).locator("p");
  await expect(abstract.first()).toHaveCSS("text-align", "justify");
  await expect(abstract.first()).toHaveCSS("hyphens", "auto");
  // The concept caption uses the same alignment.
  await expect(
    page
      .getByRole("figure")
      .filter({ hasText: CONCEPT.caption })
      .locator("figcaption"),
  ).toHaveCSS("text-align", "justify");
});

test("sets the subsection titles in the display face, a step below the section titles", async ({
  page,
}) => {
  for (const [width, size] of [
    [1280, "32px"],
    [390, "28px"],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const titles = page.getByRole("heading", { level: 3 });
    await expect(titles).toHaveText(["Image quality", "Speed"]);
    for (const title of await titles.all()) {
      await expect(title).toHaveCSS("font-family", /^newsreader/i);
      await expect(title).toHaveCSS("font-size", size);
      await expect(title).toHaveCSS("font-weight", "400");
    }
  }
});

test("lists Any-to-Bokeh in the speed table, with a dash for the widths it was not run at", async ({
  page,
}) => {
  await page.goto("/");
  const group = page
    .locator("tbody")
    .filter({ hasText: "On a GPU, the all-in-focus frame" });
  await expect(group.locator("tr")).toHaveCount(4);
  const row = group.getByRole("row", { name: /^Any-to-Bokeh/ });
  await expect(row.getByRole("cell")).toHaveText([/^–/, "485", /^–/]);
  // A dash is read as "no value", not as punctuation.
  await expect(row.getByRole("cell").first()).toHaveText("–no value");
});

test("sets every text in Newsreader or Geist, the BibTeX included", async ({
  page,
}) => {
  await page.goto("/");
  // A `pre` falls back to the browser's monospace unless it is given a family.
  await expect(page.locator("pre")).toHaveCSS("font-family", /^geist/i);
  const families = await page.evaluate(() => [
    ...new Set(
      Array.from(document.body.querySelectorAll("*"))
        .filter((element) => element.textContent?.trim())
        .map((element) =>
          getComputedStyle(element).fontFamily.split(",")[0].toLowerCase(),
        ),
    ),
  ]);
  expect(families.sort()).toEqual(["geistsans", "newsreader"]);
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

  // Alt or Cmd with an arrow is the browser's Back and Forward, not the divider's.
  await slider.press("Alt+ArrowRight");
  await slider.press("Meta+ArrowLeft");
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

/** The pure math of the compare frame's zoom, with no browser. */
test.describe("the compare zoom's math", () => {
  const view = { zoom: 1, x: 0.5, y: 0.5 };

  test("holds the view inside the picture and the zoom between 1 and 4", () => {
    expect(clampView({ zoom: 2, x: 0, y: 1 })).toEqual({
      zoom: 2,
      x: 0.25,
      y: 0.75,
    });
    expect(clampView({ zoom: 9, x: 0.5, y: 0.5 }).zoom).toBe(MAX_ZOOM);
    expect(clampView({ zoom: 0.2, x: 0.1, y: 0.9 })).toEqual(WHOLE_FRAME);
    // The whole frame has one view, however it is asked for.
    expect(zoomAbout({ zoom: 2, x: 0.3, y: 0.7 }, 1, 0.2, 0.9)).toEqual(
      WHOLE_FRAME,
    );
    expect(zoomAbout(view, 99).zoom).toBe(MAX_ZOOM);
    expect(zoomAbout(view, ZOOM_STEP ** 4).zoom).toBeCloseTo(MAX_ZOOM, 9);
  });

  test("lands on an end exactly when a step in is taken back", () => {
    // A notch of the wheel with Ctrl, 100 px in and 100 px out, came back as 1 + 2e-16.
    const notch = 2 ** (100 / 200);
    const there = zoomAbout(view, view.zoom * notch, 0.3, 0.3);
    expect(zoomAbout(there, there.zoom * 2 ** (-100 / 200), 0.3, 0.3)).toEqual(
      WHOLE_FRAME,
    );
    expect(clampView({ zoom: MAX_ZOOM - 1e-12, x: 0.5, y: 0.5 }).zoom).toBe(
      MAX_ZOOM,
    );
  });

  test("keeps the picture point under the pointer where it is", () => {
    for (const [px, py, to] of [
      [0.3, 0.6, 2],
      [0.5, 0.5, 3],
      [0.7, 0.4, 2.5],
    ]) {
      const next = zoomAbout(view, to, px, py);
      const pictureBefore = view.x + (px - 0.5) / view.zoom;
      const pictureAfter = next.x + (px - 0.5) / next.zoom;
      expect(pictureAfter).toBeCloseTo(pictureBefore, 9);
      const rowBefore = view.y + (py - 0.5) / view.zoom;
      expect(next.y + (py - 0.5) / next.zoom).toBeCloseTo(rowBefore, 9);
    }
    // A point near an edge cannot stay: the frame must still be covered.
    const edge = zoomAbout(view, 4, 0, 0);
    expect(edge.x).toBe(0.125);
    expect(edge.y).toBe(0.125);
  });

  test("moves the picture by a drag and stops at its edges", () => {
    const zoomed = { zoom: 2, x: 0.5, y: 0.5 };
    // A drag right by a tenth of the frame shows the picture a twentieth further left.
    const dragged = panBy(zoomed, 0.1, 0);
    expect(dragged.x).toBeCloseTo(0.45, 9);
    expect(panBy(zoomed, 5, 5)).toEqual({ zoom: 2, x: 0.25, y: 0.25 });
    expect(panBy(zoomed, -5, -5)).toEqual({ zoom: 2, x: 0.75, y: 0.75 });
    expect(panBy(view, 0.3, 0.3)).toEqual(WHOLE_FRAME);
  });

  test("turns a view into a transform, and the whole frame into none", () => {
    expect(viewTransform(WHOLE_FRAME)).toBe("none");
    expect(viewTransform({ zoom: 2, x: 0.5, y: 0.5 })).toBe(
      "translate3d(-50%, -50%, 0) scale(2)",
    );
    // At the top left corner of the picture the picture is not moved at all.
    expect(viewTransform({ zoom: 4, x: 0.125, y: 0.125 })).toBe(
      "translate3d(0%, 0%, 0) scale(4)",
    );
  });

  test("never reads as an end it has not reached", () => {
    expect(zoomLabel(1)).toBe("1×");
    expect(zoomLabel(2)).toBe("2×");
    expect(zoomLabel(2.5)).toBe("2.5×");
    expect(zoomLabel(Math.SQRT2)).toBe("1.4×");
    expect(zoomLabel(1.02)).toBe("1.1×");
    expect(zoomLabel(3.98)).toBe("3.9×");
    expect(zoomLabel(MAX_ZOOM)).toBe("4×");
  });
});

/** The compare frame, which is the divider handle's parent. */
const compareFrame = (page: Page) => divider(page).locator("xpath=..");
const zoomLayers = (page: Page) => page.locator("[data-zoom-layer]");
const zoomChip = (page: Page) =>
  page
    .getByRole("region", { name: "Compare" })
    .getByRole("group", { name: "Zoom", exact: true });
const zoomButton = (page: Page, name: string | RegExp) =>
  zoomChip(page).getByRole("button", { name });

/** The scale and shift of a layer's transform, in pixels. */
const layerView = (layer: Locator) =>
  layer.evaluate((element) => {
    const css = getComputedStyle(element).transform;
    const matrix = new DOMMatrix(css === "none" ? undefined : css);
    return { scale: matrix.a, x: matrix.e, y: matrix.f };
  });

/**
 * Waits until the layers have stopped moving, and returns where they stopped. The page's own
 * transitions say when they are over: two equal samples are not enough on a runner that stalls
 * a frame, where a transition can look still between two of them.
 */
async function settledView(page: Page) {
  await zoomLayers(page)
    .first()
    .evaluate(async (layer) => {
      // Two frames, so a transition just asked for has started.
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      await Promise.all(
        layer.getAnimations().map((animation) => animation.finished),
      );
    });
  return layerView(zoomLayers(page).first());
}

/** Both layers carry the same transform, at every zoom. */
async function expectOnePicture(page: Page) {
  const [sharp, bokeh] = await zoomLayers(page).evaluateAll((layers) =>
    layers.map((layer) => getComputedStyle(layer).transform),
  );
  expect(bokeh).toBe(sharp);
}

/** The frame inside its border, where the layers are. */
const frameInside = (frame: Locator) =>
  frame.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return {
      x: box.left + element.clientLeft,
      y: box.top + element.clientTop,
      width: element.clientWidth,
      height: element.clientHeight,
    };
  });

/** The layer's picture point under a screen point, as fractions of the picture. */
async function pictureAt(layer: Locator, x: number, y: number) {
  const box = (await layer.boundingBox())!;
  return { x: (x - box.x) / box.width, y: (y - box.y) / box.height };
}

/** A frame that has scrolled into view, with the clock stopped so nothing else changes. */
async function openCompare(page: Page, width = 1440) {
  await page.setViewportSize({ width, height: 1000 });
  await page.goto("/");
  await divider(page).scrollIntoViewIfNeeded();
  await page.evaluate(() =>
    document
      .querySelector('[role="radiogroup"][aria-label="Sequence"]')!
      .scrollIntoView({ block: "end" }),
  );
  const frame = compareFrame(page);
  await expect(zoomLayers(page)).toHaveCount(2);
  return frame;
}

test("gives the compare tabs room on a phone, and keeps them inside it", async ({
  page,
}) => {
  for (const width of [320, 390]) {
    await openCompare(page, width);
    for (const name of ["Sequence", "Bokeh strength"]) {
      const group = page.getByRole("radiogroup", { name });
      const box = (await group.boundingBox())!;
      const options = await group
        .getByRole("radio")
        .evaluateAll((els) =>
          els.map((el) => el.getBoundingClientRect().width),
        );
      // Inside the screen, whatever the width.
      expect(box.x, `${name} at ${width}`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${name} at ${width}`).toBeLessThanOrEqual(
        width,
      );
      // Each option is a comfortable target: wider than the 56 px floor, where the
      // screen has the room for it.
      if (width === 390)
        for (const option of options)
          expect(option, `${name} at ${width}`).toBeGreaterThan(60);
    }
  }
});

test("keeps the compare tabs as wide as their labels from 640 px up", async ({
  page,
}) => {
  await openCompare(page, 1280);
  for (const name of ["Sequence", "Bokeh strength"]) {
    const room = await page
      .getByRole("radiogroup", { name })
      .getByRole("radio")
      .evaluateAll((els) =>
        els.map((el) => {
          const style = getComputedStyle(el);
          const label = el.querySelector("span:not([aria-hidden])")!;
          return (
            el.getBoundingClientRect().width -
            label.getBoundingClientRect().width -
            parseFloat(style.paddingLeft) -
            parseFloat(style.paddingRight)
          );
        }),
      );
    // Each label keeps its whole padding beside it, "Fireworks" included.
    for (const spare of room) expect(spare, name).toBeGreaterThanOrEqual(-0.5);
  }
});

test.describe("the compare frame's zoom", () => {
  test("zooms by its buttons, both layers as one picture, and stops at its ends", async ({
    page,
  }) => {
    await openCompare(page);
    const chip = zoomChip(page);
    await expect(chip).toBeVisible();
    // At the whole frame there are two small round buttons, 28 px to look at, and the level as
    // plain text, no reset button, so nothing is a dead stop; zoom out says it cannot go on.
    for (const name of [/^Zoom out$/, /^Zoom in$/]) {
      const box = (await zoomButton(page, name).boundingBox())!;
      expect(box.width).toBeCloseTo(28, 0);
      expect(box.height).toBeCloseTo(28, 0);
    }
    await expect(zoomButton(page, /^Show the whole frame/)).toHaveCount(0);
    await expect(chip).toHaveText("1×");
    await expect(zoomButton(page, /^Zoom out$/)).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await expect(zoomButton(page, /^Zoom in$/)).not.toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(await layerView(zoomLayers(page).first())).toMatchObject({
      scale: 1,
      x: 0,
      y: 0,
    });

    // Four steps reach 4x, each the same on both layers. The keyboard does the pressing, so
    // the focus must stay on the button when it reaches its limit.
    const zoomIn = zoomButton(page, /^Zoom in$/);
    await zoomIn.focus();
    const scales = [];
    for (let step = 0; step < 4; step++) {
      await page.keyboard.press("Enter");
      scales.push((await settledView(page)).scale);
      await expectOnePicture(page);
    }
    expect(scales[0]).toBeCloseTo(Math.SQRT2, 2);
    expect(scales[1]).toBeCloseTo(2, 2);
    expect(scales[3]).toBeCloseTo(4, 2);
    // Zoomed, the level is a button, and the chip is still within 100 px.
    const reset = zoomButton(page, /^Show the whole frame, zoom now 4×$/);
    await expect(reset).toHaveText("4×");
    expect((await chip.boundingBox())!.width).toBeLessThanOrEqual(100);
    await expect(zoomIn).toHaveAttribute("aria-disabled", "true");
    await expect(zoomIn).toBeFocused();
    // A press at the limit does nothing.
    await page.keyboard.press("Enter");
    expect((await settledView(page)).scale).toBeCloseTo(4, 2);

    await zoomButton(page, /^Zoom out$/).click();
    expect((await settledView(page)).scale).toBeCloseTo(4 / Math.SQRT2, 2);
    // The reset button takes the frame back, and goes; the focus it had goes to zoom in.
    await zoomButton(page, /^Show the whole frame/).focus();
    await page.keyboard.press("Enter");
    expect(await settledView(page)).toMatchObject({ scale: 1, x: 0, y: 0 });
    await expect(zoomButton(page, /^Show the whole frame/)).toHaveCount(0);
    await expect(chip).toHaveText("1×");
    await expect(zoomIn).toBeFocused();
    await expect(zoomButton(page, /^Zoom out$/)).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  test("keeps the chip and both buttons where they are at every zoom", async ({
    page,
  }) => {
    await openCompare(page);
    const chip = zoomChip(page);
    const boxes = async () => ({
      chip: (await chip.boundingBox())!,
      out: (await zoomButton(page, /^Zoom out$/).boundingBox())!,
      zoomIn: (await zoomButton(page, /^Zoom in$/).boundingBox())!,
    });
    const rest = await boxes();
    const same = (a: { x: number; width: number }, b: typeof a) => {
      expect(a.x).toBeCloseTo(b.x, 0);
      expect(a.width).toBeCloseTo(b.width, 0);
    };
    // A press on a button must not move it, nor the chip: the level at the right comes and goes
    // and changes its text, from 1x to 1.4x to 2x, without a pixel of the chip changing.
    for (let step = 0; step < 4; step++) {
      await zoomButton(page, /^Zoom in$/).click();
      await settledView(page);
      const now = await boxes();
      same(now.chip, rest.chip);
      same(now.out, rest.out);
      same(now.zoomIn, rest.zoomIn);
    }
    await zoomButton(page, /^Show the whole frame/).click();
    await settledView(page);
    const back = await boxes();
    same(back.chip, rest.chip);
    same(back.out, rest.out);
    same(back.zoomIn, rest.zoomIn);
  });

  test("rests quiet and is whole on hover and focus, with a ring on the small button", async ({
    page,
  }) => {
    const frame = await openCompare(page);
    const chip = zoomChip(page);
    const inside = await frameInside(frame);
    await page.mouse.move(2, 2);
    // Obsidian at about 55 percent, 60 percent seen at rest.
    await expect(chip).toHaveCSS("opacity", "0.6");
    await expect(chip).toHaveCSS("backdrop-filter", /blur/);
    await page.mouse.move(inside.x + 40, inside.y + 200);
    await expect(chip).toHaveCSS("opacity", "1");
    await page.mouse.move(2, 2);
    await expect(chip).toHaveCSS("opacity", "0.6");
    // Focus in the group does it too, and the ring is white around the button, not the chip.
    await zoomButton(page, /^Zoom in$/).focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(zoomButton(page, /^Zoom in$/)).toBeFocused();
    await expect(chip).toHaveCSS("opacity", "1");
    await expect(zoomButton(page, /^Zoom in$/)).toHaveCSS(
      "box-shadow",
      /rgb\(255, 255, 255\)/,
    );
  });

  test("draws a border and a focus outline of its own in forced colors", async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await openCompare(page);
    const chip = zoomChip(page);
    await expect(chip).toHaveCSS("border-top-width", "1px");
    await expect(chip).toHaveCSS("opacity", "1");
    const zoomIn = zoomButton(page, /^Zoom in$/);
    await zoomIn.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(zoomIn).toBeFocused();
    await expect(zoomIn).toHaveCSS("outline-style", "solid");
    await expect(zoomIn).toHaveCSS("outline-width", "2px");
  });

  test("shows focus on every Home control in forced colors, and which choice is made", async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/");
    // The keyboard was the last input, so a focused control shows its focus ring.
    await page.keyboard.press("Tab");
    const controls = [
      "summary",
      '.overflow-x-auto[tabindex="0"]',
      '[class*="group/action"]',
      "footer a",
      '[role="radio"][aria-checked="true"]',
      '[role="slider"]',
    ];
    for (const selector of controls) {
      const control = page.locator(selector).first();
      await control.scrollIntoViewIfNeeded();
      await control.focus();
      await expect(control, selector).not.toHaveCSS("outline-style", "none");
      await expect(control, selector).not.toHaveCSS("outline-width", "0px");
    }
    // The chosen sequence is drawn in the system's highlight color, the others are not.
    const highlight = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.backgroundColor = "Highlight";
      document.body.append(probe);
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    });
    const chosen = page
      .locator(
        '[role="radiogroup"][aria-label="Sequence"] [role="radio"][aria-checked="true"] > span[aria-hidden]',
      )
      .first();
    await expect(chosen).toHaveCSS("background-color", highlight);
    // Its label is drawn in HighlightText with no backplate, which would hide it on the pill.
    const label = page
      .locator(
        '[role="radiogroup"][aria-label="Sequence"] [role="radio"][aria-checked="true"] > span:not([aria-hidden])',
      )
      .first();
    await expect(label).toHaveCSS("forced-color-adjust", "none");
    const highlightText = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.color = "HighlightText";
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
    await expect(label).toHaveCSS("color", highlightText);
    const current = page
      .locator('nav a[aria-current="page"] span:not([aria-hidden])')
      .last();
    await expect(current).toHaveCSS("forced-color-adjust", "none");
  });

  test("announces the zoom once it has settled", async ({ page }) => {
    const frame = await openCompare(page);
    const status = frame.locator("[aria-live=polite]");
    await expect(status).toHaveText("");
    await zoomButton(page, /^Zoom in$/).click();
    await expect(status).toHaveText("Zoom 1.4×");
    await zoomButton(page, /^Show the whole frame/).click();
    await expect(status).toHaveText("Zoom 1×, the whole frame");
  });

  test("zooms about the pointer with Ctrl and the wheel, and leaves the plain wheel to the page", async ({
    page,
  }) => {
    const frame = await openCompare(page);
    const inside = await frameInside(frame);
    const x = inside.x + inside.width * 0.3;
    const y = inside.y + inside.height * 0.6;
    const layer = zoomLayers(page).first();

    // The plain wheel over the frame scrolls the page and moves nothing in the frame.
    await page.mouse.move(x, y);
    const before = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, 300);
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(before + 100);
    expect(await layerView(layer)).toMatchObject({ scale: 1 });
    await page.evaluate((top) => window.scrollTo(0, top), before);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);

    // With Ctrl, it zooms, and the picture point under the pointer stays under it.
    const pointer = await pictureAt(layer, x, y);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -100);
    await page.keyboard.up("Control");
    const zoomedIn = await layerView(layer);
    expect(zoomedIn.scale).toBeCloseTo(Math.SQRT2, 1);
    const kept = await pictureAt(layer, x, y);
    expect(kept.x).toBeCloseTo(pointer.x, 2);
    expect(kept.y).toBeCloseTo(pointer.y, 2);
    // The page did not scroll with it, and neither zoomed.
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);

    // And back, to the whole frame at the end, where the wheel goes no further.
    for (let step = 0; step < 4; step++) {
      await page.keyboard.down("Control");
      await page.mouse.wheel(0, 100);
      await page.keyboard.up("Control");
    }
    expect(await layerView(layer)).toMatchObject({ scale: 1, x: 0, y: 0 });
    await expectOnePicture(page);
  });

  test("moves the picture by a drag while zoomed, to its edges and no further", async ({
    page,
  }) => {
    const frame = await openCompare(page);
    const inside = await frameInside(frame);
    // At the whole frame a drag is the divider's, as before.
    await expect(frame).toHaveCSS("cursor", "ew-resize");
    await expect(frame).toHaveCSS("touch-action", "pan-y");
    await expect(divider(page)).toHaveAttribute("aria-valuenow", "50");

    await zoomButton(page, /^Zoom in$/).click();
    await zoomButton(page, /^Zoom in$/).click();
    await settledView(page);
    // Zoomed, the picture is grabbed, and a finger that drags is not the page's.
    await expect(frame).toHaveCSS("cursor", "grab");
    await expect(frame).toHaveCSS("touch-action", "none");
    const layer = zoomLayers(page).first();
    const start = await layerView(layer);

    const y = inside.y + inside.height * 0.7;
    const fromX = inside.x + inside.width * 0.2;
    await page.mouse.move(fromX, y);
    await page.mouse.down();
    await expect(frame).toHaveCSS("cursor", "grabbing");
    await page.mouse.move(fromX + 100, y + 40, { steps: 5 });
    const dragged = await layerView(layer);
    // The picture follows the hand, one for one, and the divider stays where it was.
    expect(dragged.x - start.x).toBeCloseTo(100, 0);
    expect(dragged.y - start.y).toBeCloseTo(40, 0);
    await expect(divider(page)).toHaveAttribute("aria-valuenow", "50");
    await expectOnePicture(page);
    // Far past the edge, it stops with the frame still covered: no margin shows.
    await page.mouse.move(fromX + 2000, y + 2000, { steps: 5 });
    await page.mouse.up();
    const box = (await layer.boundingBox())!;
    expect(box.x).toBeCloseTo(inside.x, 0);
    expect(box.y).toBeCloseTo(inside.y, 0);
    const far = { x: inside.x - 2000, y: inside.y - 2000 };
    await page.mouse.move(inside.x + inside.width * 0.8, y);
    await page.mouse.down();
    await page.mouse.move(far.x, far.y, { steps: 5 });
    await page.mouse.up();
    const other = (await layer.boundingBox())!;
    expect(other.x + other.width).toBeCloseTo(inside.x + inside.width, 0);
    expect(other.y + other.height).toBeCloseTo(inside.y + inside.height, 0);
    await expect(divider(page)).toHaveAttribute("aria-valuenow", "50");
  });

  test("still drags the divider at any zoom, by its handle and by its line, and the clip edge does not move", async ({
    page,
  }) => {
    const frame = await openCompare(page);
    const inside = await frameInside(frame);
    for (let step = 0; step < 3; step++) {
      await zoomButton(page, /^Zoom in$/).click();
    }
    const zoomed = await settledView(page);
    expect(zoomed.scale).toBeCloseTo(2.83, 1);
    const handle = (await divider(page).boundingBox())!;
    const handleY = handle.y + handle.height / 2;
    const handleX = handle.x + handle.width / 2;

    // By the handle, to a quarter of the width: the divider is where the pointer is on screen.
    await page.mouse.move(handleX, handleY);
    await page.mouse.down();
    await page.mouse.move(inside.x + inside.width * 0.25, handleY, {
      steps: 5,
    });
    await page.mouse.up();
    await expect(divider(page)).toHaveAttribute("aria-valuenow", "25");
    // By its line, away from the handle, back to three quarters.
    const lineX = inside.x + inside.width * 0.25;
    const upper = inside.y + inside.height * 0.2;
    await page.mouse.move(lineX, upper);
    await page.mouse.down();
    await page.mouse.move(inside.x + inside.width * 0.75, upper, { steps: 5 });
    await page.mouse.up();
    await expect(divider(page)).toHaveAttribute("aria-valuenow", "75");
    // None of it moved the picture.
    expect(await layerView(zoomLayers(page).first())).toEqual(zoomed);
  });

  test("clips both layers at the divider's own screen column at 1x and zoomed alike", async ({
    page,
  }) => {
    const frame = await openCompare(page);
    // Each layer a flat color and its pictures hidden, so the picture is only where the clip
    // puts it: sharp to the left of the divider and bokeh to the right.
    await page.addStyleTag({
      content: `
        [data-zoom-layer] > * { visibility: hidden !important; }
        [data-zoom-layer="sharp"] { background: rgb(255, 0, 0); }
        [data-zoom-layer="bokeh"] { background: rgb(0, 0, 255); }
      `,
    });
    const inside = await frameInside(frame);
    // A band clear of the handle, the zoom chip and the bar, and of the frame's own edges,
    // where a fractional position blends the two layers whatever the zoom.
    const band = {
      x: Math.ceil(inside.x) + 3,
      y: Math.round(inside.y + inside.height * 0.25),
      width: Math.floor(inside.width) - 8,
      height: 24,
    };
    const clipOf = () =>
      page
        .locator("[data-zoom-layer='bokeh']")
        .locator("xpath=..")
        .evaluate((element) => {
          const box = element.getBoundingClientRect();
          return [getComputedStyle(element).clipPath, box.x, box.width];
        });
    const flat = await page.screenshot({ clip: band });
    const flatClip = await clipOf();

    for (let step = 0; step < 3; step++) {
      await zoomButton(page, /^Zoom in$/).click();
    }
    await settledView(page);
    // Pan away from the middle too, so the picture's own edges are somewhere else.
    await page.mouse.move(inside.x + inside.width * 0.2, inside.y + 300);
    await page.mouse.down();
    await page.mouse.move(inside.x + inside.width * 0.3, inside.y + 260, {
      steps: 4,
    });
    await page.mouse.up();
    await page.mouse.move(0, 0);
    expect(await clipOf()).toEqual(flatClip);
    expect((await page.screenshot({ clip: band })).equals(flat)).toBe(true);
    // And the other way up: the same at 4x, the divider moved.
    await divider(page).focus();
    await page.keyboard.press("PageUp");
    await expect(divider(page)).toHaveAttribute("aria-valuenow", "60");
    const at60 = await page.screenshot({ clip: band });
    await zoomButton(page, /^Show the whole frame/).click();
    await settledView(page);
    await page.mouse.move(0, 0);
    expect((await page.screenshot({ clip: band })).equals(at60)).toBe(true);
  });

  test("zooms with + and -, resets with 0, and moves with the arrows only where nothing else uses them", async ({
    page,
  }) => {
    await openCompare(page);
    const layer = zoomLayers(page).first();
    const slider = divider(page);
    await slider.focus();

    await page.keyboard.press("+");
    expect((await settledView(page)).scale).toBeCloseTo(Math.SQRT2, 2);
    await page.keyboard.press("=");
    expect((await settledView(page)).scale).toBeCloseTo(2, 2);
    await page.keyboard.press("-");
    expect((await settledView(page)).scale).toBeCloseTo(Math.SQRT2, 2);
    await page.keyboard.press("+");
    await page.keyboard.press("+");
    expect((await settledView(page)).scale).toBeCloseTo(2.83, 1);
    // The browser's own page zoom keys are left alone.
    await page.keyboard.press("Control+-");
    expect((await settledView(page)).scale).toBeCloseTo(2.83, 1);

    // On the divider, the arrows move the divider, zoomed or not, and not the picture.
    const zoomed = await layerView(layer);
    await page.keyboard.press("ArrowRight");
    await expect(slider).toHaveAttribute("aria-valuenow", "52");
    expect(await settledView(page)).toEqual(zoomed);

    // On a zoom button, while zoomed, they move the picture, and Shift moves it further.
    await zoomButton(page, /^Zoom in$/).focus();
    await page.keyboard.press("ArrowRight");
    const right = await settledView(page);
    expect(right.x).toBeLessThan(zoomed.x);
    expect(right.y).toBeCloseTo(zoomed.y, 1);
    await page.keyboard.press("ArrowLeft");
    expect((await settledView(page)).x).toBeCloseTo(zoomed.x, 1);
    await page.keyboard.press("ArrowDown");
    const down = await settledView(page);
    expect(down.y).toBeLessThan(zoomed.y);
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Shift+ArrowRight");
    const far = await settledView(page);
    expect(zoomed.x - far.x).toBeGreaterThan((zoomed.x - right.x) * 2);
    await expect(slider).toHaveAttribute("aria-valuenow", "52");
    await expectOnePicture(page);
    // The picture stops at its edge: more presses move it no further.
    for (let press = 0; press < 12; press++) {
      await page.keyboard.press("Shift+ArrowRight");
    }
    const edge = await settledView(page);
    await page.keyboard.press("Shift+ArrowRight");
    expect(await settledView(page)).toEqual(edge);

    // 0 goes back to the whole frame from anywhere in the frame.
    await slider.focus();
    await page.keyboard.press("0");
    expect(await settledView(page)).toMatchObject({ scale: 1, x: 0, y: 0 });
    // At the whole frame the arrows on a zoom button are not the zoom's: they seek the clip.
    await zoomButton(page, /^Zoom in$/).focus();
    await page.keyboard.press("ArrowRight");
    expect(await settledView(page)).toMatchObject({ scale: 1 });
  });

  test("leaves the zoom alone for two clicks of the other mouse buttons", async ({
    page,
  }) => {
    const frame = await openCompare(page);
    const inside = await frameInside(frame);
    const x = inside.x + inside.width * 0.35;
    const y = inside.y + inside.height * 0.4;
    for (const button of ["right", "middle"] as const) {
      await page.mouse.click(x, y, { button });
      await page.mouse.click(x, y, { button });
      await page.waitForTimeout(500);
      await expect(zoomChip(page)).toContainText("1×");
    }
  });

  test("goes between the whole frame and 2.5x with a double click, about the point", async ({
    page,
  }) => {
    const frame = await openCompare(page);
    const inside = await frameInside(frame);
    const layer = zoomLayers(page).first();
    const x = inside.x + inside.width * 0.35;
    const y = inside.y + inside.height * 0.4;

    const pointer = await pictureAt(layer, x, y);
    await page.mouse.dblclick(x, y);
    const zoomed = await settledView(page);
    expect(zoomed.scale).toBeCloseTo(2.5, 2);
    const kept = await pictureAt(layer, x, y);
    expect(kept.x).toBeCloseTo(pointer.x, 2);
    expect(kept.y).toBeCloseTo(pointer.y, 2);

    // Zoomed, a double click on the divider, its handle or the strip along its line, is the
    // divider's and keeps the zoom.
    for (const target of [
      divider(page),
      frame.locator("[data-divider-zone]"),
    ]) {
      const box = (await target.boundingBox())!;
      await page.mouse.dblclick(box.x + box.width / 2, box.y + 10);
      expect((await settledView(page)).scale).toBeCloseTo(2.5, 2);
    }

    // Zoomed, away from the divider, a double click goes back.
    const away = inside.x + inside.width * 0.85;
    await page.mouse.dblclick(away, y);
    expect(await settledView(page)).toMatchObject({ scale: 1, x: 0, y: 0 });
  });

  test("eases a button's zoom, and follows a drag at once", async ({
    page,
  }) => {
    const frame = await openCompare(page);
    const inside = await frameInside(frame);
    const layer = zoomLayers(page).first();
    await expect(layer).toHaveCSS("will-change", "auto");
    // The promotion lasts as long as the ease, which a slow runner can outlast between two
    // polls: the layer's style says every value it had.
    await layer.evaluate((element) => {
      const seen: string[] = [getComputedStyle(element).willChange];
      (window as unknown as { seen: string[] }).seen = seen;
      new MutationObserver(() =>
        seen.push(getComputedStyle(element).willChange),
      ).observe(element, { attributes: true, attributeFilter: ["style"] });
    });
    await zoomButton(page, /^Zoom in$/).click();
    // A short ease out, on the transform only, and the layer is promoted while it moves.
    await expect(layer).toHaveCSS("transition-duration", "0.18s");
    await expect(layer).toHaveCSS("transition-property", "transform");
    await settledView(page);
    expect(
      await page.evaluate(() => (window as unknown as { seen: string[] }).seen),
    ).toContain("transform");
    // Not for as long as it stays zoomed.
    await expect(layer).toHaveCSS("will-change", "auto");
    await page.mouse.move(inside.x + inside.width * 0.2, inside.y + 200);
    await page.mouse.down();
    await page.mouse.move(inside.x + inside.width * 0.3, inside.y + 220, {
      steps: 3,
    });
    await expect(layer).toHaveCSS("transition-property", "none");
    await page.mouse.up();
  });

  test("moves at once when motion is reduced", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openCompare(page);
    const layer = zoomLayers(page).first();
    await zoomButton(page, /^Zoom in$/).click();
    await expect(layer).toHaveCSS("transition-property", "none");
    // The first read is the last: nothing is on its way.
    const first = await layerView(layer);
    expect(first.scale).toBeCloseTo(Math.SQRT2, 3);
    await page.waitForTimeout(250);
    expect(await layerView(layer)).toEqual(first);
  });

  test("keeps the zoom when the strength changes, and starts over on another clip", async ({
    page,
  }) => {
    await openCompare(page);
    const compare = page.getByRole("region", { name: "Compare" });
    await zoomButton(page, /^Zoom in$/).click();
    await zoomButton(page, /^Zoom in$/).click();
    const zoomed = await settledView(page);
    expect(zoomed.scale).toBeCloseTo(2, 2);
    await page.mouse.move(0, 0);

    await compare
      .getByRole("radiogroup", { name: "Bokeh strength" })
      .getByRole("radio", { name: "24", exact: true })
      .click();
    const videos = compare.locator("video");
    await expect(videos).toHaveCount(2);
    await expect(videos.last()).toHaveAttribute("src", /night-bokeh-s24\.mp4$/);
    // Same zoom and place, on both layers, and the frame is still zoomed.
    expect(await settledView(page)).toEqual(zoomed);
    await expectOnePicture(page);
    await expect(zoomChip(page)).toContainText("2×");
    await expect(compareFrame(page)).toHaveCSS("cursor", "grab");

    // The second video of a swap lies in its layer too, so it is zoomed with the first.
    await compare
      .getByRole("radiogroup", { name: "Bokeh strength" })
      .getByRole("radio", { name: "8", exact: true })
      .click();
    await expect
      .poll(() =>
        compare
          .locator("[data-zoom-layer='bokeh'] video")
          .evaluateAll((all) => all.length),
      )
      .toBeGreaterThanOrEqual(1);
    expect(await settledView(page)).toEqual(zoomed);

    await compare
      .getByRole("radiogroup", { name: "Sequence" })
      .getByRole("radio", { name: "Street" })
      .click();
    await expect(compare.locator("video").first()).toHaveAttribute(
      "src",
      /street-allinfocus\.mp4$/,
    );
    expect(await settledView(page)).toMatchObject({ scale: 1, x: 0, y: 0 });
    await expect(zoomChip(page)).toHaveText("1×");
    await expect(compareFrame(page)).toHaveCSS("cursor", "ew-resize");
  });

  test("goes back to the whole frame when fullscreen is entered or left", async ({
    page,
  }) => {
    await openCompare(page);
    const compare = page.getByRole("region", { name: "Compare" });
    const fullscreen = compare.getByRole("button", {
      name: /fullscreen the comparison/i,
    });
    await expect(fullscreen).toBeVisible();
    await zoomButton(page, /^Zoom in$/).click();
    await zoomButton(page, /^Zoom in$/).click();
    expect((await settledView(page)).scale).toBeCloseTo(2, 2);
    await fullscreen.click();
    await expect
      .poll(() => page.evaluate(() => document.fullscreenElement !== null))
      .toBe(true);
    expect(await layerView(zoomLayers(page).first())).toMatchObject({
      scale: 1,
      x: 0,
      y: 0,
    });
    await expect(zoomChip(page)).toHaveText("1×");
    // Zoomed in there, it is taken back on the way out too.
    await zoomButton(page, /^Zoom in$/).click();
    expect((await settledView(page)).scale).toBeCloseTo(Math.SQRT2, 2);
    await page.evaluate(() => document.exitFullscreen());
    await expect
      .poll(() => page.evaluate(() => document.fullscreenElement === null))
      .toBe(true);
    expect(await settledView(page)).toMatchObject({ scale: 1, x: 0, y: 0 });
  });

  test("keeps playing, pausing and seeking while zoomed", async ({ page }) => {
    const frame = await openCompare(page);
    const compare = page.getByRole("region", { name: "Compare" });
    const videos = compare.locator("video");
    await zoomButton(page, /^Zoom in$/).click();
    const bar = compare.getByRole("group", {
      name: "Controls for the comparison",
    });
    await expect(videos.first()).toHaveJSProperty("paused", false);
    await bar.getByRole("button", { name: /^Pause/ }).click();
    await expect(videos.first()).toHaveJSProperty("paused", true);
    const [paused] = await compareTimes(page);
    await bar.getByRole("slider", { name: "Seek the comparison" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(async () => (await compareTimes(page))[0])
      .toBeGreaterThan(paused);
    await expect(videos.first()).toHaveJSProperty("paused", true);
    await bar.getByRole("button", { name: /^Play/ }).click();
    await expect(videos.first()).toHaveJSProperty("paused", false);
    expect((await settledView(page)).scale).toBeCloseTo(Math.SQRT2, 2);
    await expect(frame).toHaveCSS("cursor", "grab");
  });

  test("sits above the bar in the corner, clear of the tags, and never overflows a phone's width", async ({
    page,
  }) => {
    const frame = await openCompare(page, 390);
    const inside = await frameInside(frame);
    const boxOf = async (locator: Locator) => (await locator.boundingBox())!;
    const chip = await boxOf(zoomChip(page));
    const sharp = await boxOf(frame.getByText("Sharp", { exact: true }));
    const bokeh = await boxOf(
      frame.getByText("Bokeh", { exact: false }).first(),
    );
    const bar = frame.getByRole("group", {
      name: "Controls for the comparison",
    });
    const barButtons = await bar.getByRole("button").all();
    const apart = (a: typeof chip, b: typeof chip) =>
      a.x + a.width <= b.x ||
      b.x + b.width <= a.x ||
      a.y + a.height <= b.y ||
      b.y + b.height <= a.y;
    expect(apart(chip, sharp)).toBe(true);
    expect(apart(chip, bokeh)).toBe(true);
    // In the bottom right corner, 8 px from its side, and above every button of the bar.
    expect(inside.x + inside.width - (chip.x + chip.width)).toBeCloseTo(8, 0);
    expect(chip.y).toBeGreaterThan(inside.y + inside.height / 2);
    for (const button of barButtons) {
      const box = await boxOf(button);
      expect(chip.y + chip.height).toBeLessThan(box.y);
    }
    const handle = await boxOf(divider(page));
    expect(apart(chip, handle)).toBe(true);
    // At every zoom its corner is where it was, it is at most 100 px wide, and the page does
    // not spill sideways.
    for (let step = 0; step < 4; step++) {
      await zoomButton(page, /^Zoom in$/).click();
    }
    await settledView(page);
    const zoomed = await boxOf(zoomChip(page));
    expect(zoomed.x + zoomed.width).toBeCloseTo(chip.x + chip.width, 1);
    expect(zoomed.y + zoomed.height).toBeCloseTo(chip.y + chip.height, 1);
    expect(zoomed.width).toBeLessThanOrEqual(100);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
});

/** A phone: a coarse pointer, where the small buttons have a 44 px target. */
test.describe("the compare frame's zoom buttons on a coarse pointer", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("have 44 px targets that overlap nothing, with the looks unchanged", async ({
    page,
  }) => {
    const frame = await openCompare(page, 390);
    expect(
      await page.evaluate(() => matchMedia("(pointer: coarse)").matches),
    ).toBe(true);
    await zoomButton(page, /^Zoom in$/).tap();
    await zoomButton(page, /^Zoom in$/).tap();
    await settledView(page);
    const buttons = await zoomChip(page).getByRole("button").all();
    expect(buttons).toHaveLength(3);
    type Rect = { x: number; y: number; width: number; height: number };
    const hits: { name: string; visual: Rect; hit: Rect }[] = [];
    for (const button of buttons) {
      const measured = await button.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const after = getComputedStyle(element, "::after");
        return {
          name: element.getAttribute("aria-label")!,
          visual: {
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
          },
          size: [parseFloat(after.width), parseFloat(after.height)],
        };
      });
      const { visual, size } = measured;
      // 28 px to look at, 44 px to touch, centered on the button.
      expect(visual.height).toBeCloseTo(28, 0);
      expect(size).toEqual([44, 44]);
      hits.push({
        name: measured.name,
        visual,
        hit: {
          x: visual.x + visual.width / 2 - 22,
          y: visual.y + visual.height / 2 - 22,
          width: 44,
          height: 44,
        },
      });
      // And a touch near the edge of that target is this button's, not another's.
      const owner = await page.evaluate(
        ([x, y]) =>
          document
            .elementFromPoint(x, y)
            ?.closest("button")
            ?.getAttribute("aria-label"),
        [
          visual.x + visual.width / 2 + 20,
          visual.y + visual.height / 2 - 20,
        ] as [number, number],
      );
      expect(owner).toBe(measured.name);
    }
    const apart = (a: Rect, b: Rect) =>
      a.x + a.width <= b.x + 0.01 ||
      b.x + b.width <= a.x + 0.01 ||
      a.y + a.height <= b.y + 0.01 ||
      b.y + b.height <= a.y + 0.01;
    for (const [index, one] of hits.entries()) {
      for (const other of hits.slice(index + 1)) {
        expect(apart(one.hit, other.hit)).toBe(true);
      }
      // Nor the tags, nor the bar's own buttons, whose targets are their size plus 4 px a side.
      for (const tag of ["Sharp", "Bokeh"]) {
        const box = (await frame
          .getByText(tag, { exact: tag === "Sharp" })
          .first()
          .boundingBox())!;
        expect(apart(one.hit, box)).toBe(true);
      }
      const bar = frame.getByRole("group", {
        name: "Controls for the comparison",
      });
      for (const button of await bar.getByRole("button").all()) {
        const box = (await button.boundingBox())!;
        const target = {
          x: box.x - 4,
          y: box.y - 4,
          width: box.width + 8,
          height: box.height + 8,
        };
        expect(apart(one.hit, target)).toBe(true);
      }
    }
    // The wider gap that makes room for them keeps the chip small.
    expect((await zoomChip(page).boundingBox())!.width).toBeLessThanOrEqual(
      140,
    );
  });
});

/** Touch: a pinch with two fingers, a drag with one while zoomed, and a double tap. */
test.describe("the compare frame's zoom by touch", () => {
  test.use({ hasTouch: true });

  const fingers = (
    cdp: CDPSession,
    type: "touchStart" | "touchMove" | "touchEnd",
    points: [number, number][],
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });

  test("pinches to zoom about the fingers' middle, and drags with one finger while zoomed", async ({
    page,
  }) => {
    const frame = await openCompare(page);
    const inside = await frameInside(frame);
    const layer = zoomLayers(page).first();
    const cdp = await page.context().newCDPSession(page);
    const y = inside.y + inside.height * 0.5;
    const left = inside.x + inside.width * 0.4;
    const right = inside.x + inside.width * 0.6;
    const middle = { x: (left + right) / 2, y };
    const pointer = await pictureAt(layer, middle.x, middle.y);

    // Two fingers apart: the zoom follows the distance between them.
    await fingers(cdp, "touchStart", [
      [left, y],
      [right, y],
    ]);
    for (let step = 1; step <= 10; step++) {
      const spread = step * 12;
      await fingers(cdp, "touchMove", [
        [left - spread, y],
        [right + spread, y],
      ]);
    }
    const apartBy = (right - left) / 2 + 120 + 120 - (right - left);
    await fingers(cdp, "touchEnd", []);
    const zoomed = await settledView(page);
    const expected = (right - left + 240) / (right - left);
    expect(zoomed.scale).toBeCloseTo(Math.min(expected, MAX_ZOOM), 1);
    expect(apartBy).toBeGreaterThan(0);
    // The point between the fingers stayed between them.
    const kept = await pictureAt(layer, middle.x, middle.y);
    expect(kept.x).toBeCloseTo(pointer.x, 1);
    expect(kept.y).toBeCloseTo(pointer.y, 1);
    // A pinch is not a tap on the divider: it stayed where it was.
    await expect(divider(page)).toHaveAttribute("aria-valuenow", "50");
    await expectOnePicture(page);

    // One finger drags the picture while it is zoomed, and the divider does not move.
    const before = await layerView(layer);
    const from: [number, number] = [inside.x + inside.width * 0.2, y];
    await fingers(cdp, "touchStart", [from]);
    for (let step = 1; step <= 6; step++) {
      await fingers(cdp, "touchMove", [[from[0] + step * 10, y + step * 5]]);
    }
    await fingers(cdp, "touchEnd", []);
    const after = await settledView(page);
    expect(after.x - before.x).toBeCloseTo(60, 0);
    expect(after.y - before.y).toBeCloseTo(30, 0);
    await expect(divider(page)).toHaveAttribute("aria-valuenow", "50");

    // Two fingers together bring it back down, and the last finger down carries on dragging.
    await fingers(cdp, "touchStart", [
      [left - 60, y],
      [right + 60, y],
    ]);
    for (let step = 1; step <= 12; step++) {
      await fingers(cdp, "touchMove", [
        [left - 60 + step * 10, y],
        [right + 60 - step * 10, y],
      ]);
    }
    await fingers(cdp, "touchEnd", []);
    expect((await settledView(page)).scale).toBeLessThan(zoomed.scale);
  });

  test("takes Safari's gesture events from a trackpad, and not from fingers the pointers pinch", async ({
    page,
  }) => {
    const frame = await openCompare(page);
    const inside = await frameInside(frame);
    const cdp = await page.context().newCDPSession(page);
    const y = inside.y + inside.height * 0.5;
    /** Sends Safari's pinch, which no other browser has, as it would arrive. */
    const gesture = (scale: number) =>
      frame.evaluate(
        (element, { scale, x, y }) => {
          for (const [type, by] of [
            ["gesturestart", 1],
            ["gesturechange", scale],
            ["gestureend", scale],
          ] as const) {
            element.dispatchEvent(
              Object.assign(new Event(type, { cancelable: true }), {
                scale: by,
                clientX: x,
                clientY: y,
              }),
            );
          }
        },
        { scale, x: inside.x + inside.width / 2, y },
      );

    // Two fingers that stay where they are: Safari's own event must not zoom on top of them.
    await fingers(cdp, "touchStart", [
      [inside.x + inside.width * 0.4, y],
      [inside.x + inside.width * 0.6, y],
    ]);
    await gesture(3);
    await fingers(cdp, "touchEnd", []);
    expect((await settledView(page)).scale).toBe(1);

    // With no finger down it is a trackpad's pinch, and zooms.
    await gesture(2);
    expect((await settledView(page)).scale).toBeCloseTo(2, 2);
  });

  test("keeps the picture point between the fingers there when only one finger moves", async ({
    page,
  }) => {
    const frame = await openCompare(page);
    const inside = await frameInside(frame);
    const layer = zoomLayers(page).first();
    const cdp = await page.context().newCDPSession(page);
    const y = inside.y + inside.height * 0.5;
    const still = inside.x + inside.width * 0.3;
    const from = inside.x + inside.width * 0.5;
    const to = inside.x + inside.width * 0.7;
    const point = await pictureAt(layer, (still + from) / 2, y);

    // The middle moves with the finger that moves, in a few large steps, as a quick hand does.
    await fingers(cdp, "touchStart", [
      [still, y],
      [from, y],
    ]);
    for (let step = 1; step <= 4; step++) {
      await fingers(cdp, "touchMove", [
        [still, y],
        [from + ((to - from) * step) / 4, y],
      ]);
    }
    await fingers(cdp, "touchEnd", []);
    expect((await settledView(page)).scale).toBeCloseTo(2, 2);
    const kept = await pictureAt(layer, (still + to) / 2, y);
    expect(kept.x).toBeCloseTo(point.x, 2);
    expect(kept.y).toBeCloseTo(point.y, 2);
  });

  test("goes between the whole frame and 2.5x with a double tap", async ({
    page,
  }) => {
    const frame = await openCompare(page);
    const inside = await frameInside(frame);
    const layer = zoomLayers(page).first();
    const x = inside.x + inside.width * 0.3;
    const y = inside.y + inside.height * 0.4;
    const pointer = await pictureAt(layer, x, y);
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
    const zoomed = await settledView(page);
    expect(zoomed.scale).toBeCloseTo(2.5, 2);
    const kept = await pictureAt(layer, x, y);
    expect(kept.x).toBeCloseTo(pointer.x, 2);
    expect(kept.y).toBeCloseTo(pointer.y, 2);
    await page.touchscreen.tap(inside.x + inside.width * 0.85, y);
    await page.touchscreen.tap(inside.x + inside.width * 0.85, y);
    expect(await settledView(page)).toMatchObject({ scale: 1, x: 0, y: 0 });
  });
});

test("fits each figure to a phone's width and opens it to zoom, with no sideways scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  // The Pipeline diagram and the concept figure are always on the page, and the real-frame
  // figure sits in a closed appendix.
  const figures = page.getByRole("button", { name: /^Open full size: / });
  await expect(figures.first()).toBeVisible();
  for (const figure of await figures.all()) {
    const image = figure.locator("img");
    const name = await figure.getAttribute("aria-label");
    if (!(await image.isVisible())) continue;
    await figure.scrollIntoViewIfNeeded();
    const box = (await image.boundingBox())!;
    // The 24 px of padding at each side leave 312 px of a 360 px screen (less a scrollbar).
    expect(box.x, name!).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, name!).toBeLessThanOrEqual(360 + 1);
    expect(box.width, name!).toBeGreaterThan(250);
    // Nothing around the figure scrolls sideways.
    const scrolls = await figure.evaluate((el) => {
      for (let n: Element | null = el; n; n = n.parentElement) {
        if (
          n.scrollWidth > n.clientWidth &&
          getComputedStyle(n).overflowX !== "visible"
        )
          return true;
      }
      return false;
    });
    expect(scrolls, name!).toBe(false);
  }
  await expect(page.getByText(/Scroll sideways to see the whole/)).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("region", { name: /Pipeline diagram/ }),
  ).toHaveCount(0);
  // The viewer is the way to read the diagram's labels on a phone, so it must show the picture
  // about as wide as the page does, not squeezed by a long caption.
  const diagram = page.getByRole("button", {
    name: /^Open full size: .*Stage A/,
  });
  await diagram.scrollIntoViewIfNeeded();
  const onPage = (await diagram.locator("img").boundingBox())!.width;
  await diagram.click();
  const stage = page.locator("[data-viewer-image]");
  await expect(stage).toBeVisible();
  const inViewer = (await stage.boundingBox())!;
  expect(inViewer.width).toBeGreaterThanOrEqual(onPage - 20);
  expect(inViewer.height).toBeGreaterThan(300);
  await page.keyboard.press("Escape");
  await expect(stage).toBeHidden();
  // A phone is told how to read the small labels, a wide screen is not.
  await expect(
    page.getByText("Tap a figure to open it and zoom in."),
  ).toHaveCount(3);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(
    page.getByText("Tap a figure to open it and zoom in.").first(),
  ).toBeHidden();
});

test("opens each section that explains something with text, never with a picture or a video", async ({
  page,
}) => {
  await page.goto("/");
  // Dataset opens on its four numbers: data, not a picture. Every other section's first
  // block is text.
  for (const name of [
    "Abstract",
    "Pipeline",
    "Layer-wise bokeh",
    "Streams",
    "Compare",
    "Results",
    "Cite",
  ]) {
    const region = page.getByRole("region", { name, exact: true });
    // The first of the section's paragraphs, pictures, videos, subheadings and tables, in page order, is a paragraph.
    const first = await region.evaluate(
      (section) =>
        section.querySelector("p, img, video, figure, svg, h3, table, pre")
          ?.tagName,
    );
    expect(first, name).toBe("P");
  }
});

test("sets the Stage A and Stage B paragraphs in the text column of the Abstract", async ({
  page,
}) => {
  await page.goto("/");
  const box = (region: string, nth: number) =>
    page
      .getByRole("region", { name: region, exact: true })
      .locator("p")
      .nth(nth)
      .evaluate((p) => {
        const r = p.getBoundingClientRect();
        return { left: r.left, width: r.width, top: r.top, bottom: r.bottom };
      });
  for (const width of [1440, 900, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const [abstract, a, b] = await Promise.all([
      box("Abstract", 0),
      box("Pipeline", 0),
      box("Pipeline", 1),
    ]);
    // Stage B sits below Stage A, and both share the Abstract's column.
    expect(b.top, `${width}px`).toBeGreaterThanOrEqual(a.bottom);
    for (const p of [a, b]) {
      expect(Math.abs(p.left - abstract.left), `${width}px`).toBeLessThan(1);
      expect(Math.abs(p.width - abstract.width), `${width}px`).toBeLessThan(1);
    }
  }
});

test("explains the pipeline stages, then layer-wise bokeh in a section of its own, and opens the real-frame appendix", async ({
  page,
}) => {
  await page.goto("/");
  const pipeline = page.getByRole("region", { name: "Pipeline", exact: true });
  const layerwise = page.getByRole("region", {
    name: "Layer-wise bokeh",
    exact: true,
  });
  // The same level as Pipeline and Streams, not a subsection of Pipeline.
  await expect(
    layerwise.getByRole("heading", { name: "Layer-wise bokeh", level: 2 }),
  ).toBeVisible();
  await expect(pipeline.getByRole("heading", { level: 3 })).toHaveCount(0);
  const details = layerwise.locator("details");
  const summary = details.locator("summary");
  const realFrames = details.locator(`img[src="${LAYERS.src}"]`);
  const overview = pipeline.locator(`img[src="${PIPELINE.diagram.src}"]`);
  const concept = layerwise.locator(`img[src="${CONCEPT.src}"]`);
  /** The parts of a section in page order: an image's source or an element's text. */
  const inOrder = (parts: Locator[]) =>
    parts
      .reduce((all, part) => all.or(part))
      .evaluateAll((elements) =>
        elements.map((el) => el.getAttribute("src") ?? el.textContent?.trim()),
      );
  expect(
    await inOrder([
      pipeline.getByText(PIPELINE.stageA, { exact: true }),
      pipeline.getByText(PIPELINE.stageB, { exact: true }),
      overview,
    ]),
  ).toEqual([PIPELINE.stageA, PIPELINE.stageB, PIPELINE.diagram.src]);
  expect(
    await inOrder([
      layerwise.getByText(PIPELINE.layers, { exact: true }),
      concept,
      summary,
    ]),
  ).toEqual([PIPELINE.layers, CONCEPT.src, "The same on real frames"]);
  await expect(details).toHaveJSProperty("open", false);
  await expect(realFrames).toHaveCount(1);
  await expect(realFrames).toBeHidden();
  await summary.click();
  await expect(details).toHaveJSProperty("open", true);
  await expect(realFrames).toBeVisible();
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
  const pipeline = pipelineFigures(page);
  await pipeline.locator("summary").click();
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
  const pipeline = pipelineFigures(page);
  await pipeline.locator("summary").click();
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

test("serves each stream as one 2048-pixel WebP named for the stream", async ({
  page,
}) => {
  await page.goto("/");
  const names = [
    "all-in-focus",
    "bokeh",
    "disparity",
    "alpha",
    "optical-flow",
    "occlusion",
  ];
  const region = page.getByRole("region", { name: "Streams", exact: true });
  for (const name of names) {
    const image = region.locator(`img[src="/media/${name}.webp"]`);
    await image.scrollIntoViewIfNeeded();
    await expect(image).toHaveCount(1);
    await expect
      .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBe(2048);
    expect(
      await image.evaluate((el: HTMLImageElement) => el.naturalHeight),
    ).toBe(2048);
  }
});

test("pages through the pipeline figures exposed on the page", async ({
  page,
}) => {
  await page.goto("/");
  const concept = page.getByRole("button", {
    name: `Open full size: ${CONCEPT.alt}`,
  });
  await concept.click();

  const viewer = page.getByRole("dialog", { name: "Picture viewer" });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByText("2 / 2")).toBeVisible();
  await expect(viewer.getByRole("img", { name: CONCEPT.alt })).toHaveAttribute(
    "src",
    CONCEPT.src,
  );
  await expect(
    viewer.getByText(CONCEPT.caption, { exact: true }),
  ).toBeVisible();

  await expect(
    viewer.getByRole("button", { name: "Next picture" }),
  ).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("ArrowRight");
  await expect(viewer.getByText("2 / 2")).toBeVisible();

  await page.keyboard.press("ArrowLeft");
  await expect(viewer.getByText("1 / 2")).toBeVisible();
  await expect(
    viewer.getByRole("img", { name: PIPELINE.diagram.alt }),
  ).toHaveAttribute("src", PIPELINE.diagram.src);

  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  await page
    .locator("section[aria-labelledby='layerwise-title'] summary")
    .click();
  await concept.click();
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
  ).toHaveAttribute("src", "/media/all-in-focus.webp");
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
  // A double click goes to the picture's own pixels, or 3x the whole picture if that is more:
  // the 2048-pixel file in this window is more, so it is 3.x.
  await page.mouse.dblclick(720, 420);
  await expect(zoom).toHaveText(/^[3-9](\.\d)?×$/);
  await page.mouse.dblclick(720, 420);
  await expect(zoom).toHaveText("1×");

  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  await expect(thumbnail).toBeFocused();
  await expect(page.locator("html")).not.toHaveCSS("overflow", "hidden");
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
});

test("keeps the viewer's keys working after a click on its bar, caption or picture", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const thumbnail = page.getByRole("button", {
    name: /Open full size: All in focus/,
  });
  await thumbnail.scrollIntoViewIfNeeded();
  await thumbnail.click();
  const viewer = page.getByRole("dialog", { name: "Picture viewer" });
  await expect(viewer.getByText("1 / 6")).toBeVisible();

  // A click that lands on no control leaves the focus on the dialog, and the keys still work.
  await viewer.locator("footer").click();
  await page.keyboard.press("ArrowRight");
  await expect(viewer.getByText("2 / 6")).toBeVisible();
  await page.mouse.click(720, 30);
  // Shift+Tab from there stays in the dialog, and the keys still work.
  await page.keyboard.press("Shift+Tab");
  expect(
    await page.evaluate(() => document.activeElement?.closest("dialog")),
  ).not.toBeNull();
  await viewer.locator("footer").click();
  await page.keyboard.press("+");
  await expect(
    viewer.getByRole("button", { name: /^Zoom \d/ }).first(),
  ).not.toHaveText("1×");
  await page.keyboard.press("0");

  // From the picture, Shift+Tab goes to the control before it, not around to the last one.
  await page.mouse.click(720, 450);
  await page.keyboard.press("Shift+Tab");
  const active = await page.evaluate(
    () => document.activeElement?.getAttribute("aria-label") ?? "",
  );
  expect(active).not.toBe("Next picture");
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
      .match(
        /\/media\/(night|street|canopy|skyline|blossom)-(?:allinfocus|bokeh)\.mp4/,
      );
    if (match) requests.push(match[1]);
  });
  await page.goto("/");
  const compare = page.getByRole("region", { name: "Compare" });
  const picker = compare.getByRole("radiogroup", { name: "Sequence" });
  await picker.scrollIntoViewIfNeeded();
  const tabs = picker.getByRole("radio");
  await expect(tabs).toHaveText(COMPARE_CLIPS.map((clip) => clip.label));
  await expect(
    picker.getByRole("radio", { name: COMPARE_CLIPS[0].label }),
  ).toBeChecked();
  // Only the chosen tab is a tab stop.
  expect(await tabs.evaluateAll((all) => all.map((el) => el.tabIndex))).toEqual(
    [0, -1, -1, -1, -1],
  );
  await expect.poll(() => requests.includes("night")).toBe(true);
  expect(requests.filter((name) => name !== "night")).toEqual([]);

  // Moved off the middle, so the reset below shows the remount.
  await divider(page).focus();
  await page.keyboard.press("End");
  await expect(divider(page)).toHaveAttribute("aria-valuenow", "100");

  // The keyboard works the tabs as a radio group: the arrow on the chosen one chooses the next.
  // The video remounts on the new clip.
  const street = picker.getByRole("radio", { name: "Street" });
  await picker.getByRole("radio", { name: COMPARE_CLIPS[0].label }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(street).toBeChecked();
  await expect(street).toBeFocused();
  await expect(
    picker.getByRole("radio", { name: COMPARE_CLIPS[0].label }),
  ).not.toBeChecked();
  const videos = compare.locator("video");
  await expect(videos).toHaveCount(2);
  await expect(videos.first()).toHaveAttribute(
    "src",
    /street-allinfocus\.mp4$/,
  );
  await expect(videos.last()).toHaveAttribute("src", /street-bokeh\.mp4$/);
  await expect.poll(() => requests.includes("street")).toBe(true);
  // One divider, back in the middle, and the clip that was not chosen was never asked for.
  await expect(divider(page)).toHaveAttribute("aria-valuenow", "50");
  for (const other of ["canopy", "skyline", "blossom"]) {
    expect(requests).not.toContain(other);
  }

  await picker.getByRole("radio", { name: "Blossom" }).click();
  await expect(videos.first()).toHaveAttribute(
    "src",
    /blossom-allinfocus\.mp4$/,
  );
  await expect.poll(() => requests.includes("blossom")).toBe(true);
});

const strengthGroup = (page: Page) =>
  page
    .getByRole("region", { name: "Compare" })
    .getByRole("radiogroup", { name: "Bokeh strength" });

test("offers the bokeh strengths as a radio group that opens on 16", async ({
  page,
}) => {
  await page.goto("/");
  const group = strengthGroup(page);
  await group.scrollIntoViewIfNeeded();
  const radios = group.getByRole("radio");
  await expect(radios).toHaveText(COMPARE_STRENGTHS.map(String));
  await expect(radios).toHaveText(["4", "8", "16", "24", "32"]);
  const chosen = (name: string) =>
    group.getByRole("radio", { name, exact: true });
  await expect(chosen("16")).toBeChecked();
  for (const name of ["4", "8", "24", "32"]) {
    await expect(chosen(name)).not.toBeChecked();
  }
  // Each option is a 44 px target, and only the chosen one is a tab stop.
  for (const radio of await radios.all()) {
    expect((await radio.boundingBox())!.height).toBeCloseTo(44, 0);
  }
  expect(
    await radios.evaluateAll((all) => all.map((el) => el.tabIndex)),
  ).toEqual([-1, -1, 0, -1, -1]);
  // The strength on show is written beside the Bokeh tag.
  const compare = page.getByRole("region", { name: "Compare" });
  await expect(compare.getByText("strength 16")).toBeVisible();

  // The arrows move to the next option and choose it, wrapping round; Home and End go to the
  // ends.
  await chosen("16").focus();
  for (const [key, name] of [
    ["ArrowRight", "24"],
    ["End", "32"],
    ["ArrowRight", "4"],
    ["ArrowLeft", "32"],
    ["ArrowUp", "24"],
    ["Home", "4"],
    ["ArrowDown", "8"],
  ] as const) {
    await page.keyboard.press(key);
    await expect(chosen(name)).toBeChecked();
    await expect(chosen(name)).toBeFocused();
  }
});

/** The background of the chosen option of the strength tabs, which sits inside that option. */
const STRENGTH_INDICATOR =
  '[role="radiogroup"][aria-label="Bokeh strength"] [aria-checked="true"] > span[aria-hidden]';

/**
 * Press 32 on the strength tabs and watch where the background goes: it ends behind 32, and
 * passes between 16 and 32 on the way unless it moves at once.
 */
async function slideToThirtyTwo(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const group = strengthGroup(page);
  await group.scrollIntoViewIfNeeded();
  // A press before hydration would prove nothing.
  await page.waitForFunction(() =>
    Object.keys(
      document.querySelector('[role="radiogroup"] [role="radio"]')!,
    ).some((key) => key.startsWith("__reactProps")),
  );
  const radio = (name: string) =>
    group.getByRole("radio", { name, exact: true });
  const from = (await radio("16").boundingBox())!.x;
  const to = (await radio("32").boundingBox())!.x;
  expect((await page.locator(STRENGTH_INDICATOR).boundingBox())!.x).toBeCloseTo(
    from,
    0,
  );

  const sliding = trackIndicator(page, to, 10_000, STRENGTH_INDICATOR);
  await radio("32").click();
  await expect(radio("32")).toBeChecked();
  const edges = await sliding;
  expect(edges.at(-1)).toBeCloseTo(to, 0);
  return { edges, from, to };
}

test("slides the strength tabs' background to the chosen option", async ({
  page,
}) => {
  const { edges, from, to } = await slideToThirtyTwo(page);
  // On its way it was drawn between the two options, not only at either.
  expect(edges.some((x) => x > from + 8 && x < to - 8)).toBe(true);
});

test("moves the strength tabs' background at once when motion is reduced", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { edges, from, to } = await slideToThirtyTwo(page);
  expect(edges.filter((x) => x > from + 2 && x < to - 2)).toEqual([]);
});

/**
 * The two rows under the video are two pills of one height, centered, one under the other,
 * with no caption. Every option stays inside its pill at a phone's width, down to the 360 px
 * the page lays out in, which a classic scrollbar's gutter narrows, so that window is wider.
 */
for (const { name, width, laidOut } of [
  { name: "a desktop", width: 1440, laidOut: false },
  { name: "a phone", width: 390, laidOut: false },
  { name: "the narrowest phone", width: 360, laidOut: true },
]) {
  test(`lays out the sequence and strength tabs as two centered pills on ${name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    if (laidOut) {
      const gutter = await page.evaluate(
        () => window.innerWidth - document.documentElement.clientWidth,
      );
      await page.setViewportSize({ width: width + gutter, height: 900 });
    }
    const compare = page.getByRole("region", { name: "Compare" });
    const sequence = compare.getByRole("radiogroup", { name: "Sequence" });
    const strength = strengthGroup(page);
    await sequence.scrollIntoViewIfNeeded();
    // Nothing between the two rows but the gap, and no visible caption for either.
    await expect(
      compare.getByText("Bokeh strength", { exact: true }),
    ).toHaveCount(0);
    const first = (await sequence.boundingBox())!;
    const second = (await strength.boundingBox())!;
    expect(first.height).toBeCloseTo(second.height, 0);
    expect(second.y - (first.y + first.height)).toBeCloseTo(12, 0);
    // Centered on one line, the middle of the section's column that holds them both.
    const column = (await sequence.locator("..").boundingBox())!;
    const middle = (box: { x: number; width: number }) => box.x + box.width / 2;
    expect(middle(first)).toBeCloseTo(middle(second), 0);
    expect(middle(first)).toBeCloseTo(middle(column), 0);
    // Every option is a 44 px target inside its pill, which has a radius of more than half its
    // height.
    for (const group of [sequence, strength]) {
      const pill = (await group.boundingBox())!;
      for (const radio of await group.getByRole("radio").all()) {
        const box = (await radio.boundingBox())!;
        expect(box.height).toBeCloseTo(44, 0);
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.x).toBeGreaterThanOrEqual(pill.x);
        expect(box.x + box.width).toBeLessThanOrEqual(pill.x + pill.width);
        // The label is inside its option too, not running over the pill behind it.
        const label = (await radio
          .locator(":scope > span:last-child")
          .boundingBox())!;
        expect(label.x).toBeGreaterThanOrEqual(box.x);
        expect(label.x + label.width).toBeLessThanOrEqual(box.x + box.width);
      }
      const radius = await group.evaluate((element) =>
        parseFloat(getComputedStyle(element).borderTopLeftRadius),
      );
      expect(radius).toBeGreaterThan(first.height / 2);
    }
    // Nothing spills sideways.
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
}

test("ships every video and poster the Compare section names", () => {
  // Every strength of every sequence, and the sharp clip of each, with their posters.
  const files = COMPARE_CLIPS.flatMap((clip) => [
    clip.sharp,
    ...COMPARE_STRENGTHS.map((strength) => clip.bokehByStrength[strength]),
  ]).flatMap(({ src, poster }) => [src, poster]);
  expect(files).toHaveLength(
    COMPARE_CLIPS.length * (1 + COMPARE_STRENGTHS.length) * 2,
  );
  expect(new Set(files).size).toBe(files.length);
  for (const file of files) {
    expect(
      statSync(path.join(process.cwd(), "public", file)).size,
    ).toBeGreaterThan(0);
  }
});

test.describe("without script", () => {
  test.use({ javaScriptEnabled: false });

  test("draws the chosen option's background in the page the server sent", async ({
    page,
  }) => {
    await page.goto("/");
    const compare = page.getByRole("region", { name: "Compare" });
    for (const [group, chosen] of [
      ["Sequence", COMPARE_CLIPS[0].label],
      ["Bokeh strength", "16"],
    ]) {
      const tabs = compare.getByRole("radiogroup", { name: group });
      await tabs.scrollIntoViewIfNeeded();
      const radio = tabs.getByRole("radio", { name: chosen, exact: true });
      const background = radio.locator("> span[aria-hidden]");
      await expect(background).toHaveCount(1);
      const [behind, over] = [
        (await background.boundingBox())!,
        (await radio.boundingBox())!,
      ];
      expect(behind.x).toBeCloseTo(over.x, 0);
      expect(behind.width).toBeCloseTo(over.width, 0);
      expect(
        await background.evaluate(
          (element) => getComputedStyle(element).backgroundColor,
        ),
      ).toBe("rgb(23, 23, 23)");
      // The other options carry none.
      await expect(tabs.locator("> button > span[aria-hidden]")).toHaveCount(1);
    }
  });
});

/**
 * A strength swaps the bokeh clip for the one at that strength, on the frame the pair is on,
 * and a paused pair stays paused. Only the clips asked for are fetched: the strength the page
 * opens with and the one chosen.
 */
test("swaps the bokeh clip at the chosen strength on the same frame, and a pause stays a pause", async ({
  page,
}) => {
  const requests = new Set<string>();
  page.on("request", (request) => {
    const match = request.url().match(/\/media\/(night-bokeh[^/?]*\.mp4)/);
    if (match) requests.add(match[1]);
  });
  await page.goto("/");
  const compare = page.getByRole("region", { name: "Compare" });
  const videos = compare.locator("video");
  const bar = compare.getByRole("group", {
    name: "Controls for the comparison",
  });
  await bar.scrollIntoViewIfNeeded();
  await expect(videos.first()).toHaveJSProperty("paused", false);
  await expect(videos.last()).toHaveAttribute("src", /night-bokeh\.mp4$/);

  // Pause away from the first frame, with the seek key moving a twentieth of the clip.
  await bar.getByRole("slider", { name: "Seek the comparison" }).focus();
  await page.keyboard.press("k");
  await expect(videos.first()).toHaveJSProperty("paused", true);
  for (let step = 0; step < 4; step++) await page.keyboard.press("ArrowRight");
  await expect
    .poll(async () => (await compareTimes(page))[0])
    .toBeGreaterThan(0.5);
  await page.waitForTimeout(300);
  const [before] = await compareTimes(page);

  await strengthGroup(page)
    .getByRole("radio", { name: "32", exact: true })
    .click();
  // The new clip takes the old one's place, and the pair is on one frame, at the same time.
  await expect(videos).toHaveCount(2);
  await expect(videos.last()).toHaveAttribute("src", /night-bokeh-s32\.mp4$/);
  await expect(compare.getByText("strength 32")).toBeVisible();
  await expect
    .poll(async () => {
      const [first, second] = await compareTimes(page);
      return (
        Math.abs(first - before) < 1 / 24 && Math.abs(first - second) < 1 / 48
      );
    })
    .toBe(true);
  // Paused stays paused, and nothing moves on.
  await page.waitForTimeout(500);
  await expect(videos.first()).toHaveJSProperty("paused", true);
  await expect(videos.last()).toHaveJSProperty("paused", true);
  const [first, second] = await compareTimes(page);
  expect(Math.abs(first - before)).toBeLessThan(1 / 24);
  expect(Math.abs(first - second)).toBeLessThan(1 / 48);
  // The clips at the strengths nobody chose were never asked for.
  expect([...requests].sort()).toEqual([
    "night-bokeh-s32.mp4",
    "night-bokeh.mp4",
  ]);
});

test("swaps the bokeh clip while it plays, and keeps playing on one clock", async ({
  page,
}) => {
  await page.goto("/");
  const compare = page.getByRole("region", { name: "Compare" });
  const videos = compare.locator("video");
  await strengthGroup(page).scrollIntoViewIfNeeded();
  await expect(videos.first()).toHaveJSProperty("paused", false);
  // The divider is not touched by a swap, so it keeps where it was put.
  await divider(page).focus();
  await page.keyboard.press("End");
  await expect(divider(page)).toHaveAttribute("aria-valuenow", "100");

  await strengthGroup(page)
    .getByRole("radio", { name: "24", exact: true })
    .click();
  await expect(videos).toHaveCount(2);
  await expect(videos.last()).toHaveAttribute("src", /night-bokeh-s24\.mp4$/);
  await expect(
    strengthGroup(page).getByRole("radio", { name: "24" }),
  ).toBeChecked();
  await expect(videos.first()).toHaveJSProperty("paused", false);
  await expect(videos.last()).toHaveJSProperty("paused", false);
  await expect(divider(page)).toHaveAttribute("aria-valuenow", "100");
  await page.waitForTimeout(800);
  const [first, second] = await compareTimes(page);
  expect(Math.abs(first - second)).toBeLessThan(0.1);
});

/**
 * A press of play or pause while the new clip is still on its way is what the pair does once
 * it arrives: a pause is not undone by the swap, and a play swaps while it plays.
 */
test("keeps a play or pause pressed during a strength swap", async ({
  page,
}) => {
  // A slow machine, as CI's two cores are: a swap while playing must not wait for the new clip
  // to catch a moving clock.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  // Each chosen clip is held back until the test lets it through.
  const gates = new Map<string, () => void>();
  const opened = new Map(
    ["24", "32"].map((strength) => [
      strength,
      new Promise<void>((resolve) => gates.set(strength, resolve)),
    ]),
  );
  await page.route(/night-bokeh-s(24|32)\.mp4$/, async (route) => {
    const strength = route
      .request()
      .url()
      .match(/-s(\d+)\.mp4$/)![1];
    await opened.get(strength);
    await route.continue();
  });
  const release = (strength: string) => gates.get(strength)!();
  await page.goto("/");
  const compare = page.getByRole("region", { name: "Compare" });
  const videos = compare.locator("video");
  const play = compare.getByRole("button", {
    name: /^(Play|Pause) the comparison$/,
  });
  await strengthGroup(page).scrollIntoViewIfNeeded();
  await expect(videos.first()).toHaveJSProperty("paused", false);

  // Playing, then 24: the pair holds still while the clip is fetched; play, then pause.
  await strengthGroup(page)
    .getByRole("radio", { name: "24", exact: true })
    .click();
  await expect(videos).toHaveCount(3);
  await expect(videos.first()).toHaveJSProperty("paused", true);
  await play.click();
  await expect(videos.first()).toHaveJSProperty("paused", false);
  await play.click();
  await expect(videos.first()).toHaveJSProperty("paused", true);
  release("24");
  await expect(videos).toHaveCount(2);
  await expect(videos.last()).toHaveAttribute("src", /night-bokeh-s24\.mp4$/);
  await page.waitForTimeout(500);
  await expect(videos.first()).toHaveJSProperty("paused", true);
  await expect(videos.last()).toHaveJSProperty("paused", true);

  // Paused, then 32, then play while it is fetched: it swaps while it plays.
  await strengthGroup(page)
    .getByRole("radio", { name: "32", exact: true })
    .click();
  await expect(videos).toHaveCount(3);
  await play.click();
  await expect(videos.first()).toHaveJSProperty("paused", false);
  release("32");
  await expect(videos).toHaveCount(2);
  await expect(videos.last()).toHaveAttribute("src", /night-bokeh-s32\.mp4$/);
  await expect(videos.first()).toHaveJSProperty("paused", false);
  await expect(videos.last()).toHaveJSProperty("paused", false);
  // A pause right after the handover, while the new clip may still be seeking, stops both on
  // the middle of one frame.
  await play.click();
  await expect(videos.first()).toHaveJSProperty("paused", true);
  await expect(videos.last()).toHaveJSProperty("paused", true);
  await expect(videos.last()).toHaveJSProperty("seeking", false);
  await expect(videos.first()).toHaveJSProperty("seeking", false);
  const [clock, follower] = await compareTimes(page);
  expect(Math.abs(clock - follower)).toBeLessThan(1 / 48);
  expect(Math.abs(((clock * 24) % 1) - 0.5)).toBeLessThan(0.01);
});

test("stops both compare clips on the same frame, however long they played", async ({
  page,
}) => {
  // The clips are 2048 pixels square: on CI's two cores, a seek and a decode take long enough
  // that the steps below pass the default 30 s.
  test.slow();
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
  const street = compare.getByRole("radio", { name: "Street" });
  await street.scrollIntoViewIfNeeded();
  await street.click();
  await expect(videos.first()).toHaveAttribute(
    "src",
    /street-allinfocus\.mp4$/,
  );
  await expect(videos.first()).toHaveJSProperty("paused", false);
  // The clock has frames to show; a slow runner takes a while to fetch the file. The follower
  // has its metadata: it decodes only once it plays, and on a runner with no GPU two clips of
  // 2048 pixels may take longer than this test needs. The steps below set its time, which is
  // what they check.
  await expect
    .poll(
      () => videos.first().evaluate((el: HTMLVideoElement) => el.readyState),
      {
        timeout: 40_000,
      },
    )
    .toBeGreaterThanOrEqual(3);
  await expect
    .poll(
      () => videos.last().evaluate((el: HTMLVideoElement) => el.readyState),
      {
        timeout: 40_000,
      },
    )
    .toBeGreaterThanOrEqual(1);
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
