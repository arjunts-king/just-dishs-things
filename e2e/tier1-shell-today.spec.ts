import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  assertNoHorizontalOverflow,
  attachConsoleErrorGuard,
  closeActiveDialog,
  expectSeededToday,
  formatDateLabels,
  getSectionHeading,
  getStoredState,
  gotoApp,
  isMobileViewport,
  MOBILE_MORE_SECTIONS,
  MOBILE_PRIMARY_SECTIONS,
  navigateTo,
  SECTIONS,
} from './helpers';

let assertNoErrors: (() => void) | undefined;

test.beforeEach(({ page }) => {
  assertNoErrors = attachConsoleErrorGuard(page);
});

test.afterEach(() => {
  assertNoErrors?.();
  assertNoErrors = undefined;
});

async function reloadAndWaitMain(page: Page): Promise<Locator> {
  await page.reload({ waitUntil: 'domcontentloaded' });
  const main = page.getByRole('main');
  await expect(main).toBeVisible();
  await expect(page.getByRole('navigation').first()).toBeVisible();
  return main;
}

async function waitForDialogVisible(dialog: Locator, timeout = 1_500): Promise<boolean> {
  return dialog
    .waitFor({ state: 'visible', timeout })
    .then(() => true)
    .catch(() => false);
}

async function findCardByHeading(
  main: Locator,
  headingPattern: RegExp
): Promise<Locator> {
  const region = main.getByRole('region', { name: headingPattern }).last();
  if ((await region.count()) > 0) {
    return region;
  }

  const heading = main.getByRole('heading', { name: headingPattern }).first();
  await expect(heading).toBeVisible();
  const headingTag = await heading.evaluate((el) => el.tagName.toLowerCase());
  const levelMatch = headingTag.match(/^h([1-6])$/);
  const sameOrHigherSelector = levelMatch
    ? Array.from({ length: Number.parseInt(levelMatch[1], 10) }, (_, i) => `h${i + 1}`)
        .concat('[role="heading"]')
        .join(', ')
    : '[role="heading"]';

  const semantic = main
    .locator('section, article, [role="region"]')
    .filter({ has: heading })
    .last();

  if ((await semantic.count()) > 0) {
    const headingCount = await semantic.locator(sameOrHigherSelector).count();
    if (headingCount <= 1) {
      return semantic;
    }
  }

  const ancestors = heading.locator('xpath=ancestor::*');
  const count = await ancestors.count();
  let chosen = heading.locator('xpath=..');

  for (let i = count - 1; i >= 0; i -= 1) {
    const candidate = ancestors.nth(i);
    const tag = await candidate.evaluate((el) => el.tagName.toLowerCase());
    if (tag === 'main' || tag === 'body' || tag === 'html') {
      break;
    }
    const headingCount = await candidate.locator(sameOrHigherSelector).count();
    if (headingCount > 1) {
      break;
    }
    chosen = candidate;
  }

  return chosen;
}

async function findWaterCard(main: Locator): Promise<Locator> {
  const glassBtn = main.getByRole('button', { name: /\+?\s*glass/i }).first();
  await expect(glassBtn).toBeVisible();

  const ancestors = glassBtn.locator('xpath=ancestor::*');
  const count = await ancestors.count();
  for (let i = count - 1; i >= 0; i -= 1) {
    const candidate = ancestors.nth(i);
    const tag = await candidate.evaluate((el) => el.tagName.toLowerCase());
    if (tag === 'main' || tag === 'body' || tag === 'html') {
      break;
    }
    const hasBottle =
      (await candidate.getByRole('button', { name: /\+?\s*bottle/i }).count()) > 0;
    if (!hasBottle) {
      continue;
    }
    const text = ((await candidate.innerText().catch(() => '')) || '').replace(/,/g, '');
    const hasMlText = /\d+\s*(?:\/\s*\d[\d,]*\s*)?ml\b/i.test(text);
    const hasMlAria = (await candidate.locator('[aria-label*="ml" i]').count()) > 0;
    if (hasMlText || hasMlAria) {
      return candidate;
    }
  }

  return glassBtn.locator('xpath=ancestor::*[self::section or self::article][1]').last();
}

async function findQuoteCard(main: Locator, saveBtn: Locator): Promise<Locator> {
  const ancestors = saveBtn.locator('xpath=ancestor::*');
  const count = await ancestors.count();
  for (let i = count - 1; i >= 0; i -= 1) {
    const candidate = ancestors.nth(i);
    const tag = await candidate.evaluate((el) => el.tagName.toLowerCase());
    if (tag === 'main' || tag === 'body' || tag === 'html') {
      break;
    }
    const hasNext = (await candidate.getByRole('button', { name: /next/i }).count()) > 0;
    if (!hasNext) {
      continue;
    }
    const hasQuoteContent =
      (await candidate.locator('blockquote, q, p').count()) > 0 ||
      tag === 'section' ||
      tag === 'article';
    if (hasQuoteContent) {
      return candidate;
    }
  }
  return main.locator('section, article').filter({ has: saveBtn }).last();
}

async function readDailyProgressPct(main: Locator): Promise<number> {
  const progressBar = main.getByRole('progressbar').first();
  if (await progressBar.isVisible().catch(() => false)) {
    const valNow = await progressBar.getAttribute('aria-valuenow');
    if (valNow !== null && /^\d+$/.test(valNow.trim())) {
      return Number.parseInt(valNow.trim(), 10);
    }
    const label = (await progressBar.getAttribute('aria-label')) ?? '';
    const m = label.match(/(\d{1,3})\s*%/);
    if (m) {
      return Number.parseInt(m[1], 10);
    }
  }

  const labelledPct = main.locator('[aria-label*="%"]').first();
  if ((await labelledPct.count()) > 0) {
    const label = (await labelledPct.getAttribute('aria-label')) ?? '';
    const m = label.match(/(\d{1,3})\s*%/);
    if (m) {
      return Number.parseInt(m[1], 10);
    }
  }

  const pctText = await main.getByText(/\b\d{1,3}\s*%/).first().innerText();
  const match = pctText.match(/(\d{1,3})\s*%/);
  if (!match) {
    throw new Error(`Could not parse daily progress percentage from "${pctText}"`);
  }
  return Number.parseInt(match[1], 10);
}

async function readQuoteText(quoteCard: Locator): Promise<string> {
  const quoteSemantic = quoteCard.locator('blockquote, q').first();
  if (await quoteSemantic.isVisible().catch(() => false)) {
    const text = (await quoteSemantic.innerText()).replace(/\s+/g, ' ').trim();
    if (text.length > 0) {
      return text;
    }
  }

  const paragraphs = quoteCard.locator('p');
  const pCount = await paragraphs.count();
  for (let i = 0; i < pCount; i += 1) {
    const p = paragraphs.nth(i);
    if (await p.isVisible().catch(() => false)) {
      const text = (await p.innerText()).replace(/\s+/g, ' ').trim();
      if (text.length > 8 && !/^daily\s+(?:quote|inspiration)$/i.test(text)) {
        return text;
      }
    }
  }

  return (await quoteCard.innerText()).replace(/\s+/g, ' ').trim();
}

async function readWaterMl(waterCard: Locator): Promise<number> {
  const text = (await waterCard.innerText()).replace(/,/g, '');
  const match = text.match(/(\d{1,5})\s*(?:\/\s*\d+\s*)?ml\b/i);
  if (match) {
    return Number.parseInt(match[1], 10);
  }
  const ariaLabel = await waterCard
    .locator('[aria-label*="ml" i]')
    .first()
    .getAttribute('aria-label')
    .catch(() => null);
  if (ariaLabel) {
    const labelMatch = ariaLabel.replace(/,/g, '').match(/(\d{1,5})\s*ml\b/i);
    if (labelMatch) {
      return Number.parseInt(labelMatch[1], 10);
    }
  }
  throw new Error(`Could not parse water ml from "${text}"`);
}

async function readStepsCount(stepsCard: Locator): Promise<number> {
  const spin = stepsCard.getByRole('spinbutton').first();
  if (await spin.isVisible().catch(() => false)) {
    const val = (await spin.inputValue()).replace(/,/g, '').trim();
    if (/^\d+$/.test(val)) {
      return Number.parseInt(val, 10);
    }
  }

  const ariaStep = stepsCard.locator('[aria-label*="step" i]').first();
  if ((await ariaStep.count()) > 0) {
    const label = ((await ariaStep.getAttribute('aria-label')) ?? '').replace(/,/g, '');
    const m = label.match(/(\d{1,6})\s*(?:\/\s*\d+\s*)?steps?/i);
    if (m) {
      return Number.parseInt(m[1], 10);
    }
  }

  const text = (await stepsCard.innerText()).replace(/,/g, '');
  const match = text.match(/\b(\d{1,6})\s*(?:\/\s*\d+\s*)?steps?\b/i);
  if (match) {
    return Number.parseInt(match[1], 10);
  }
  const fallbackDigits = text.match(/\b(\d{1,6})\b/);
  if (fallbackDigits) {
    return Number.parseInt(fallbackDigits[1], 10);
  }
  throw new Error(`Could not parse steps count from "${text}"`);
}

async function readReadingPages(readingCard: Locator): Promise<number> {
  const spin = readingCard.getByRole('spinbutton').first();
  if (await spin.isVisible().catch(() => false)) {
    const val = (await spin.inputValue()).trim();
    if (/^\d+$/.test(val)) {
      return Number.parseInt(val, 10);
    }
  }

  const ariaPages = readingCard.locator('[aria-label*="page" i]').first();
  if ((await ariaPages.count()) > 0) {
    const label = (await ariaPages.getAttribute('aria-label')) ?? '';
    const m = label.match(/(\d{1,5})\s*(?:\/\s*\d+\s*)?pages?/i);
    if (m) {
      return Number.parseInt(m[1], 10);
    }
  }

  const text = await readingCard.innerText();
  const match = text.match(/\b(\d{1,5})\s*(?:\/\s*\d+\s*)?pages?\b/i);
  if (match) {
    return Number.parseInt(match[1], 10);
  }
  const fallbackDigits = text.match(/\b(\d{1,5})\b/);
  if (fallbackDigits) {
    return Number.parseInt(fallbackDigits[1], 10);
  }
  throw new Error(`Could not parse reading pages from "${text}"`);
}

async function findTimeBlockContainer(
  main: Locator,
  targetLabel: RegExp,
  otherLabels: RegExp[]
): Promise<Locator> {
  const anchor = main
    .getByRole('heading', { name: targetLabel })
    .or(main.getByText(targetLabel))
    .first();
  await expect(anchor).toBeVisible();

  const ancestors = anchor.locator('xpath=ancestor-or-self::*');
  const count = await ancestors.count();
  let chosen = anchor.locator('xpath=..');

  for (let i = count - 1; i >= 0; i -= 1) {
    const candidate = ancestors.nth(i);
    const tag = await candidate.evaluate((el) => el.tagName.toLowerCase());
    if (tag === 'main' || tag === 'body' || tag === 'html') {
      break;
    }
    const headingTexts = await candidate
      .locator('h1, h2, h3, h4, h5, h6, [role="heading"]')
      .allInnerTexts()
      .catch(() => []);
    if (headingTexts.length > 0) {
      const containsOtherHeading = otherLabels.some((pattern) =>
        headingTexts.some((txt) => pattern.test(txt.trim()))
      );
      if (containsOtherHeading) {
        break;
      }
    } else {
      const labelTexts = await candidate.evaluate((el) => {
        const out: string[] = [];
        const nodes = Array.from(el.querySelectorAll('legend, summary, strong, span, p, div'));
        for (const node of nodes) {
          if (node.closest('li, [role="listitem"]')) continue;
          if (node.querySelector('input[type="checkbox"], [role="checkbox"]')) continue;
          const txt = (node.textContent ?? '').trim();
          if (txt.length > 0 && txt.length <= 24) {
            out.push(txt);
          }
        }
        return out;
      });
      const containsOtherLabel = otherLabels.some((pattern) =>
        labelTexts.some((txt) => pattern.test(txt))
      );
      if (containsOtherLabel) {
        break;
      }
    }
    chosen = candidate;
  }

  return chosen;
}

test.describe('F1: Visual Theme & Navigation Shell (Tier 1)', () => {
  test("F1-T1-01: opens without login and renders Just Dish's Things branding, main, and navigation", async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    await expectSeededToday(page);
    await expect(page.getByRole('navigation').first()).toBeVisible();

    const brandLocators = page
      .getByText(/just\s*dish's\s*things/i)
      .or(page.getByRole('img', { name: /just\s*dish's\s*things/i }))
      .or(page.getByLabel(/just\s*dish's\s*things/i));
    const visibleBrandCount = await brandLocators.evaluateAll(
      (elements) =>
        elements.filter((el) => {
          const rect = el.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        }).length
    );
    expect(visibleBrandCount).toBeGreaterThan(0);

    await expect.poll(() => getStoredState(page)).not.toBeNull();
    await assertNoHorizontalOverflow(page);
  });

  test('F1-T1-02: desktop sidebar navigates all 9 sections with active pill state', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoApp(page, { clearStorage: true });

    const nav = page.getByRole('navigation').first();
    await expect(nav).toBeVisible();

    for (const section of SECTIONS) {
      await navigateTo(page, section);

      const namePattern = new RegExp(`^${section}$`, 'i');
      const navItem = nav
        .getByRole('button', { name: namePattern })
        .or(nav.getByRole('link', { name: namePattern }))
        .first();

      const ariaCurrent = await navItem.getAttribute('aria-current');
      const ariaPressed = await navItem.getAttribute('aria-pressed');
      const ariaSelected = await navItem.getAttribute('aria-selected');
      expect(
        ariaCurrent === 'page' ||
          ariaCurrent === 'true' ||
          ariaPressed === 'true' ||
          ariaSelected === 'true',
        `Expected active pill state on desktop nav item "${section}"`
      ).toBe(true);

      if (section === 'Today') {
        await expectSeededToday(page);
      } else {
        const sectionRegex =
          section === 'My Week'
            ? /my\s*week|week/i
            : section === 'Me'
              ? /\bMe\b/i
              : new RegExp(`\\b${section}\\b`, 'i');
        const heading = getSectionHeading(page, sectionRegex);
        const fallbackText = page.getByRole('main').getByText(sectionRegex).first();
        await expect(heading.or(fallbackText).first()).toBeVisible();
      }
    }

    await assertNoHorizontalOverflow(page);
  });

  test('F1-T1-03: mobile bottom bar and More drawer navigate all 9 sections', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoApp(page, { clearStorage: true });

    const nav = page.getByRole('navigation').first();
    await expect(nav).toBeVisible();

    for (const primary of MOBILE_PRIMARY_SECTIONS) {
      const pattern = new RegExp(`^${primary}$`, 'i');
      await expect(
        nav
          .getByRole('button', { name: pattern })
          .or(nav.getByRole('link', { name: pattern }))
          .first()
      ).toBeVisible();
    }
    const moreBtn = nav.getByRole('button', { name: /^more$/i }).first();
    await expect(moreBtn).toBeVisible();

    for (const section of MOBILE_PRIMARY_SECTIONS) {
      await navigateTo(page, section);
      const pattern = new RegExp(`^${section}$`, 'i');
      const item = nav
        .getByRole('button', { name: pattern })
        .or(nav.getByRole('link', { name: pattern }))
        .first();
      const ariaCurrent = await item.getAttribute('aria-current');
      const ariaPressed = await item.getAttribute('aria-pressed');
      const ariaSelected = await item.getAttribute('aria-selected');
      expect(
        ariaCurrent === 'page' ||
          ariaCurrent === 'true' ||
          ariaPressed === 'true' ||
          ariaSelected === 'true',
        `Expected active state on mobile primary nav "${section}"`
      ).toBe(true);

      if (section === 'Today') {
        await expectSeededToday(page);
      } else {
        const sectionRegex =
          section === 'My Week'
            ? /my\s*week|week/i
            : section === 'Me'
              ? /\bMe\b/i
              : new RegExp(`\\b${section}\\b`, 'i');
        await expect(
          getSectionHeading(page, sectionRegex)
            .or(page.getByRole('main').getByText(sectionRegex).first())
            .first()
        ).toBeVisible();
      }
    }

    await moreBtn.click();
    const drawer = page.getByRole('dialog').last();
    const hasDrawer = await waitForDialogVisible(drawer);
    const drawerScope: Page | Locator = hasDrawer ? drawer : page;
    for (const moreSection of MOBILE_MORE_SECTIONS) {
      const pattern = new RegExp(`^${moreSection}$`, 'i');
      await expect(
        drawerScope
          .getByRole('button', { name: pattern })
          .or(drawerScope.getByRole('link', { name: pattern }))
          .first()
      ).toBeVisible();
    }
    await closeActiveDialog(page);

    for (const section of MOBILE_MORE_SECTIONS) {
      await navigateTo(page, section);
      const sectionRegex =
        section === 'Me' ? /\bMe\b/i : new RegExp(`\\b${section}\\b`, 'i');
      await expect(
        getSectionHeading(page, sectionRegex)
          .or(page.getByRole('main').getByText(sectionRegex).first())
          .first()
      ).toBeVisible();
    }

    await assertNoHorizontalOverflow(page);
  });

  test('F1-T1-04: dot-matrix numbers expose accessible numeric values alongside visual display', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const pctAccessible = main
      .getByText(/\d{1,3}\s*%/)
      .or(main.getByLabel(/\d{1,3}\s*%/))
      .first();
    await expect(pctAccessible).toBeAttached();

    const accessibleSvgNumberCount = await main.evaluate((root) => {
      const svgs = Array.from(root.querySelectorAll('svg'));
      let matches = 0;
      for (const svg of svgs) {
        const container = svg.parentElement ?? svg;
        const ownLabel = svg.getAttribute('aria-label') ?? '';
        const parentLabel = container.getAttribute('aria-label') ?? '';
        const containerText = container.textContent ?? '';
        if (
          /\d+/.test(ownLabel) ||
          /\d+/.test(parentLabel) ||
          /\d+/.test(containerText)
        ) {
          matches += 1;
        }
      }
      return matches;
    });
    expect(accessibleSvgNumberCount).toBeGreaterThanOrEqual(1);

    await navigateTo(page, 'Sleep');
    const sleepMain = page.getByRole('main');
    await expect(
      sleepMain
        .getByText(/\b\d+(?:\.\d+)?\s*h(?:ours?|rs?)?\b/i)
        .or(sleepMain.getByLabel(/\d+(?:\.\d+)?\s*h/i))
        .first()
    ).toBeAttached();

    await assertNoHorizontalOverflow(page);
  });

  test('F1-T1-05: 2027 Dream Planner context and primary navigation controls are wired with no dead buttons', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    await expect(page.getByText(/2027/).first()).toBeVisible();

    for (const section of SECTIONS) {
      await navigateTo(page, section);
      const main = page.getByRole('main');
      const text = (await main.innerText()).trim();
      expect(text.length).toBeGreaterThan(0);

      if (section === 'Today') {
        await expectSeededToday(page);
      } else {
        const sectionRegex =
          section === 'My Week'
            ? /my\s*week|week/i
            : section === 'Me'
              ? /\bMe\b/i
              : new RegExp(`\\b${section}\\b`, 'i');
        await expect(
          getSectionHeading(page, sectionRegex)
            .or(main.getByText(sectionRegex).first())
            .first()
        ).toBeVisible();
      }

      const buttons = main.getByRole('button');
      const count = await buttons.count();
      for (let i = 0; i < Math.min(count, 8); i += 1) {
        const btn = buttons.nth(i);
        if (await btn.isVisible().catch(() => false)) {
          const accessibleLabel =
            (await btn.innerText().catch(() => '')).trim() ||
            ((await btn.getAttribute('aria-label')) ?? '').trim() ||
            ((await btn.getAttribute('title')) ?? '').trim();
          expect(accessibleLabel.length).toBeGreaterThan(0);
        }
      }
    }

    await navigateTo(page, 'My Week');
    const weekMain = page.getByRole('main');
    const monthBtn = weekMain
      .getByRole('button', { name: /^month$/i })
      .or(weekMain.getByRole('tab', { name: /^month$/i }))
      .first();
    await expect(monthBtn).toBeVisible();
    await monthBtn.click();
    await expect
      .poll(async () => {
        const p = await monthBtn.getAttribute('aria-pressed');
        const s = await monthBtn.getAttribute('aria-selected');
        return p === 'true' || s === 'true';
      })
      .toBe(true);

    await navigateTo(page, 'Goals');
    const goalsMain = page.getByRole('main');
    await expect(goalsMain.getByText(/2027/).first()).toBeVisible();
    const mindControl = goalsMain
      .getByRole('button', { name: /\bmind\b/i })
      .or(goalsMain.getByRole('tab', { name: /\bmind\b/i }))
      .or(goalsMain.getByRole('radio', { name: /\bmind\b/i }))
      .first();
    await expect(mindControl).toBeVisible();
    await mindControl.click();
    await expect
      .poll(async () => {
        const pressed = await mindControl.getAttribute('aria-pressed');
        const selected = await mindControl.getAttribute('aria-selected');
        const checked = await mindControl.getAttribute('aria-checked');
        const headingVisible = await goalsMain
          .getByRole('heading', { name: /\bmind\b/i })
          .first()
          .isVisible()
          .catch(() => false);
        return (
          pressed === 'true' ||
          selected === 'true' ||
          checked === 'true' ||
          headingVisible
        );
      })
      .toBe(true);

    await navigateTo(page, 'Today');
    const todayMain = page.getByRole('main');
    const waterCard = await findWaterCard(todayMain);
    const beforeMl = await readWaterMl(waterCard);
    await waterCard.getByRole('button', { name: /\+?\s*glass/i }).first().click();
    await expect.poll(() => readWaterMl(waterCard)).toBe(beforeMl + 250);
    await waterCard.getByRole('button', { name: /^undo$/i }).first().click();
    await expect.poll(() => readWaterMl(waterCard)).toBe(beforeMl);

    await expectSeededToday(page);
    await assertNoHorizontalOverflow(page);
  });
});

test.describe('F2: Today Bento-Grid Dashboard (Tier 1)', () => {
  test('F2-T1-01: opens on real local calendar date with seeded sample data and greeting', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    await expectSeededToday(page);
    const main = page.getByRole('main');

    await expect(
      main.getByText(/good\s+(?:morning|afternoon|evening)|welcome/i).first()
    ).toBeVisible();
    await expect
      .poll(() => main.getByRole('checkbox').count())
      .toBeGreaterThanOrEqual(1);
    await expect(main.getByRole('button', { name: /\+?\s*glass/i }).first()).toBeVisible();
    await expect(
      main.getByRole('button', { name: /save\s*to\s*notes/i }).first()
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('F2-T1-02: 14-day date strip selects another day and updates active selected date state', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    const todayLabels = formatDateLabels(today);
    const tomorrowLabels = formatDateLabels(tomorrow);

    const todayBtn = main
      .locator(
        'button[aria-current="date"], button[aria-pressed="true"], button[aria-selected="true"]'
      )
      .filter({ hasText: new RegExp(`\\b${todayLabels.dayNumber}\\b`) })
      .first();
    await expect(todayBtn).toBeVisible();

    const strip = todayBtn.locator('xpath=ancestor::*[count(.//button)>=7][1]');
    await expect
      .poll(() => strip.getByRole('button').count())
      .toBeGreaterThanOrEqual(7);

    const tomorrowBtn = strip
      .getByRole('button', { name: new RegExp(`\\b${tomorrowLabels.dayNumber}\\b`) })
      .filter({
        hasText: new RegExp(
          `${tomorrowLabels.weekdayShort}|${tomorrowLabels.dayNumber}`,
          'i'
        ),
      })
      .first();
    await tomorrowBtn.scrollIntoViewIfNeeded();
    await tomorrowBtn.click();

    await expect
      .poll(async () => {
        const pressed = await tomorrowBtn.getAttribute('aria-pressed');
        const selected = await tomorrowBtn.getAttribute('aria-selected');
        const current = await tomorrowBtn.getAttribute('aria-current');
        return pressed === 'true' || selected === 'true' || current === 'date' || current === 'true';
      })
      .toBe(true);

    const todayPressed = await todayBtn.getAttribute('aria-pressed');
    const todaySelected = await todayBtn.getAttribute('aria-selected');
    expect(todayPressed === 'true' || todaySelected === 'true').toBe(false);

    await assertNoHorizontalOverflow(page);
  });

  test('F2-T1-03: daily progress percentage renders in dot-matrix numerals and updates when a task completes', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const beforePct = await readDailyProgressPct(main);
    expect(beforePct).toBeGreaterThanOrEqual(0);
    expect(beforePct).toBeLessThanOrEqual(100);

    const firstUnchecked = main.getByRole('checkbox', { checked: false }).first();
    await expect(firstUnchecked).toBeVisible();
    await firstUnchecked.click();

    if ((await readDailyProgressPct(main)) === beforePct) {
      const secondUnchecked = main.getByRole('checkbox', { checked: false }).first();
      if (await secondUnchecked.isVisible().catch(() => false)) {
        await secondUnchecked.click();
      }
    }

    await expect.poll(() => readDailyProgressPct(main)).toBeGreaterThan(beforePct);
    await assertNoHorizontalOverflow(page);
  });

  test('F2-T1-04: daily quote card cycles to a new quote on Next and saves quote to Notes', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const saveBtn = main.getByRole('button', { name: /save\s*to\s*notes/i }).first();
    await expect(saveBtn).toBeVisible();

    const quoteCard = await findQuoteCard(main, saveBtn);
    const initialQuote = await readQuoteText(quoteCard);

    const nextBtn = quoteCard.getByRole('button', { name: /next/i }).first();
    await expect(nextBtn).toBeVisible();
    await nextBtn.click();

    await expect.poll(() => readQuoteText(quoteCard)).not.toBe(initialQuote);
    const cycledQuote = await readQuoteText(quoteCard);

    await saveBtn.click();
    await navigateTo(page, 'Notes');

    const cleanedQuote = cycledQuote.replace(/^["'\u201c\u2018]+|["'\u201d\u2019]+$/g, '').trim();
    const snippet = cleanedQuote.slice(0, Math.min(24, cleanedQuote.length)).trim();
    expect(snippet.length).toBeGreaterThanOrEqual(6);

    await expect(page.getByRole('main').getByText(snippet).first()).toBeVisible();

    const reloadedMain = await reloadAndWaitMain(page);
    const notesHeadingVisible = await getSectionHeading(page, /notes/i)
      .isVisible()
      .catch(() => false);
    if (!notesHeadingVisible) {
      await navigateTo(page, 'Notes');
    }
    await expect(reloadedMain.getByText(snippet).first()).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test('F2-T1-05: 3D coverflow tracker jumper switches slides and jumps directly to target section', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const coverflowSection = main
      .locator('section, article, [role="region"]')
      .filter({ hasText: /sleep|habits|study|goals/i })
      .filter({ has: page.getByRole('button', { name: /next|study|sleep|goals|open/i }) })
      .last();
    await expect(coverflowSection).toBeVisible();
    await coverflowSection.scrollIntoViewIfNeeded();

    const readSlideSignature = async (): Promise<string> => {
      const active = coverflowSection
        .locator(
          '[aria-current="true"], [aria-current="step"], [aria-pressed="true"], [aria-selected="true"], [data-active="true"]'
        )
        .first();
      const activeTxt = (await active.innerText().catch(() => '')).trim();
      const activeAria = ((await active.getAttribute('aria-label').catch(() => '')) ?? '').trim();
      const jumpBtn = coverflowSection
        .getByRole('button', {
          name: /study|sleep|goals|habits|hydration|water|supplements?|steps?|open|jump|go\s*to/i,
        })
        .or(
          coverflowSection.getByRole('link', {
            name: /study|sleep|goals|habits|hydration|water|supplements?|steps?|open|jump|go\s*to/i,
          })
        )
        .first();
      const jumpTxt = (await jumpBtn.innerText().catch(() => '')).trim();
      const jumpAria = ((await jumpBtn.getAttribute('aria-label').catch(() => '')) ?? '').trim();
      const fullTxt = (await coverflowSection.innerText().catch(() => ''))
        .replace(/\s+/g, ' ')
        .trim();
      return `${activeTxt}|${activeAria}|${jumpTxt}|${jumpAria}|${fullTxt}`;
    };

    const initialSig = await readSlideSignature();
    const nextSlideBtn = coverflowSection
      .getByRole('button', { name: /next\s*(?:slide|tracker|card)?|›|>/i })
      .first();
    const slideSelectors = coverflowSection.getByRole('button', {
      name: /\b(?:sleep|habits|study|goals|hydration|supplements?|steps?)\b/i,
    });

    if (await nextSlideBtn.isVisible().catch(() => false)) {
      await nextSlideBtn.click();
    } else {
      const slideCount = await slideSelectors.count();
      expect(slideCount).toBeGreaterThanOrEqual(2);
      await slideSelectors.nth(1).click();
    }

    await expect.poll(() => readSlideSignature()).not.toBe(initialSig);

    const sectionMatcher = /\b(study|sleep|goals|habits)\b/i;
    const readActiveSlideLabel = async (): Promise<string> => {
      const active = coverflowSection
        .locator(
          '[aria-current="true"], [aria-current="step"], [aria-pressed="true"], [aria-selected="true"], [data-active="true"]'
        )
        .first();
      const activeText = (await active.innerText().catch(() => '')).trim();
      const activeAria = ((await active.getAttribute('aria-label').catch(() => '')) ?? '').trim();
      if (sectionMatcher.test(`${activeText} ${activeAria}`)) {
        return `${activeText} ${activeAria}`.trim();
      }
      const activeHeading = coverflowSection.getByRole('heading').last();
      const headingText = (await activeHeading.innerText().catch(() => '')).trim();
      if (sectionMatcher.test(headingText)) {
        return headingText;
      }
      const jumpCandidate = coverflowSection
        .getByRole('button', { name: /open|jump|go\s*to|study|sleep|goals|habits/i })
        .or(
          coverflowSection.getByRole('link', {
            name: /open|jump|go\s*to|study|sleep|goals|habits/i,
          })
        )
        .first();
      const jTxt = (await jumpCandidate.innerText().catch(() => '')).trim();
      const jAria = ((await jumpCandidate.getAttribute('aria-label').catch(() => '')) ?? '').trim();
      return `${activeText} ${activeAria} ${jTxt} ${jAria}`.trim();
    };

    if (!sectionMatcher.test(await readActiveSlideLabel())) {
      if (await nextSlideBtn.isVisible().catch(() => false)) {
        for (let step = 0; step < 6; step += 1) {
          if (sectionMatcher.test(await readActiveSlideLabel())) break;
          await nextSlideBtn.click();
        }
      } else if ((await slideSelectors.count()) > 0) {
        const targetSlide = coverflowSection
          .getByRole('button', { name: sectionMatcher })
          .first();
        if (await targetSlide.isVisible().catch(() => false)) {
          await targetSlide.click();
        }
      }
    }

    const activeLabel = await readActiveSlideLabel();
    const targetMatch = activeLabel.match(sectionMatcher);
    expect(
      targetMatch,
      `Expected active coverflow slide label to identify a target section, got "${activeLabel}"`
    ).not.toBeNull();
    const expectedHeadingRegex = new RegExp(`\\b${targetMatch![1].toLowerCase()}\\b`, 'i');

    const openCta = coverflowSection
      .getByRole('button', { name: /open|jump|go\s*to/i })
      .or(coverflowSection.getByRole('link', { name: /open|jump|go\s*to/i }))
      .first();
    const fallbackJump = coverflowSection
      .getByRole('button', { name: expectedHeadingRegex })
      .or(coverflowSection.getByRole('link', { name: expectedHeadingRegex }))
      .first();
    const targetJumpBtn = (await openCta.isVisible().catch(() => false))
      ? openCta
      : fallbackJump;
    await expect(targetJumpBtn).toBeVisible();
    await targetJumpBtn.click();

    await expect
      .poll(async () => {
        const headingVisible = await getSectionHeading(page, expectedHeadingRegex)
          .isVisible()
          .catch(() => false);
        const nav = page.getByRole('navigation').first();
        const todayNav = nav
          .getByRole('button', { name: /^today$/i })
          .or(nav.getByRole('link', { name: /^today$/i }))
          .first();
        const todayCurrent = await todayNav.getAttribute('aria-current').catch(() => null);
        const todayPressed = await todayNav.getAttribute('aria-pressed').catch(() => null);
        const todaySelected = await todayNav.getAttribute('aria-selected').catch(() => null);
        const todayStillActive =
          todayCurrent === 'page' ||
          todayCurrent === 'true' ||
          todayPressed === 'true' ||
          todaySelected === 'true';
        return headingVisible && !todayStillActive;
      })
      .toBe(true);

    await assertNoHorizontalOverflow(page);
  });
});

test.describe('F3: Today Daily Planner (Tier 1)', () => {
  test('F3-T1-01: Top 3 priorities display preloaded items, allow editing, and toggle completion', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const prioritiesCard = await findCardByHeading(main, /top\s*3|priorit/i);
    await expect(prioritiesCard).toBeVisible();
    await expect
      .poll(() => prioritiesCard.getByRole('checkbox').count())
      .toBeGreaterThanOrEqual(1);

    const editBtn = prioritiesCard.getByRole('button', { name: /edit/i }).first();
    if (await editBtn.isVisible().catch(() => false)) {
      await editBtn.click();
    }

    const priorityInput = prioritiesCard.getByRole('textbox').first();
    await expect(priorityInput).toBeVisible();
    await priorityInput.fill('Launch 2027 portfolio');

    const saveBtn = prioritiesCard.getByRole('button', { name: /^save$|^done$|^update$/i }).first();
    if (await saveBtn.isVisible().catch(() => false)) {
      await saveBtn.click();
    } else {
      await priorityInput.press('Enter');
    }

    await expect(prioritiesCard.getByText('Launch 2027 portfolio').first()).toBeVisible();

    const firstCheckbox = prioritiesCard.getByRole('checkbox').first();
    const wasChecked = await firstCheckbox.isChecked();
    await firstCheckbox.click();
    expect(await firstCheckbox.isChecked()).toBe(!wasChecked);

    const reloadedMain = await reloadAndWaitMain(page);
    const reloadedCard = await findCardByHeading(reloadedMain, /top\s*3|priorit/i);
    await expect(reloadedCard.getByText('Launch 2027 portfolio').first()).toBeVisible();
    expect(await reloadedCard.getByRole('checkbox').first().isChecked()).toBe(!wasChecked);

    await assertNoHorizontalOverflow(page);
  });

  test('F3-T1-02: Morning, Afternoon, and Evening hourly time blocks render on Today', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    await expect(main.getByText(/\bmorning\b/i).first()).toBeVisible();
    await expect(main.getByText(/\bafternoon\b/i).first()).toBeVisible();
    await expect(main.getByText(/\bevening\b/i).first()).toBeVisible();

    const hourMarkerCount = await main
      .getByText(/\b(?:0?[6-9]|1[0-9]|2[0-2]):00\b|\b(?:6|7|8|9|10|11|12|1|2|3|4|5|6|7|8|9)\s*(?:am|pm)\b/i)
      .count();
    expect(hourMarkerCount).toBeGreaterThanOrEqual(3);

    await assertNoHorizontalOverflow(page);
  });

  test('F3-T1-03: adds a new to-do item and persists across page.reload()', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const todoInput = main
      .getByPlaceholder(/add\s*(?:a\s*)?(?:to-?do|task)/i)
      .or(main.getByLabel(/add\s*(?:a\s*)?(?:to-?do|task)|new\s*(?:to-?do|task)/i))
      .first();
    await expect(todoInput).toBeVisible();
    await todoInput.fill('Review 2027 reading list');

    const addBtn = todoInput
      .locator('xpath=ancestor::*[self::form or .//button][1]')
      .getByRole('button', { name: /add|create|\+/i })
      .first();
    if (await addBtn.isVisible().catch(() => false)) {
      await addBtn.click();
    } else {
      await todoInput.press('Enter');
    }

    await expect(main.getByText('Review 2027 reading list').first()).toBeVisible();

    const reloadedMain = await reloadAndWaitMain(page);
    await expect(reloadedMain.getByText('Review 2027 reading list').first()).toBeVisible();
    expect(JSON.stringify(await getStoredState(page))).toContain('Review 2027 reading list');

    await assertNoHorizontalOverflow(page);
  });

  test('F3-T1-04: edits an existing to-do title, completes it, and updates daily progress', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const todoInput = main
      .getByPlaceholder(/add\s*(?:a\s*)?(?:to-?do|task)/i)
      .or(main.getByLabel(/add\s*(?:a\s*)?(?:to-?do|task)|new\s*(?:to-?do|task)/i))
      .first();
    await todoInput.fill('Draft sprint notes');
    const draftAddBtn = todoInput
      .locator('xpath=ancestor::*[self::form or .//button][1]')
      .getByRole('button', { name: /add|create|\+/i })
      .first();
    if (await draftAddBtn.isVisible().catch(() => false)) {
      await draftAddBtn.click();
    } else {
      await todoInput.press('Enter');
    }
    await expect(main.getByText('Draft sprint notes').first()).toBeVisible();

    const targetRow = main
      .locator('li, [role="listitem"], article, div')
      .filter({ hasText: 'Draft sprint notes' })
      .filter({ has: page.getByRole('checkbox') })
      .last();

    const editBtn = targetRow.getByRole('button', { name: /edit/i }).first();
    if (await editBtn.isVisible().catch(() => false)) {
      await editBtn.click();
    }

    const editInput = targetRow.getByRole('textbox').first();
    await expect(editInput).toBeVisible();
    await editInput.fill('Finalize sprint notes');

    const saveBtn = targetRow.getByRole('button', { name: /^save$|^done$|^update$/i }).first();
    if (await saveBtn.isVisible().catch(() => false)) {
      await saveBtn.click();
    } else {
      await editInput.press('Enter');
    }

    await expect(main.getByText('Finalize sprint notes').first()).toBeVisible();
    await expect(main.getByText('Draft sprint notes')).toHaveCount(0);

    const beforePct = await readDailyProgressPct(main);
    const updatedRow = main
      .locator('li, [role="listitem"], article, div')
      .filter({ hasText: 'Finalize sprint notes' })
      .filter({ has: page.getByRole('checkbox') })
      .last();
    const rowCheckbox = updatedRow.getByRole('checkbox').first();
    await rowCheckbox.click();
    await expect(rowCheckbox).toBeChecked();

    await expect.poll(() => readDailyProgressPct(main)).toBeGreaterThan(beforePct);

    const reloadedMain = await reloadAndWaitMain(page);
    const reloadedRow = reloadedMain
      .locator('li, [role="listitem"], article, div')
      .filter({ hasText: 'Finalize sprint notes' })
      .filter({ has: page.getByRole('checkbox') })
      .last();
    await expect(reloadedRow.getByRole('checkbox').first()).toBeChecked();

    await assertNoHorizontalOverflow(page);
  });

  test('F3-T1-05: reschedules a to-do between time blocks (desktop drag or mobile accessible control)', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const todoInput = main
      .getByPlaceholder(/add\s*(?:a\s*)?(?:to-?do|task)/i)
      .or(main.getByLabel(/add\s*(?:a\s*)?(?:to-?do|task)|new\s*(?:to-?do|task)/i))
      .first();
    await todoInput.fill('Stretch and hydrate task');
    const rescheduleAddBtn = todoInput
      .locator('xpath=ancestor::*[self::form or .//button][1]')
      .getByRole('button', { name: /add|create|\+/i })
      .first();
    if (await rescheduleAddBtn.isVisible().catch(() => false)) {
      await rescheduleAddBtn.click();
    } else {
      await todoInput.press('Enter');
    }
    await expect(main.getByText('Stretch and hydrate task').first()).toBeVisible();

    const todoRow = main
      .locator('li, [role="listitem"], article, div')
      .filter({ hasText: 'Stretch and hydrate task' })
      .filter({ has: page.getByRole('checkbox') })
      .last();

    const afternoonBlock = await findTimeBlockContainer(main, /\bafternoon\b/i, [
      /\bmorning\b/i,
      /\bevening\b/i,
    ]);

    const mobile = await isMobileViewport(page);
    if (!mobile) {
      const dragHandle = todoRow
        .locator('[draggable="true"], [aria-roledescription*="drag" i], button[aria-label*="drag" i]')
        .first();
      const source = (await dragHandle.count()) > 0 ? dragHandle : todoRow;
      await source.scrollIntoViewIfNeeded();
      await afternoonBlock.scrollIntoViewIfNeeded();
      await source.dragTo(afternoonBlock);
    }

    const alreadyMoved = await afternoonBlock
      .getByText('Stretch and hydrate task')
      .first()
      .isVisible()
      .catch(() => false);

    if (!alreadyMoved) {
      const slotSelect = todoRow.getByRole('combobox').first();
      if (await slotSelect.isVisible().catch(() => false)) {
        const options = await slotSelect.locator('option').allInnerTexts();
        const afternoonOpt = options.find((opt) => /afternoon/i.test(opt));
        if (afternoonOpt) {
          await slotSelect.selectOption({ label: afternoonOpt });
        } else {
          await slotSelect.selectOption({ index: 1 });
        }
      } else {
        const moveBtn = todoRow
          .getByRole('button', { name: /reschedule|move|afternoon|slot|time/i })
          .first();
        await expect(moveBtn).toBeVisible();
        await moveBtn.click();

        const afternoonChoice = page
          .getByRole('button', { name: /afternoon/i })
          .or(page.getByRole('menuitem', { name: /afternoon/i }))
          .or(page.getByRole('option', { name: /afternoon/i }))
          .first();
        if (await afternoonChoice.isVisible().catch(() => false)) {
          await afternoonChoice.click();
        }
      }
    }

    await expect(
      afternoonBlock.getByText('Stretch and hydrate task').first()
    ).toBeVisible();

    const reloadedMain = await reloadAndWaitMain(page);
    const reloadedAfternoon = await findTimeBlockContainer(reloadedMain, /\bafternoon\b/i, [
      /\bmorning\b/i,
      /\bevening\b/i,
    ]);
    await expect(
      reloadedAfternoon.getByText('Stretch and hydrate task').first()
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });
});

test.describe('F4: Today Food, Water, Supplements, Steps, Reading & Medals (Tier 1)', () => {
  test('F4-T1-01: water tracker + glass (+250ml), + bottle (+500ml), and Undo update intake accurately', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const waterCard = await findWaterCard(main);
    const glassBtn = waterCard.getByRole('button', { name: /\+?\s*glass/i }).first();
    const bottleBtn = waterCard.getByRole('button', { name: /\+?\s*bottle/i }).first();
    const undoBtn = waterCard.getByRole('button', { name: /^undo$/i }).first();

    const initialMl = await readWaterMl(waterCard);
    await glassBtn.click();
    await expect.poll(() => readWaterMl(waterCard)).toBe(initialMl + 250);

    await bottleBtn.click();
    await expect.poll(() => readWaterMl(waterCard)).toBe(initialMl + 750);

    await undoBtn.click();
    await expect.poll(() => readWaterMl(waterCard)).toBe(initialMl + 250);

    const reloadedMain = await reloadAndWaitMain(page);
    const reloadedWaterCard = await findWaterCard(reloadedMain);
    await expect.poll(() => readWaterMl(reloadedWaterCard)).toBe(initialMl + 250);

    await assertNoHorizontalOverflow(page);
  });

  test('F4-T1-02: food tracker logs a new meal entry and toggles sugar-free streak', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const foodCard = await findCardByHeading(main, /food|meals?|nutrition/i);
    await expect(foodCard).toBeVisible();

    const mealInput = foodCard
      .getByPlaceholder(/meal|food|eat|breakfast|lunch|dinner|snack/i)
      .or(foodCard.getByRole('textbox'))
      .first();
    await expect(mealInput).toBeVisible();
    await mealInput.fill('Matcha chia bowl');

    const logBtn = mealInput
      .locator('xpath=ancestor::*[self::form or .//button][1]')
      .getByRole('button', { name: /^(?:add|log|save|\+)(?:\s+meal)?$/i })
      .first();
    if (await logBtn.isVisible().catch(() => false)) {
      await logBtn.click();
    } else {
      await mealInput.press('Enter');
    }

    await expect(foodCard.getByText('Matcha chia bowl').first()).toBeVisible();

    const sugarToggle = foodCard
      .getByRole('button', { name: /sugar[\s-]*free/i })
      .or(foodCard.getByRole('checkbox', { name: /sugar[\s-]*free/i }))
      .or(foodCard.getByRole('switch', { name: /sugar[\s-]*free/i }))
      .first();
    await expect(sugarToggle).toBeVisible();

    const beforePressed = await sugarToggle.getAttribute('aria-pressed');
    const beforeChecked = await sugarToggle.getAttribute('aria-checked');
    const beforeText = await foodCard.innerText();
    await sugarToggle.click();

    await expect
      .poll(async () => {
        const afterPressed = await sugarToggle.getAttribute('aria-pressed');
        const afterChecked = await sugarToggle.getAttribute('aria-checked');
        const afterText = await foodCard.innerText();
        return (
          afterPressed !== beforePressed ||
          afterChecked !== beforeChecked ||
          afterText !== beforeText
        );
      })
      .toBe(true);

    const reloadedMain = await reloadAndWaitMain(page);
    const reloadedFoodCard = await findCardByHeading(reloadedMain, /food|meals?|nutrition/i);
    await expect(reloadedFoodCard.getByText('Matcha chia bowl').first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('F4-T1-03: supplement pill cards display reminder times, toggle Taken, and add/edit a supplement', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const suppCard = await findCardByHeading(main, /supplements?|vitamins?/i);
    await expect(suppCard).toBeVisible();

    await expect(
      suppCard.getByText(/\b\d{1,2}:\d{2}\s*(?:am|pm)?\b/i).first()
    ).toBeVisible();

    const takenToggle = suppCard
      .getByRole('button', { name: /taken|mark\s*taken/i })
      .or(suppCard.getByRole('checkbox', { name: /taken/i }))
      .first();
    await expect(takenToggle).toBeVisible();

    const beforePressed = await takenToggle.getAttribute('aria-pressed');
    const beforeChecked = await takenToggle.getAttribute('aria-checked');
    const beforeLabel = (await takenToggle.innerText().catch(() => '')).trim();
    await takenToggle.click();

    await expect
      .poll(async () => {
        const afterPressed = await takenToggle.getAttribute('aria-pressed');
        const afterChecked = await takenToggle.getAttribute('aria-checked');
        const afterLabel = (await takenToggle.innerText().catch(() => '')).trim();
        return (
          afterPressed !== beforePressed ||
          afterChecked !== beforeChecked ||
          afterLabel !== beforeLabel
        );
      })
      .toBe(true);

    const addSuppBtn = suppCard.getByRole('button', { name: /add/i }).first();
    await expect(addSuppBtn).toBeVisible();
    await addSuppBtn.click();

    const dialog = page.getByRole('dialog').last();
    const formScope: Locator = (await waitForDialogVisible(dialog))
      ? dialog
      : suppCard;

    const nameInput = formScope
      .getByLabel(/name|supplement/i)
      .or(formScope.getByPlaceholder(/name|supplement|vitamin/i))
      .or(formScope.getByRole('textbox'))
      .first();
    await nameInput.fill('Magnesium Glycinate');

    const timeInput = formScope
      .locator('input[type="time"]')
      .or(formScope.getByLabel(/time|reminder/i))
      .first();
    if (await timeInput.isVisible().catch(() => false)) {
      await timeInput.fill('21:00');
    }

    await formScope
      .getByRole('button', { name: /^(save|add|create|done)$/i })
      .first()
      .click();
    await expect(suppCard.getByText('Magnesium Glycinate').first()).toBeVisible();

    const targetSupp = suppCard
      .locator('article, li, div')
      .filter({ hasText: 'Magnesium Glycinate' })
      .filter({ has: page.getByRole('button', { name: /edit/i }) })
      .last();
    const editBtn =
      (await targetSupp.count()) > 0
        ? targetSupp.getByRole('button', { name: /edit/i }).first()
        : suppCard.getByRole('button', { name: /edit/i }).last();
    await editBtn.click();

    const editDialog = page.getByRole('dialog').last();
    const editScope: Locator = (await waitForDialogVisible(editDialog))
      ? editDialog
      : suppCard;
    const editNameInput = editScope
      .getByLabel(/name|supplement/i)
      .or(editScope.getByPlaceholder(/name|supplement|vitamin/i))
      .or(editScope.getByRole('textbox'))
      .first();
    await editNameInput.fill('Magnesium L-Threonate');
    await editScope
      .getByRole('button', { name: /^(save|update|done)$/i })
      .first()
      .click();

    await expect(suppCard.getByText('Magnesium L-Threonate').first()).toBeVisible();

    const reloadedMain = await reloadAndWaitMain(page);
    const reloadedSuppCard = await findCardByHeading(reloadedMain, /supplements?|vitamins?/i);
    await expect(
      reloadedSuppCard.getByText('Magnesium L-Threonate').first()
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('F4-T1-04: steps tracker updates daily step count and persists across reload', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const stepsCard = await findCardByHeading(main, /steps/i);
    await expect(stepsCard).toBeVisible();

    const initialSteps = await readStepsCount(stepsCard);
    const incrementBtn = stepsCard
      .getByRole('button', { name: /\+|add/i })
      .first();

    if (await incrementBtn.isVisible().catch(() => false)) {
      await incrementBtn.click();
    } else {
      const spin = stepsCard.getByRole('spinbutton').first();
      await spin.fill(String(initialSteps + 500));
      await spin.press('Enter');
    }

    await expect.poll(() => readStepsCount(stepsCard)).toBeGreaterThan(initialSteps);
    const updatedSteps = await readStepsCount(stepsCard);

    const reloadedMain = await reloadAndWaitMain(page);
    const reloadedStepsCard = await findCardByHeading(reloadedMain, /steps/i);
    await expect.poll(() => readStepsCount(reloadedStepsCard)).toBe(updatedSteps);

    await assertNoHorizontalOverflow(page);
  });

  test('F4-T1-05: reading page counter increments/decrements with book title and weekly medals strip renders', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const readingCard = await findCardByHeading(main, /reading|book/i);
    await expect(readingCard).toBeVisible();

    const bookTitleInput = readingCard.getByRole('textbox').first();
    if (await bookTitleInput.isVisible().catch(() => false)) {
      expect((await bookTitleInput.inputValue()).trim().length).toBeGreaterThan(0);
    } else {
      const readingText = (await readingCard.innerText()).trim();
      expect(readingText.length).toBeGreaterThan(0);
    }

    const initialPages = await readReadingPages(readingCard);
    const plusBtn = readingCard
      .getByRole('button', { name: /\+|add\s*page|increment/i })
      .first();
    const minusBtn = readingCard
      .getByRole('button', { name: /^(?:−|-|minus|decrement|remove(?:\s*page)?)$/i })
      .first();

    await expect(plusBtn).toBeVisible();
    await expect(minusBtn).toBeVisible();

    await plusBtn.click();
    await expect.poll(() => readReadingPages(readingCard)).toBeGreaterThan(initialPages);
    const afterPlus = await readReadingPages(readingCard);

    await minusBtn.click();
    await expect.poll(() => readReadingPages(readingCard)).toBe(initialPages);

    await plusBtn.click();
    await expect.poll(() => readReadingPages(readingCard)).toBe(afterPlus);

    const medalsCard = await findCardByHeading(main, /medals?|weekly\s*medals?/i);
    await expect(medalsCard).toBeVisible();
    expect((await medalsCard.innerText()).trim().length).toBeGreaterThan(0);

    const reloadedMain = await reloadAndWaitMain(page);
    const reloadedReading = await findCardByHeading(reloadedMain, /reading|book/i);
    await expect.poll(() => readReadingPages(reloadedReading)).toBe(afterPlus);

    await assertNoHorizontalOverflow(page);
  });
});
