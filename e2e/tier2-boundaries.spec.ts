import { Buffer } from 'node:buffer';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  assertFocusVisible,
  assertNoHorizontalOverflow,
  attachConsoleErrorGuard,
  closeActiveDialog,
  expectSeededToday,
  expectTapTargetSize,
  formatDateLabels,
  getActiveDialog,
  getSectionHeading,
  getStatusRegion,
  getStoredState,
  gotoApp,
  MOBILE_MORE_SECTIONS,
  MOBILE_PRIMARY_SECTIONS,
  navigateTo,
  SECTIONS,
  STORAGE_KEY,
  type SectionName,
} from './helpers';

interface StoredTodo {
  id: string;
  title: string;
  done: boolean;
  scheduledHour: number | null;
}

interface StoredDailyLog {
  date: string;
  top3: string[];
  todos: StoredTodo[];
  waterMl: number;
  meals: Array<{ id: string; name: string }>;
  supplementsTakenIds: string[];
  steps: number;
  readingPages: number;
  sleep: { hours: number; quality: string; bedtime: string; wakeTime: string } | null;
  windDownDoneIds: string[];
}

interface StoredSnapshot {
  schemaVersion: number;
  profile: {
    name: string;
    dailyWaterGoalMl: number;
    dailyStepsGoal: number;
    sleepGoalHours: number;
    targetBedtime: string;
    targetWakeTime: string;
  };
  dailyLogs: Record<string, StoredDailyLog>;
  supplements: Array<{ id: string; name: string }>;
  events: Array<{ id: string; title: string; category: string }>;
  habits: Array<{
    id: string;
    title: string;
    targetDaysPerWeek: number;
    completedDates: string[];
  }>;
  studySubjects: Array<{ id: string; name: string; weeklyGoalHours: number }>;
  studySessions: Array<{ id: string; subjectId: string; durationMin: number; mode: string }>;
  goals2027: Array<{
    id: string;
    title: string;
    done: boolean;
    linkedHabitIds: string[];
    isTop10: boolean;
  }>;
  notes: Array<{ id: string; title: string; body: string; tags: string[]; pinned: boolean }>;
}

async function getSnapshot(page: Page): Promise<StoredSnapshot> {
  const state = await getStoredState<StoredSnapshot>(page);
  expect(state, 'Expected non-null persisted Bloom Planner state').not.toBeNull();
  return state as StoredSnapshot;
}

function getTodayLog(snapshot: StoredSnapshot): StoredDailyLog {
  const todayKey = formatDateLabels(new Date()).isoDate;
  const log = snapshot.dailyLogs[todayKey];
  if (log) return log;
  const keys = Object.keys(snapshot.dailyLogs).sort();
  return snapshot.dailyLogs[keys[keys.length - 1]];
}

async function reloadAndEnsureSection(
  page: Page,
  section: SectionName,
  headingPattern?: RegExp
): Promise<Locator> {
  await page.reload({ waitUntil: 'domcontentloaded' });
  const main = page.getByRole('main');
  await expect(main).toBeVisible();
  await expect(page.getByRole('navigation').first()).toBeVisible();

  if (section === 'Today') {
    const todayDateVisible = await main
      .getByText(new RegExp(`\\b${formatDateLabels(new Date()).dayNumber}\\b`))
      .first()
      .isVisible()
      .catch(() => false);
    if (!todayDateVisible) {
      await navigateTo(page, 'Today');
    }
  } else if (headingPattern) {
    const visible = await getSectionHeading(page, headingPattern)
      .isVisible()
      .catch(() => false);
    if (!visible) {
      await navigateTo(page, section);
    }
  }
  return main;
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
    const hasMlText = /(-?\d+)\s*(?:\/\s*\d[\d,]*\s*)?ml\b/i.test(text);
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

async function getFormScope(page: Page): Promise<Locator> {
  const dialog = page.getByRole('dialog').last();
  if (await dialog.isVisible().catch(() => false)) {
    return dialog;
  }
  return page.getByRole('main');
}

async function acceptAnyConfirm(page: Page, trigger: Locator): Promise<void> {
  const onNativeDialog = (d: { accept: () => Promise<void> }): void => {
    void d.accept();
  };
  page.once('dialog', onNativeDialog);
  try {
    await trigger.click();
    const confirmDialog = page
      .getByRole('dialog')
      .or(page.getByRole('alertdialog'))
      .last();
    if (await confirmDialog.isVisible().catch(() => false)) {
      const confirmBtn = confirmDialog
        .getByRole('button', { name: /^(confirm|delete|remove|reset|yes|ok)$/i })
        .first();
      if (await confirmBtn.isVisible().catch(() => false)) {
        await confirmBtn.click();
        await expect(confirmDialog).toBeHidden();
      }
    }
  } finally {
    page.off('dialog', onNativeDialog);
  }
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
    if (m) return Number.parseInt(m[1], 10);
  }

  const labelledPct = main.locator('[aria-label*="%"]').first();
  if ((await labelledPct.count()) > 0) {
    const label = (await labelledPct.getAttribute('aria-label')) ?? '';
    const m = label.match(/(\d{1,3})\s*%/);
    if (m) return Number.parseInt(m[1], 10);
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
    if (text.length > 0) return text;
  }

  const paragraphs = quoteCard.locator('p');
  const pCount = await paragraphs.count();
  for (let i = 0; i < pCount; i += 1) {
    const p = paragraphs.nth(i);
    if (await p.isVisible().catch(() => false)) {
      const text = (await p.innerText()).replace(/\s+/g, ' ').trim();
      if (text.length > 8 && !/^daily\s+(?:quote|inspiration|mantra)$/i.test(text)) {
        return text;
      }
    }
  }
  return (await quoteCard.innerText()).replace(/\s+/g, ' ').trim();
}

async function readWaterMl(waterCard: Locator): Promise<number> {
  const text = (await waterCard.innerText()).replace(/,/g, '');
  const match = text.match(/(-?\d{1,5})\s*(?:\/\s*\d+\s*)?ml\b/i);
  if (match) return Number.parseInt(match[1], 10);

  const ariaLabel = await waterCard
    .locator('[aria-label*="ml" i]')
    .first()
    .getAttribute('aria-label')
    .catch(() => null);
  if (ariaLabel) {
    const labelMatch = ariaLabel.replace(/,/g, '').match(/(-?\d{1,5})\s*ml\b/i);
    if (labelMatch) return Number.parseInt(labelMatch[1], 10);
  }
  throw new Error(`Could not parse water ml from "${text}"`);
}

async function readReadingPages(readingCard: Locator): Promise<number> {
  const spin = readingCard.getByRole('spinbutton').first();
  if (await spin.isVisible().catch(() => false)) {
    const val = (await spin.inputValue()).trim();
    if (/^-?\d+$/.test(val)) return Number.parseInt(val, 10);
  }

  const ariaPages = readingCard.locator('[aria-label*="page" i]').first();
  if ((await ariaPages.count()) > 0) {
    const label = (await ariaPages.getAttribute('aria-label')) ?? '';
    const m = label.match(/(-?\d{1,5})\s*(?:\/\s*\d+\s*)?pages?/i);
    if (m) return Number.parseInt(m[1], 10);
  }

  const text = await readingCard.innerText();
  const match = text.match(/\b(-?\d{1,5})\s*(?:\/\s*\d+\s*)?pages?\b/i);
  if (match) return Number.parseInt(match[1], 10);

  const fallbackDigits = text.match(/\b(-?\d{1,5})\b/);
  if (fallbackDigits) return Number.parseInt(fallbackDigits[1], 10);
  throw new Error(`Could not parse reading pages from "${text}"`);
}

async function readSleepHours(main: Locator): Promise<number> {
  const slider = main.getByRole('slider').first();
  if (await slider.isVisible().catch(() => false)) {
    const valNow = await slider.getAttribute('aria-valuenow');
    if (valNow !== null && /^-?\d+(?:\.\d+)?$/.test(valNow.trim())) {
      return Number.parseFloat(valNow.trim());
    }
    const valText = (await slider.getAttribute('aria-valuetext')) ?? '';
    const vtMatch = valText.match(/(-?\d+(?:\.\d+)?)/);
    if (vtMatch) return Number.parseFloat(vtMatch[1]);
  }

  const ariaHours = main.locator('[aria-label*="hour" i], [aria-label*="sleep" i]').first();
  if ((await ariaHours.count()) > 0) {
    const label = (await ariaHours.getAttribute('aria-label')) ?? '';
    const m = label.match(/(-?\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?/i);
    if (m) return Number.parseFloat(m[1]);
  }

  const text = await main.innerText();
  const match = text.match(/(-?\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?\b/i);
  if (!match) throw new Error(`Could not parse sleep hours from "${text}"`);
  return Number.parseFloat(match[1]);
}

async function readActiveSleepRating(main: Locator): Promise<string> {
  const slider = main.getByRole('slider').first();
  const valText = ((await slider.getAttribute('aria-valuetext').catch(() => '')) ?? '').trim();
  const vtMatch = valText.match(/\b(poor|fair|good|great)\b/i);
  if (vtMatch) return vtMatch[1].toLowerCase();

  const statusRating = main
    .locator('[aria-current="true"], [aria-pressed="true"], [aria-selected="true"]')
    .filter({ hasText: /\b(poor|fair|good|great)\b/i })
    .first();
  if ((await statusRating.count()) > 0) {
    const txt = await statusRating.innerText();
    const m = txt.match(/\b(poor|fair|good|great)\b/i);
    if (m) return m[1].toLowerCase();
  }

  return main.evaluate((root) => {
    const candidates = Array.from(root.querySelectorAll('span, p, div, strong')).filter((el) =>
      /^(poor|fair|good|great)$/i.test((el.textContent ?? '').trim())
    );
    const active = candidates.find((el) => {
      const aria =
        el.getAttribute('aria-current') === 'true' ||
        el.getAttribute('aria-pressed') === 'true' ||
        el.getAttribute('data-active') === 'true';
      const cs = window.getComputedStyle(el);
      return aria || (Number.parseFloat(cs.opacity || '1') >= 0.9 && Number.parseInt(cs.fontWeight || '400', 10) >= 600);
    });
    return active ? (active.textContent ?? '').trim().toLowerCase() : '';
  });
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
    if (tag === 'main' || tag === 'body' || tag === 'html') break;
    const text = await candidate.innerText().catch(() => '');
    if (otherLabels.some((pattern) => pattern.test(text))) break;
    chosen = candidate;
  }
  return chosen;
}

function getMobileMoreButton(nav: Locator): Locator {
  return nav
    .getByRole('button', { name: /^more(?:\s+sections)?$/i })
    .first();
}

/* ============================================================================
 * F1: Visual Theme & Navigation Shell (F1-T2-01 .. F1-T2-05)
 * ========================================================================== */
test.describe('F1: Visual Theme & Navigation Shell (Tier 2)', () => {
  test('F1-T2-01: Zero horizontal overflow across all 9 sections at 1440x900 and 390x844', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);

    for (const vp of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      await gotoApp(page, { clearStorage: true });

      for (const section of SECTIONS) {
        await navigateTo(page, section);
        const main = page.getByRole('main');
        await expect(main).toBeVisible();
        expect((await main.innerText()).trim().length).toBeGreaterThan(0);
        await assertNoHorizontalOverflow(page);
      }
    }

    assertNoErrors();
  });

  test('F1-T2-02: Mobile bottom bar and More drawer items satisfy >=44px tap targets', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoApp(page, { clearStorage: true });

    const nav = page.getByRole('navigation').first();
    await expect(nav).toBeVisible();

    for (const section of MOBILE_PRIMARY_SECTIONS) {
      const pattern = new RegExp(`^${section}$`, 'i');
      const item = nav
        .getByRole('button', { name: pattern })
        .or(nav.getByRole('link', { name: pattern }))
        .first();
      await expectTapTargetSize(item, 44);
    }

    const moreBtn = getMobileMoreButton(nav);
    await expectTapTargetSize(moreBtn, 44);
    await moreBtn.click();

    const dialog = getActiveDialog(page);
    await expect(dialog).toBeVisible();

    for (const moreSection of MOBILE_MORE_SECTIONS) {
      const pattern = new RegExp(`^${moreSection}$`, 'i');
      const item = dialog
        .getByRole('button', { name: pattern })
        .or(dialog.getByRole('link', { name: pattern }))
        .first();
      await expectTapTargetSize(item, 44);
    }

    await closeActiveDialog(page);
    assertNoErrors();
  });

  test('F1-T2-03: Keyboard Tab navigation reaches primary nav items with visible focus rings', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const nav = page.getByRole('navigation').first();
    await expect(nav).toBeVisible();

    const maxTabs = await page.evaluate(() => {
      const count = document.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [role="button"], [role="slider"]'
      ).length;
      return Math.max(120, count + 25);
    });
    let reachedNav = false;
    for (let i = 0; i < maxTabs; i += 1) {
      await page.keyboard.press('Tab');
      const inNav = await nav.evaluate((el) => el.contains(document.activeElement));
      if (inNav) {
        reachedNav = true;
        break;
      }
    }
    expect(reachedNav, 'Expected keyboard Tab navigation to reach <nav>').toBe(true);

    for (const section of MOBILE_PRIMARY_SECTIONS) {
      const pattern = new RegExp(`^${section}$`, 'i');
      const item = nav
        .getByRole('button', { name: pattern })
        .or(nav.getByRole('link', { name: pattern }))
        .first();
      await assertFocusVisible(item);
    }

    assertNoErrors();
  });

  test('F1-T2-04: Mobile More drawer closes cleanly via Escape and close button without focus trap', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoApp(page, { clearStorage: true });

    const nav = page.getByRole('navigation').first();
    const moreBtn = getMobileMoreButton(nav);
    await expect(moreBtn).toBeVisible();
    await moreBtn.click();

    const dialog = getActiveDialog(page);
    await expect(dialog).toBeVisible();
    for (const item of MOBILE_MORE_SECTIONS) {
      await expect(
        dialog
          .getByRole('button', { name: new RegExp(`^${item}$`, 'i') })
          .or(dialog.getByRole('link', { name: new RegExp(`^${item}$`, 'i') }))
          .first()
      ).toBeVisible();
    }

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    await page.keyboard.press('Tab');
    const trappedInHiddenDialog = await page.evaluate(() => {
      const active = document.activeElement;
      return active !== null && active.closest('[role="dialog"]') !== null;
    });
    expect(trappedInHiddenDialog).toBe(false);

    await moreBtn.click();
    await expect(getActiveDialog(page)).toBeVisible();

    const closeBtn = getActiveDialog(page)
      .getByRole('button', { name: /close/i })
      .first();
    await expect(closeBtn).toBeVisible();
    await closeBtn.click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    assertNoErrors();
  });

  test('F1-T2-05: prefers-reduced-motion reduce keeps all 9 sections interactive without errors', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true, reducedMotion: true });

    const reducedMatches = await page.evaluate(
      () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
    expect(reducedMatches).toBe(true);

    for (const section of SECTIONS) {
      await navigateTo(page, section);
      const main = page.getByRole('main');
      await expect(main).toBeVisible();
      expect((await main.innerText()).trim().length).toBeGreaterThan(0);

      const interactive = main
        .getByRole('button')
        .or(main.getByRole('textbox'))
        .or(main.getByRole('checkbox'))
        .or(main.getByRole('slider'));
      const count = await interactive.count();
      expect(count).toBeGreaterThanOrEqual(1);

      let hasEnabledVisible = false;
      for (let i = 0; i < Math.min(count, 10); i += 1) {
        const ctrl = interactive.nth(i);
        if ((await ctrl.isVisible().catch(() => false)) && (await ctrl.isEnabled().catch(() => false))) {
          hasEnabledVisible = true;
          break;
        }
      }
      expect(hasEnabledVisible, `Expected interactive control in ${section}`).toBe(true);
    }

    assertNoErrors();
  });
});

/* ============================================================================
 * F2: Today Bento-Grid Dashboard (F2-T2-01 .. F2-T2-05)
 * ========================================================================== */
test.describe('F2: Today Bento-Grid Dashboard (Tier 2)', () => {
  test('F2-T2-01: Date strip supports keyboard navigation and arrow buttons without viewport overflow', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const todayLabels = formatDateLabels(new Date());
    const todayBtn = main
      .locator(
        'button[aria-current="date"], button[aria-pressed="true"], button[aria-selected="true"]'
      )
      .filter({ hasText: new RegExp(`\\b${todayLabels.dayNumber}\\b`) })
      .first();
    await expect(todayBtn).toBeVisible();

    const strip = todayBtn.locator('xpath=ancestor::*[count(.//button)>=7][1]');
    const beforeSelected = (await todayBtn.innerText()).trim();

    await todayBtn.focus();
    await page.keyboard.press('ArrowRight');

    const activeChangedViaArrow = await strip.evaluate((el, prevText) => {
      const active = el.querySelector(
        '[aria-current="date"], [aria-pressed="true"], [aria-selected="true"]'
      );
      return active !== null && (active.textContent ?? '').trim() !== prevText;
    }, beforeSelected);

    if (!activeChangedViaArrow) {
      await page.keyboard.press('Enter');
      const changedAfterEnter = await strip.evaluate((el, prevText) => {
        const active = el.querySelector(
          '[aria-current="date"], [aria-pressed="true"], [aria-selected="true"]'
        );
        return active !== null && (active.textContent ?? '').trim() !== prevText;
      }, beforeSelected);

      if (!changedAfterEnter) {
        await todayBtn.focus();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Enter');

        const changedAfterTab = await strip.evaluate((el, prevText) => {
          const active = el.querySelector(
            '[aria-current="date"], [aria-pressed="true"], [aria-selected="true"]'
          );
          return active !== null && (active.textContent ?? '').trim() !== prevText;
        }, beforeSelected);

        if (!changedAfterTab) {
          const nextBtn = strip
            .getByRole('button', { name: /next|forward|›|>/i })
            .first();
          if (await nextBtn.isVisible().catch(() => false)) {
            await nextBtn.focus();
            await page.keyboard.press('Enter');
          }
        }
      }
    }

    await expect
      .poll(async () => {
        const current = strip
          .locator(
            'button[aria-current="date"], button[aria-pressed="true"], button[aria-selected="true"]'
          )
          .first();
        return (await current.innerText().catch(() => '')).trim();
      })
      .not.toBe(beforeSelected);

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('F2-T2-02: Coverflow carousel supports keyboard activation and arrow navigation under reducedMotion', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true, reducedMotion: true });

    const main = page.getByRole('main');
    const coverflowRegion = main
      .getByRole('region', { name: /coverflow|jump|tracker|quick\s*jump/i })
      .first();
    const coverflowHeading = await findCardByHeading(
      main,
      /coverflow|jump|tracker|quick\s*jump/i
    ).catch(() => main);
    const coverflowSection = (await coverflowRegion.isVisible().catch(() => false))
      ? coverflowRegion
      : coverflowHeading;
    await expect(coverflowSection).toBeVisible();
    await coverflowSection.scrollIntoViewIfNeeded();

    const nextArrow = coverflowSection
      .getByRole('button', { name: /next\s*(?:slide|tracker|card)?|›|>/i })
      .first();
    if (await nextArrow.isVisible().catch(() => false)) {
      await nextArrow.focus();
      await page.keyboard.press('Enter');
    } else {
      await coverflowSection.getByRole('button').first().focus();
      await page.keyboard.press('ArrowRight');
    }

    const jumpBtn = coverflowSection
      .getByRole('button', { name: /study|sleep|goals|habits/i })
      .or(coverflowSection.getByRole('link', { name: /study|sleep|goals|habits/i }))
      .first();
    await expect(jumpBtn).toBeVisible();
    const labelText =
      (await jumpBtn.innerText().catch(() => '')).trim() ||
      ((await jumpBtn.getAttribute('aria-label')) ?? '');

    await jumpBtn.focus();
    await page.keyboard.press('Enter');

    const expectedSection = /study/i.test(labelText)
      ? /study/i
      : /sleep/i.test(labelText)
        ? /sleep/i
        : /goals/i.test(labelText)
          ? /goals/i
          : /habits/i;

    await expect(
      getSectionHeading(page, expectedSection)
        .or(page.getByRole('main').getByText(expectedSection).first())
        .first()
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('F2-T2-03: Saving multiple or cycled quotes to Notes persists across page reload without crash', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const saveBtn = main.getByRole('button', { name: /save\s*to\s*notes/i }).first();
    await expect(saveBtn).toBeVisible();

    const quoteCard = await findQuoteCard(main, saveBtn);
    const nextBtn = quoteCard.getByRole('button', { name: /next/i }).first();
    await expect(nextBtn).toBeVisible();

    const firstQuote = await readQuoteText(quoteCard);
    const beforeNotesCount = (await getSnapshot(page)).notes.length;

    await saveBtn.click();
    await nextBtn.click();
    await expect.poll(() => readQuoteText(quoteCard)).not.toBe(firstQuote);
    const secondQuote = await readQuoteText(quoteCard);
    await saveBtn.click();

    await expect
      .poll(async () => (await getSnapshot(page)).notes.length)
      .toBeGreaterThanOrEqual(beforeNotesCount + 2);

    await reloadAndEnsureSection(page, 'Today');
    await navigateTo(page, 'Notes');

    const notesMain = page.getByRole('main');
    const cleanSnippet = (q: string): string =>
      q
        .replace(/^["'\u201c\u2018]+|["'\u201d\u2019]+$/g, '')
        .trim()
        .slice(0, 20)
        .trim();

    await expect(notesMain.getByText(cleanSnippet(firstQuote)).first()).toBeVisible();
    await expect(notesMain.getByText(cleanSnippet(secondQuote)).first()).toBeVisible();

    assertNoErrors();
  });

  test('F2-T2-04: Switching dates on date strip and returning to today restores today active highlight', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const today = new Date();
    const todayLabels = formatDateLabels(today);

    const todayBtn = main
      .locator(
        'button[aria-current="date"], button[aria-pressed="true"], button[aria-selected="true"]'
      )
      .filter({ hasText: new RegExp(`\\b${todayLabels.dayNumber}\\b`) })
      .first();
    await expect(todayBtn).toBeVisible();

    const strip = todayBtn.locator('xpath=ancestor::*[count(.//button)>=7][1]');
    const otherBtn = strip
      .locator('button:not([aria-current="date"]):not([aria-pressed="true"]):not([aria-selected="true"])')
      .filter({ hasText: /\b\d{1,2}\b/ })
      .first();
    await expect(otherBtn).toBeVisible();
    await otherBtn.scrollIntoViewIfNeeded();
    await otherBtn.click();

    await expect
      .poll(async () => {
        const pressed = await otherBtn.getAttribute('aria-pressed');
        const selected = await otherBtn.getAttribute('aria-selected');
        const current = await otherBtn.getAttribute('aria-current');
        return pressed === 'true' || selected === 'true' || current === 'date' || current === 'true';
      })
      .toBe(true);

    await todayBtn.scrollIntoViewIfNeeded();
    await todayBtn.click();

    await expect
      .poll(async () => {
        const pressed = await todayBtn.getAttribute('aria-pressed');
        const selected = await todayBtn.getAttribute('aria-selected');
        const current = await todayBtn.getAttribute('aria-current');
        return pressed === 'true' || selected === 'true' || current === 'date' || current === 'true';
      })
      .toBe(true);

    await expectSeededToday(page);
    assertNoErrors();
  });

  test('F2-T2-05: Today bento grid maintains single-column layout without horizontal overflow on 390x844', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoApp(page, { clearStorage: true });

    await expectSeededToday(page);
    await assertNoHorizontalOverflow(page);

    const main = page.getByRole('main');
    const layoutMetrics = await main.evaluate((root) => {
      const semanticCards = Array.from(
        root.querySelectorAll('section, article, [role="region"]')
      );
      const headingContainers = Array.from(root.querySelectorAll('h1, h2, h3'))
        .map((h) => h.parentElement)
        .filter((el): el is HTMLElement => el !== null);
      const cards = semanticCards.length > 0 ? semanticCards : headingContainers;
      const clipped = cards
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.x, right: r.x + r.width, width: r.width };
        })
        .filter((b) => b.width > 0 && (b.x < -1 || b.right > 391));

      const headings = Array.from(root.querySelectorAll('h1, h2, h3, p'));
      const unreadable = headings.filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return false;
        const cs = window.getComputedStyle(el);
        const fontSize = Number.parseFloat(cs.fontSize || '16');
        const match = cs.color.match(/rgba?\([^)]+,\s*([\d.]+)\)/);
        const alpha = match ? Number.parseFloat(match[1]) : 1;
        return fontSize < 11 || alpha < 0.65;
      });
      return {
        cardCount: cards.length,
        clippedCount: clipped.length,
        unreadableCount: unreadable.length,
      };
    });

    expect(layoutMetrics.cardCount).toBeGreaterThan(0);
    expect(layoutMetrics.clippedCount).toBe(0);
    expect(layoutMetrics.unreadableCount).toBe(0);

    assertNoErrors();
  });
});

/* ============================================================================
 * F3: Today Daily Planner (F3-T2-01 .. F3-T2-05)
 * ========================================================================== */
test.describe('F3: Today Daily Planner (Tier 2)', () => {
  test('F3-T2-01: Submitting empty or whitespace-only to-do does not add a blank item', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const todoInput = main
      .getByPlaceholder(/add\s*(?:a\s*)?(?:to-?do|task)/i)
      .or(main.getByLabel(/add\s*(?:a\s*)?(?:to-?do|task)|new\s*(?:to-?do|task)/i))
      .first();
    await expect(todoInput).toBeVisible();

    const beforeCheckboxes = await main.getByRole('checkbox').count();
    const beforeStoredCount = getTodayLog(await getSnapshot(page)).todos.length;

    await todoInput.fill('   ');
    await todoInput.press('Enter');

    const addBtn = todoInput
      .locator('xpath=ancestor::*[self::form or .//button][1]')
      .getByRole('button', { name: /add|create|\+/i })
      .first();
    if (
      (await addBtn.isVisible().catch(() => false)) &&
      (await addBtn.isEnabled().catch(() => false))
    ) {
      await addBtn.click();
    }

    expect(await main.getByRole('checkbox').count()).toBe(beforeCheckboxes);
    expect(getTodayLog(await getSnapshot(page)).todos.length).toBe(beforeStoredCount);

    assertNoErrors();
  });

  test('F3-T2-02: Long to-do title >=120 chars wraps or truncates without horizontal overflow on 390x844', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const longTitle = 'Plan 2027 milestone review '.repeat(5).trim();
    expect(longTitle.length).toBeGreaterThanOrEqual(120);

    const todoInput = main
      .getByPlaceholder(/add\s*(?:a\s*)?(?:to-?do|task)/i)
      .or(main.getByLabel(/add\s*(?:a\s*)?(?:to-?do|task)|new\s*(?:to-?do|task)/i))
      .first();
    await todoInput.fill(longTitle);
    await todoInput.press('Enter');

    const rendered = main.getByText(longTitle.slice(0, 40)).first();
    await expect(rendered).toBeVisible();
    const box = await rendered.boundingBox();
    expect(box).not.toBeNull();
    if (box !== null) {
      expect(box.width).toBeLessThanOrEqual(390);
    }

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('F3-T2-03: Mobile and keyboard reschedule fallback moves to-do between time blocks at 390x844', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const todoInput = main
      .getByPlaceholder(/add\s*(?:a\s*)?(?:to-?do|task)/i)
      .or(main.getByLabel(/add\s*(?:a\s*)?(?:to-?do|task)|new\s*(?:to-?do|task)/i))
      .first();
    await todoInput.fill('Mobile Keyboard Reschedule Task');
    await todoInput.press('Enter');

    const todoRow = main
      .locator('li, [role="listitem"], article, div')
      .filter({ hasText: 'Mobile Keyboard Reschedule Task' })
      .filter({ has: main.getByRole('checkbox') })
      .filter({
        has: main
          .getByRole('combobox')
          .or(main.getByRole('button', { name: /reschedule|move|afternoon|slot|time/i })),
      })
      .last();
    await expect(todoRow).toBeVisible();

    const slotSelect = todoRow.getByRole('combobox').first();
    if (await slotSelect.isVisible().catch(() => false)) {
      await slotSelect.focus();
      const options = await slotSelect.locator('option').allInnerTexts();
      const afternoonOpt = options.find((opt) => /afternoon|1[2-6]:00/i.test(opt));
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
      await moveBtn.focus();
      await page.keyboard.press('Enter');

      const afternoonChoice = page
        .getByRole('button', { name: /afternoon/i })
        .or(page.getByRole('menuitem', { name: /afternoon/i }))
        .or(page.getByRole('option', { name: /afternoon/i }))
        .first();
      if (await afternoonChoice.isVisible().catch(() => false)) {
        await afternoonChoice.focus();
        await page.keyboard.press('Enter');
      }
    }

    const afternoonBlock = await findTimeBlockContainer(main, /\bafternoon\b/i, [
      /\bmorning\b/i,
      /\bevening\b/i,
    ]);
    await expect(
      afternoonBlock.getByText('Mobile Keyboard Reschedule Task').first()
    ).toBeVisible();

    const reloadedMain = await reloadAndEnsureSection(page, 'Today');
    const reloadedAfternoon = await findTimeBlockContainer(reloadedMain, /\bafternoon\b/i, [
      /\bmorning\b/i,
      /\bevening\b/i,
    ]);
    await expect(
      reloadedAfternoon.getByText('Mobile Keyboard Reschedule Task').first()
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('F3-T2-04: Toggling a to-do complete then uncomplete restores original progress percentage idempotently', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const initialPct = await readDailyProgressPct(main);

    const resolveCheckbox = async (idx: number): Promise<Locator> => {
      const target = main.getByRole('checkbox', { checked: false }).nth(idx);
      await expect(target).toBeVisible();
      const aria = ((await target.getAttribute('aria-label')) ?? '').trim();
      if (aria.length > 0) {
        return main.getByRole('checkbox', { name: aria }).first();
      }
      const rowText = (
        await target
          .locator(
            'xpath=ancestor::*[self::li or @role="listitem" or self::label or (self::div and string-length(normalize-space(.)) > 0)][1]'
          )
          .innerText()
          .catch(() => '')
      )
        .replace(/\s+/g, ' ')
        .trim();
      if (rowText.length > 0) {
        return main
          .locator('li, [role="listitem"], label, div')
          .filter({ hasText: rowText })
          .filter({ has: main.getByRole('checkbox') })
          .last()
          .getByRole('checkbox')
          .first();
      }
      return target;
    };

    const firstTarget = await resolveCheckbox(0);
    await expect(firstTarget).not.toBeChecked();
    await firstTarget.click();
    await expect(firstTarget).toBeChecked();

    let secondTarget: Locator | null = null;
    if ((await readDailyProgressPct(main)) === initialPct) {
      const nextUnchecked = main.getByRole('checkbox', { checked: false }).first();
      if (await nextUnchecked.isVisible().catch(() => false)) {
        secondTarget = await resolveCheckbox(0);
        await secondTarget.click();
        await expect(secondTarget).toBeChecked();
      }
    }

    await expect.poll(() => readDailyProgressPct(main)).toBeGreaterThan(initialPct);

    if (secondTarget !== null) {
      await secondTarget.click();
      await expect(secondTarget).not.toBeChecked();
    }
    await firstTarget.click();
    await expect(firstTarget).not.toBeChecked();

    await expect.poll(() => readDailyProgressPct(main)).toBe(initialPct);
    assertNoErrors();
  });

  test('F3-T2-05: Special characters and emojis in priority and to-do render as plain text across reload', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const xssTodo = '<img src=x onerror=alert(1)> 🌸 & "2027"';
    const xssPriority = 'Focus 🎯 <script> & "Bloom"';

    const todoInput = main
      .getByPlaceholder(/add\s*(?:a\s*)?(?:to-?do|task)/i)
      .or(main.getByLabel(/add\s*(?:a\s*)?(?:to-?do|task)|new\s*(?:to-?do|task)/i))
      .first();
    await todoInput.fill(xssTodo);
    await todoInput.press('Enter');
    await expect(main.getByText(xssTodo).first()).toBeVisible();

    const prioritiesCard = await findCardByHeading(main, /top\s*3|priorit/i);
    const editBtn = prioritiesCard.getByRole('button', { name: /edit/i }).first();
    if (await editBtn.isVisible().catch(() => false)) {
      await editBtn.click();
    }
    const priorityInput = prioritiesCard.getByRole('textbox').first();
    await expect(priorityInput).toBeVisible();
    await priorityInput.fill(xssPriority);
    const saveBtn = prioritiesCard
      .getByRole('button', { name: /^save$|^done$|^update$/i })
      .first();
    if (await saveBtn.isVisible().catch(() => false)) {
      await saveBtn.click();
    } else {
      await priorityInput.press('Enter');
    }

    await expect(prioritiesCard.getByText(xssPriority).first()).toBeVisible();
    await expect(page.locator('img[onerror]')).toHaveCount(0);
    await expect(main.locator('script')).toHaveCount(0);

    const reloadedMain = await reloadAndEnsureSection(page, 'Today');
    await expect(reloadedMain.getByText(xssTodo).first()).toBeVisible();
    await expect(reloadedMain.getByText(xssPriority).first()).toBeVisible();
    await expect(page.locator('img[onerror]')).toHaveCount(0);

    assertNoErrors();
  });
});

/* ============================================================================
 * F4: Today Food, Water, Supplements, Steps, Reading & Medals (F4-T2-01 .. F4-T2-05)
 * ========================================================================== */
test.describe('F4: Today Food, Water, Supplements, Steps, Reading & Medals (Tier 2)', () => {
  test('F4-T2-01: Water Undo button at 0ml stays at 0ml and never goes negative', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const waterCard = await findWaterCard(main);
    const undoBtn = waterCard.getByRole('button', { name: /^undo$/i }).first();
    await expect(undoBtn).toBeVisible();

    for (let i = 0; i < 12; i += 1) {
      const ml = await readWaterMl(waterCard);
      if (ml === 0) break;
      if (!(await undoBtn.isEnabled().catch(() => false))) break;
      await undoBtn.click();
    }

    expect(await readWaterMl(waterCard)).toBe(0);

    for (let i = 0; i < 2; i += 1) {
      if (await undoBtn.isEnabled().catch(() => false)) {
        await undoBtn.click();
      }
    }

    expect(await readWaterMl(waterCard)).toBe(0);
    expect(getTodayLog(await getSnapshot(page)).waterMl).toBeGreaterThanOrEqual(0);
    assertNoErrors();
  });

  test('F4-T2-02: Exceeding 100% water goal via multiple + bottle clicks shows accurate ml without overflow', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const waterCard = await findWaterCard(main);
    const bottleBtn = waterCard.getByRole('button', { name: /\+?\s*bottle/i }).first();

    const initialMl = await readWaterMl(waterCard);
    for (let i = 0; i < 6; i += 1) {
      await bottleBtn.click();
    }

    await expect.poll(() => readWaterMl(waterCard)).toBe(initialMl + 3000);
    const cardText = await waterCard.innerText();
    expect(cardText).not.toMatch(/\b(NaN|undefined)\b/);

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('F4-T2-03: Reading page counter decrement button at 0 pages stays >= 0', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const readingCard = await findCardByHeading(main, /reading|book/i);
    await expect(readingCard).toBeVisible();

    const minusBtn = readingCard
      .getByRole('button', { name: /[-\u2212]|minus|decrease|decrement|remove/i })
      .first();
    await expect(minusBtn).toBeVisible();

    for (let i = 0; i < 25; i += 1) {
      if ((await readReadingPages(readingCard)) === 0) break;
      if (!(await minusBtn.isEnabled().catch(() => false))) break;
      await minusBtn.click();
    }

    expect(await readReadingPages(readingCard)).toBe(0);

    for (let i = 0; i < 2; i += 1) {
      if (await minusBtn.isEnabled().catch(() => false)) {
        await minusBtn.click();
      }
    }

    expect(await readReadingPages(readingCard)).toBe(0);
    expect(getTodayLog(await getSnapshot(page)).readingPages).toBeGreaterThanOrEqual(0);
    assertNoErrors();
  });

  test('F4-T2-04: Supplement carousel navigates via arrows or keyboard and keeps controls reachable at 390x844', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const suppCard = await findCardByHeading(main, /supplements?|vitamins?/i);
    await expect(suppCard).toBeVisible();
    await suppCard.scrollIntoViewIfNeeded();

    const nextBtn = suppCard
      .getByRole('button', { name: /next|forward|›|>/i })
      .first();
    if (await nextBtn.isVisible().catch(() => false)) {
      await nextBtn.focus();
      await page.keyboard.press('Enter');
    } else {
      await suppCard.getByRole('button').first().focus();
      await page.keyboard.press('ArrowRight');
    }

    const takenToggle = suppCard
      .getByRole('button', { name: /taken|mark\s*taken/i })
      .or(suppCard.getByRole('checkbox', { name: /taken/i }))
      .first();
    await expect(takenToggle).toBeVisible();
    await expect(takenToggle).toBeEnabled();
    const beforeTaken = getTodayLog(await getSnapshot(page)).supplementsTakenIds;
    await takenToggle.click();
    await expect
      .poll(async () => getTodayLog(await getSnapshot(page)).supplementsTakenIds)
      .not.toEqual(beforeTaken);

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('F4-T2-05: Empty meal name or blank supplement submission is blocked gracefully', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const main = page.getByRole('main');
    const beforeSnapshot = await getSnapshot(page);
    const beforeMeals = getTodayLog(beforeSnapshot).meals.length;
    const beforeSupplements = beforeSnapshot.supplements.length;

    const foodCard = await findCardByHeading(main, /food|meals?|nutrition/i);
    const mealInput = foodCard
      .getByPlaceholder(/meal|food|eat|breakfast|lunch|dinner|snack/i)
      .or(foodCard.getByRole('textbox'))
      .first();
    await expect(mealInput).toBeVisible();
    await mealInput.fill('   ');
    await mealInput.press('Enter');

    const mealAddBtn = foodCard.getByRole('button', { name: /add|log|save|\+/i }).first();
    if (
      (await mealAddBtn.isVisible().catch(() => false)) &&
      (await mealAddBtn.isEnabled().catch(() => false))
    ) {
      await mealAddBtn.click();
    }
    expect(getTodayLog(await getSnapshot(page)).meals.length).toBe(beforeMeals);

    const suppCard = await findCardByHeading(main, /supplements?|vitamins?/i);
    const addSuppBtn = suppCard.getByRole('button', { name: /add/i }).first();
    await expect(addSuppBtn).toBeVisible();
    await addSuppBtn.click();

    const dialog = page.getByRole('dialog').last();
    const formScope: Locator = (await dialog.isVisible().catch(() => false))
      ? dialog
      : suppCard;
    const suppNameInput = formScope
      .getByLabel(/name|supplement/i)
      .or(formScope.getByPlaceholder(/name|supplement|vitamin/i))
      .or(formScope.getByRole('textbox'))
      .first();
    await expect(suppNameInput).toBeVisible();
    await suppNameInput.fill('   ');

    const submitSupp = formScope
      .getByRole('button', { name: /^(save|add|create|done)$/i })
      .first();
    if (
      (await submitSupp.isVisible().catch(() => false)) &&
      (await submitSupp.isEnabled().catch(() => false))
    ) {
      await submitSupp.click();
    }

    expect((await getSnapshot(page)).supplements.length).toBe(beforeSupplements);
    await closeActiveDialog(page);
    assertNoErrors();
  });
});

/* ============================================================================
 * F5: Sleep Schedule (F5-T2-01 .. F5-T2-05)
 * ========================================================================== */
test.describe('F5: Sleep Schedule (Tier 2)', () => {
  test('F5-T2-01: Bedtime and wake-time crossing midnight calculates positive 8.0h duration', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Sleep');

    const main = page.getByRole('main');
    const exactTimesBtn = main
      .getByRole('button', { name: /exact\s*times/i })
      .or(main.getByRole('tab', { name: /exact\s*times/i }))
      .first();
    if (await exactTimesBtn.isVisible().catch(() => false)) {
      const pressed = await exactTimesBtn.getAttribute('aria-pressed');
      const selected = await exactTimesBtn.getAttribute('aria-selected');
      if (pressed !== 'true' && selected !== 'true') {
        await exactTimesBtn.click();
      }
    }

    const bedtimeInput = main
      .getByLabel(/bed\s*time/i)
      .or(main.locator('input[type="time"]').first())
      .first();
    const waketimeInput = main
      .getByLabel(/wake\s*(?:up\s*)?time/i)
      .or(main.locator('input[type="time"]').nth(1))
      .first();

    await expect(bedtimeInput).toBeVisible();
    await expect(waketimeInput).toBeVisible();
    await bedtimeInput.fill('23:30');
    await waketimeInput.fill('07:30');

    await expect.poll(() => readSleepHours(main)).toBe(8);
    expect(await main.innerText()).not.toMatch(/-\d+(?:\.\d+)?\s*h|\bNaN\b/i);

    const logBtn = main
      .getByRole('button', { name: /log\s*sleep|save\s*(?:sleep|entry|tonight)/i })
      .first();
    if (await logBtn.isVisible().catch(() => false)) {
      await logBtn.click();
      await expect
        .poll(async () => getTodayLog(await getSnapshot(page)).sleep?.hours)
        .toBe(8);
    }

    assertNoErrors();
  });

  test('F5-T2-02: Sleep semicircle dial clamps cleanly at min Poor and max Great bounds via keyboard', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Sleep');

    const main = page.getByRole('main');
    const slider = main.getByRole('slider').first();
    await expect(slider).toBeVisible();
    await slider.scrollIntoViewIfNeeded();
    await slider.focus();

    await slider.press('Home');
    for (let i = 0; i < 8; i += 1) {
      await slider.press('ArrowLeft');
    }
    const minAttr = await slider.getAttribute('aria-valuemin');
    const valAtMin = await slider.getAttribute('aria-valuenow');
    const hoursAtMin = await readSleepHours(main);
    expect(hoursAtMin).toBeGreaterThanOrEqual(0);
    if (minAttr !== null && valAtMin !== null) {
      expect(Number.parseFloat(valAtMin)).toBe(Number.parseFloat(minAttr));
    }
    const ratingAtMin = await readActiveSleepRating(main);
    if (ratingAtMin) {
      expect(ratingAtMin).toBe('poor');
    }

    await slider.press('End');
    for (let i = 0; i < 8; i += 1) {
      await slider.press('ArrowRight');
    }
    const maxAttr = await slider.getAttribute('aria-valuemax');
    const valAtMax = await slider.getAttribute('aria-valuenow');
    const hoursAtMax = await readSleepHours(main);
    expect(hoursAtMax).toBeGreaterThan(hoursAtMin);
    if (maxAttr !== null && valAtMax !== null) {
      expect(Number.parseFloat(valAtMax)).toBe(Number.parseFloat(maxAttr));
    }
    const ratingAtMax = await readActiveSleepRating(main);
    if (ratingAtMax) {
      expect(ratingAtMax).toBe('great');
    }

    assertNoErrors();
  });

  test('F5-T2-03: Sleep goal boundary stays restricted to 7-9h range', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Sleep');

    const main = page.getByRole('main');
    const goalSection = await findCardByHeading(main, /goal|sleep\s*target/i);

    const goalSpin = goalSection
      .getByRole('spinbutton', { name: /goal/i })
      .or(main.getByRole('spinbutton', { name: /goal/i }))
      .first();
    const goalSlider = main.getByRole('slider', { name: /goal/i }).first();

    if (await goalSpin.isVisible().catch(() => false)) {
      await goalSpin.fill('3');
      await goalSpin.blur();
      expect((await getSnapshot(page)).profile.sleepGoalHours).toBeGreaterThanOrEqual(7);

      await goalSpin.fill('14');
      await goalSpin.blur();
      expect((await getSnapshot(page)).profile.sleepGoalHours).toBeLessThanOrEqual(9);
    } else if (await goalSlider.isVisible().catch(() => false)) {
      await goalSlider.focus();
      await goalSlider.press('Home');
      await goalSlider.press('ArrowLeft');
      expect((await getSnapshot(page)).profile.sleepGoalHours).toBeGreaterThanOrEqual(7);

      await goalSlider.press('End');
      await goalSlider.press('ArrowRight');
      expect((await getSnapshot(page)).profile.sleepGoalHours).toBeLessThanOrEqual(9);
    } else {
      const sevenBtn = main.getByRole('button', { name: /^7(?:\.0)?\s*h$/i }).first();
      const nineBtn = main.getByRole('button', { name: /^9(?:\.0)?\s*h$/i }).first();
      await expect(sevenBtn.or(nineBtn).first()).toBeVisible();
      if (await sevenBtn.isVisible().catch(() => false)) {
        await sevenBtn.click();
        expect((await getSnapshot(page)).profile.sleepGoalHours).toBe(7);
      }
      if (await nineBtn.isVisible().catch(() => false)) {
        await nineBtn.click();
        expect((await getSnapshot(page)).profile.sleepGoalHours).toBe(9);
      }
      const invalidGoalBtns = main.getByRole('button', { name: /^(?:[0-6]|1\d)\s*h$/i });
      await expect(invalidGoalBtns).toHaveCount(0);
    }

    const finalGoal = (await getSnapshot(page)).profile.sleepGoalHours;
    expect(finalGoal).toBeGreaterThanOrEqual(7);
    expect(finalGoal).toBeLessThanOrEqual(9);
    assertNoErrors();
  });

  test('F5-T2-04: Checking off all wind-down items moves all to Done cleanly without crash', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Sleep');

    const main = page.getByRole('main');
    const windDownCard = await findCardByHeading(main, /wind[\s-]*down/i);
    await expect(windDownCard).toBeVisible();

    for (let i = 0; i < 12; i += 1) {
      const unchecked = windDownCard.getByRole('checkbox', { checked: false }).first();
      if (!(await unchecked.isVisible().catch(() => false))) break;
      await unchecked.click();
    }

    await expect(windDownCard.getByRole('checkbox', { checked: false })).toHaveCount(0);

    const doneToggle = windDownCard
      .getByRole('button', { name: /\bdone\b|\bcompleted\b/i })
      .first();
    await expect(doneToggle).toBeVisible();
    await doneToggle.click();
    await doneToggle.click();

    expect((await windDownCard.innerText()).trim().length).toBeGreaterThan(0);
    assertNoErrors();
  });

  test('F5-T2-05: Sleep dial and weekly chart fit 390x844 with zero overflow and visible slider focus', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Sleep');

    const main = page.getByRole('main');
    const slider = main.getByRole('slider').first();
    await assertFocusVisible(slider);

    const chartSection = await findCardByHeading(main, /weekly|sleep\s*chart|trend|history/i);
    const chartVisual = chartSection
      .locator('svg, [role="img"], [aria-label*="chart" i]')
      .or(main.locator('svg[role="img"], [aria-label*="chart" i]'))
      .first();
    await expect(chartVisual).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });
});

/* ============================================================================
 * F6: My Week & Quick-Add NLP (F6-T2-01 .. F6-T2-05)
 * ========================================================================== */
test.describe('F6: My Week & Quick-Add NLP (Tier 2)', () => {
  test('F6-T2-01: Submitting empty or whitespace quick-add input creates zero events', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'My Week');

    const main = page.getByRole('main');
    const quickInput = main
      .getByPlaceholder(/quick\s*add|dentist|pilates|add\s*event/i)
      .or(main.getByLabel(/quick\s*add|add\s*event/i))
      .first();
    await expect(quickInput).toBeVisible();

    const beforeEventCount = (await getSnapshot(page)).events.length;

    await quickInput.fill('   ');
    await quickInput.press('Enter');

    const addBtn = quickInput
      .locator('xpath=ancestor::*[self::form or .//button][1]')
      .getByRole('button', { name: /add|schedule|save|\+/i })
      .first();
    if (
      (await addBtn.isVisible().catch(() => false)) &&
      (await addBtn.isEnabled().catch(() => false))
    ) {
      await addBtn.click();
    }

    expect((await getSnapshot(page)).events.length).toBe(beforeEventCount);
    assertNoErrors();
  });

  test('F6-T2-02: Quick-add text without explicit time or day handles fallback cleanly without crash', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'My Week');

    const main = page.getByRole('main');
    const quickInput = main
      .getByPlaceholder(/quick\s*add|dentist|pilates|add\s*event/i)
      .or(main.getByLabel(/quick\s*add|add\s*event/i))
      .first();
    await expect(quickInput).toBeVisible();

    const beforeCount = (await getSnapshot(page)).events.length;
    await quickInput.fill('team sync');
    await quickInput.press('Enter');

    const afterCount = (await getSnapshot(page)).events.length;
    const statusVisible = await getStatusRegion(page)
      .first()
      .isVisible()
      .catch(() => false);
    if (afterCount > beforeCount) {
      await expect(main.getByText(/team sync/i).first()).toBeVisible();
      const added = (await getSnapshot(page)).events.find((e) =>
        /team sync/i.test(e.title)
      );
      expect(added).toBeDefined();
    } else {
      const validationVisible =
        statusVisible ||
        (await main
          .getByText(/enter|valid|time|day|format|required|could not/i)
          .first()
          .isVisible()
          .catch(() => false)) ||
        (await quickInput.inputValue()).trim().length > 0;
      expect(validationVisible).toBe(true);
    }

    const mainText = await main.innerText();
    expect(mainText).not.toMatch(/Invalid Date|\bNaN\b|\bundefined\b/);

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('F6-T2-03: Switching Week and Month views preserves recurring events across reload', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'My Week');

    const main = page.getByRole('main');
    const quickInput = main
      .getByPlaceholder(/quick\s*add|dentist|pilates|add\s*event/i)
      .or(main.getByLabel(/quick\s*add|add\s*event/i))
      .first();
    await quickInput.fill('barre every Mon Wed 8am');
    await quickInput.press('Enter');

    await expect.poll(() => main.getByText(/barre/i).count()).toBeGreaterThanOrEqual(2);

    const monthBtn = main
      .getByRole('button', { name: /^month$/i })
      .or(main.getByRole('tab', { name: /^month$/i }))
      .first();
    const weekBtn = main
      .getByRole('button', { name: /^week$/i })
      .or(main.getByRole('tab', { name: /^week$/i }))
      .first();

    await monthBtn.click();
    await expect(main.getByText(/barre/i).first()).toBeVisible();

    await weekBtn.click();
    await expect.poll(() => main.getByText(/barre/i).count()).toBeGreaterThanOrEqual(2);

    const reloadedMain = await reloadAndEnsureSection(page, 'My Week', /my\s*week|week/i);
    await expect.poll(() => reloadedMain.getByText(/barre/i).count()).toBeGreaterThanOrEqual(2);

    await reloadedMain
      .getByRole('button', { name: /^month$/i })
      .or(reloadedMain.getByRole('tab', { name: /^month$/i }))
      .first()
      .click();
    await expect(reloadedMain.getByText(/barre/i).first()).toBeVisible();

    assertNoErrors();
  });

  test('F6-T2-04: Filtering by a category with no matching events displays clean empty state', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'My Week');

    const main = page.getByRole('main');
    const allFilterBtn = main.getByRole('button', { name: /^all$/i }).first();
    await expect(allFilterBtn).toBeVisible();

    const filterBtn = main
      .getByRole('button', { name: /^social$/i })
      .or(main.getByRole('button', { name: /^work$/i }))
      .first();
    await expect(filterBtn).toBeVisible();
    const filterLabel = ((await filterBtn.innerText().catch(() => '')) || '').trim().toLowerCase();
    const targetCategory = filterLabel.includes('work') ? 'work' : 'social';
    await filterBtn.click();

    const matchingEvents = (await getSnapshot(page)).events.filter(
      (e) => e.category.toLowerCase() === targetCategory
    );

    for (let i = 0; i < Math.max(matchingEvents.length, 4); i += 1) {
      const delBtn = main
        .getByRole('button', { name: /delete|remove/i })
        .first();
      if (await delBtn.isVisible().catch(() => false)) {
        await acceptAnyConfirm(page, delBtn);
        continue;
      }
      const firstMatchTitle = matchingEvents[i]?.title;
      if (firstMatchTitle) {
        const eventTrigger = main.getByText(firstMatchTitle).first();
        if (await eventTrigger.isVisible().catch(() => false)) {
          await eventTrigger.click();
          const dialog = page.getByRole('dialog').last();
          if (await dialog.isVisible().catch(() => false)) {
            const modalDel = dialog.getByRole('button', { name: /delete|remove/i }).first();
            if (await modalDel.isVisible().catch(() => false)) {
              await acceptAnyConfirm(page, modalDel);
            } else {
              await closeActiveDialog(page);
            }
          }
        }
      }
    }

    for (const evt of matchingEvents) {
      await expect(main.getByText(evt.title)).toHaveCount(0);
    }

    const emptyVisible = await main
      .getByText(/no\s+events|nothing\s+scheduled|empty|0\s+events/i)
      .first()
      .isVisible()
      .catch(() => false);
    const remainingCategoryEvents = (await getSnapshot(page)).events.filter(
      (e) => e.category.toLowerCase() === targetCategory
    );
    expect(emptyVisible || remainingCategoryEvents.length === 0).toBe(true);

    await assertNoHorizontalOverflow(page);

    await allFilterBtn.click();
    await expect(main.getByText(/pilates/i).first()).toBeVisible();
    assertNoErrors();
  });

  test('F6-T2-05: Week and Month views have zero horizontal overflow on 390x844 mobile viewport', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'My Week');

    const main = page.getByRole('main');
    await assertNoHorizontalOverflow(page);

    const monthBtn = main
      .getByRole('button', { name: /^month$/i })
      .or(main.getByRole('tab', { name: /^month$/i }))
      .first();
    await expect(monthBtn).toBeVisible();
    await monthBtn.click();

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });
});

/* ============================================================================
 * F7: Habit Tracker (F7-T2-01 .. F7-T2-05)
 * ========================================================================== */
test.describe('F7: Habit Tracker (Tier 2)', () => {
  test('F7-T2-01: Creating a habit with blank name is prevented or validated', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Habits');

    const main = page.getByRole('main');
    const beforeCount = (await getSnapshot(page)).habits.length;

    const addBtn = main
      .getByRole('button', { name: /\b(?:add|new|create)\b.*habit|^\+\s*habit|\bnew\b/i })
      .first();
    await expect(addBtn).toBeVisible();
    await addBtn.click();

    const scope = await getFormScope(page);
    const nameInput = scope
      .getByLabel(/name|title|habit/i)
      .or(scope.getByPlaceholder(/habit|name|title/i))
      .first();
    await expect(nameInput).toBeVisible();
    await nameInput.fill('   ');

    const submitBtn = scope
      .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+habit)?$/i })
      .first();
    if (await submitBtn.isEnabled().catch(() => false)) {
      await submitBtn.click();
    }

    expect((await getSnapshot(page)).habits.length).toBe(beforeCount);
    await closeActiveDialog(page);
    assertNoErrors();
  });

  test('F7-T2-02: Habit target days per week respects 1..7 bounds', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Habits');

    const main = page.getByRole('main');
    const addBtn = main
      .getByRole('button', { name: /\b(?:add|new|create)\b.*habit|^\+\s*habit|\bnew\b/i })
      .first();
    await addBtn.click();

    const scope = await getFormScope(page);
    const nameInput = scope
      .getByLabel(/name|title|habit/i)
      .or(scope.getByPlaceholder(/habit|name|title/i))
      .first();
    await nameInput.fill('Bounds Check Habit');

    const targetInput = scope
      .getByLabel(/target|days/i)
      .or(scope.getByRole('spinbutton'))
      .first();

    if (await targetInput.isVisible().catch(() => false)) {
      await targetInput.fill('0');
      const submitBtn = scope
        .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+habit)?$/i })
        .first();
      if (await submitBtn.isEnabled().catch(() => false)) {
        await submitBtn.click();
      }
      const afterLow = (await getSnapshot(page)).habits.find(
        (h) => h.title === 'Bounds Check Habit'
      );
      if (afterLow) {
        expect(afterLow.targetDaysPerWeek).toBeGreaterThanOrEqual(1);
        expect(afterLow.targetDaysPerWeek).toBeLessThanOrEqual(7);
      }

      if (!(await targetInput.isVisible().catch(() => false))) {
        await addBtn.click();
        const nextScope = await getFormScope(page);
        const nextName = nextScope
          .getByLabel(/name|title|habit/i)
          .or(nextScope.getByPlaceholder(/habit|name|title/i))
          .first();
        await nextName.fill('Bounds High Habit');
        const nextTarget = nextScope
          .getByLabel(/target|days/i)
          .or(nextScope.getByRole('spinbutton'))
          .first();
        await nextTarget.fill('10');
        const nextSubmit = nextScope
          .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+habit)?$/i })
          .first();
        if (await nextSubmit.isEnabled().catch(() => false)) {
          await nextSubmit.click();
        }
      } else {
        await targetInput.fill('10');
        if (await submitBtn.isEnabled().catch(() => false)) {
          await submitBtn.click();
        }
      }
      const afterHigh = (await getSnapshot(page)).habits.find(
        (h) => h.title === 'Bounds High Habit' || h.title === 'Bounds Check Habit'
      );
      if (afterHigh) {
        expect(afterHigh.targetDaysPerWeek).toBeGreaterThanOrEqual(1);
        expect(afterHigh.targetDaysPerWeek).toBeLessThanOrEqual(7);
      }
    } else {
      const invalidPresets = scope.getByRole('button', { name: /^(?:0|8|9|10)(?:\s*days?)?$/i });
      await expect(invalidPresets).toHaveCount(0);
      await scope.getByRole('button', { name: /^7(?:\s*days?)?$/i }).first().click();
      await scope
        .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+habit)?$/i })
        .first()
        .click();
      const created = (await getSnapshot(page)).habits.find(
        (h) => h.title === 'Bounds Check Habit'
      );
      expect(created?.targetDaysPerWeek).toBe(7);
    }

    await closeActiveDialog(page);
    assertNoErrors();
  });

  test('F7-T2-03: Rapidly toggling habit check-off twice returns streak and state to exact prior values', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Habits');

    const main = page.getByRole('main');
    const beforeSnapshot = await getSnapshot(page);

    const habitCard = main
      .locator('article, section, li, div')
      .filter({ hasText: /streak|\b\d+\s*d\b/i })
      .filter({
        has: main
          .getByRole('checkbox')
          .or(main.getByRole('button', { name: /check|complete|done|toggle|log|mark/i })),
      })
      .last();
    await expect(habitCard).toBeVisible();

    const checkControl = habitCard
      .getByRole('checkbox')
      .or(habitCard.getByRole('button', { name: /check|complete|done|toggle|log|mark/i }))
      .first();

    const beforeText = await habitCard.innerText();
    await checkControl.click();
    await expect
      .poll(async () => (await getSnapshot(page)).habits)
      .not.toEqual(beforeSnapshot.habits);

    await checkControl.click();
    await expect.poll(async () => (await getSnapshot(page)).habits).toEqual(beforeSnapshot.habits);
    await expect.poll(() => habitCard.innerText()).toBe(beforeText);

    assertNoErrors();
  });

  test('F7-T2-04: Long habit name renders without horizontal overflow on 390x844', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Habits');

    const main = page.getByRole('main');
    const longName = 'Deep Focus Morning Routine '.repeat(5).trim();
    expect(longName.length).toBeGreaterThanOrEqual(120);

    const addBtn = main
      .getByRole('button', { name: /\b(?:add|new|create)\b.*habit|^\+\s*habit|\bnew\b/i })
      .first();
    await addBtn.click();

    const scope = await getFormScope(page);
    const nameInput = scope
      .getByLabel(/name|title|habit/i)
      .or(scope.getByPlaceholder(/habit|name|title/i))
      .first();
    await nameInput.fill(longName);
    await scope
      .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+habit)?$/i })
      .first()
      .click();

    await expect(main.getByText(longName.slice(0, 35)).first()).toBeVisible();
    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('F7-T2-05: Deleting habits down to zero shows clean empty state without crash', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Habits');

    const main = page.getByRole('main');
    for (let i = 0; i < 15; i += 1) {
      if ((await getSnapshot(page)).habits.length === 0) break;
      const deleteBtn = main.getByRole('button', { name: /delete|remove/i }).first();
      await expect(deleteBtn).toBeVisible();
      await acceptAnyConfirm(page, deleteBtn);
    }

    expect((await getSnapshot(page)).habits.length).toBe(0);
    const text = await main.innerText();
    expect(text).not.toMatch(/\b(NaN|undefined)\b/);
    await expect(
      main
        .getByRole('button', { name: /\b(?:add|new|create)\b.*habit|^\+\s*habit|\bnew\b/i })
        .first()
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });
});

/* ============================================================================
 * F8: Study Tracker (F8-T2-01 .. F8-T2-05)
 * ========================================================================== */
test.describe('F8: Study Tracker (Tier 2)', () => {
  test('F8-T2-01: Rejects blank subject title and invalid weekly hour goal <= 0', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Study');

    const main = page.getByRole('main');
    const beforeCount = (await getSnapshot(page)).studySubjects.length;

    const addBtn = main
      .getByRole('button', { name: /\b(?:add|new|create)\b.*subject|^\+\s*subject|\badd\b/i })
      .first();
    await addBtn.click();

    const scope = await getFormScope(page);
    const titleInput = scope
      .getByLabel(/subject|name|title/i)
      .or(scope.getByPlaceholder(/subject|name|title/i))
      .first();
    const goalInput = scope
      .getByLabel(/goal|hours|weekly/i)
      .or(scope.getByRole('spinbutton'))
      .first();
    const submitBtn = scope
      .getByRole('button', { name: /^(?:save|add|create|done)(?:\s+subject)?$/i })
      .first();

    await titleInput.fill('   ');
    if (await submitBtn.isEnabled().catch(() => false)) {
      await submitBtn.click();
    }
    expect((await getSnapshot(page)).studySubjects.length).toBe(beforeCount);

    await titleInput.fill('Quantum Physics');
    if (await goalInput.isVisible().catch(() => false)) {
      await goalInput.fill('0');
      if (await submitBtn.isEnabled().catch(() => false)) {
        await submitBtn.click();
      }
      const subjects = (await getSnapshot(page)).studySubjects;
      for (const subj of subjects) {
        expect(subj.weeklyGoalHours).toBeGreaterThan(0);
      }
    }

    await closeActiveDialog(page);
    assertNoErrors();
  });

  test('F8-T2-02: Exam date set to today or past date displays non-negative countdown without NaN', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Study');

    const main = page.getByRole('main');
    const todayIso = formatDateLabels(new Date()).isoDate;

    const addSubject = async (name: string, examIso: string): Promise<void> => {
      await main
        .getByRole('button', { name: /\b(?:add|new|create)\b.*subject|^\+\s*subject|\badd\b/i })
        .first()
        .click();
      const scope = await getFormScope(page);
      await scope
        .getByLabel(/subject|name|title/i)
        .or(scope.getByPlaceholder(/subject|name|title/i))
        .first()
        .fill(name);
      const goalInput = scope
        .getByLabel(/goal|hours|weekly/i)
        .or(scope.getByRole('spinbutton'))
        .first();
      if (await goalInput.isVisible().catch(() => false)) {
        await goalInput.fill('4');
      }
      const examInput = scope
        .locator('input[type="date"]')
        .or(scope.getByLabel(/exam/i))
        .first();
      await expect(examInput).toBeVisible();
      await examInput.fill(examIso);
      await scope
        .getByRole('button', { name: /^(?:save|add|create|done)(?:\s+subject)?$/i })
        .first()
        .click();
    };

    await addSubject('Today Exam Subject', todayIso);
    await addSubject('Past Exam Subject', '2025-01-01');

    await expect(main.getByText('Today Exam Subject').first()).toBeVisible();
    await expect(main.getByText('Past Exam Subject').first()).toBeVisible();

    const text = await main.innerText();
    expect(text).not.toMatch(/\b(NaN|undefined)\b/);
    expect(text).not.toMatch(/-\d+\s*d(?:ays?)?\b/i);
    expect(text).toMatch(/\btoday\b|\b0\s*d(?:ays?)?\b|\bpassed\b|\bcompleted\b/i);

    assertNoErrors();
  });

  test('F8-T2-03: Subject flip card flips via keyboard and remains readable with reducedMotion', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true, reducedMotion: true });
    await navigateTo(page, 'Study');

    const main = page.getByRole('main');
    const flipBtn = main
      .getByRole('button', { name: /flip|details|back|front|stats|flashcard/i })
      .first();
    await expect(flipBtn).toBeVisible();

    const cardScope = flipBtn.locator(
      'xpath=ancestor::*[self::article or self::section or .//h2 or .//h3][1]'
    );
    const beforeCardText = (await cardScope.innerText().catch(() => '')).trim();
    const beforePressed = await flipBtn.getAttribute('aria-pressed');
    const beforeExpanded = await flipBtn.getAttribute('aria-expanded');
    const beforeLabel = (await flipBtn.innerText().catch(() => '')).trim();
    const beforeAria = (await flipBtn.getAttribute('aria-label')) ?? '';

    await flipBtn.focus();
    await page.keyboard.press('Enter');

    await expect
      .poll(async () => {
        const afterCardText = (await cardScope.innerText().catch(() => '')).trim();
        const afterPressed = await flipBtn.getAttribute('aria-pressed');
        const afterExpanded = await flipBtn.getAttribute('aria-expanded');
        const afterLabel = (await flipBtn.innerText().catch(() => '')).trim();
        const afterAria = (await flipBtn.getAttribute('aria-label')) ?? '';
        return (
          afterPressed !== beforePressed ||
          afterExpanded !== beforeExpanded ||
          afterLabel !== beforeLabel ||
          afterAria !== beforeAria ||
          afterCardText !== beforeCardText
        );
      })
      .toBe(true);

    await page.keyboard.press('Space');
    await expect
      .poll(async () => {
        const finalCardText = (await cardScope.innerText().catch(() => '')).trim();
        const finalPressed = await flipBtn.getAttribute('aria-pressed');
        const finalExpanded = await flipBtn.getAttribute('aria-expanded');
        const finalLabel = (await flipBtn.innerText().catch(() => '')).trim();
        const finalAria = (await flipBtn.getAttribute('aria-label')) ?? '';
        return (
          finalPressed === beforePressed &&
          finalExpanded === beforeExpanded &&
          finalLabel === beforeLabel &&
          finalAria === beforeAria &&
          finalCardText === beforeCardText
        );
      })
      .toBe(true);

    assertNoErrors();
  });

  test('F8-T2-04: Switching between Pomodoro and Stopwatch modes resets safely without double-logging', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await page.clock.install({ time: new Date() });
    await gotoApp(page, { clearStorage: true, reducedMotion: true });
    await navigateTo(page, 'Study');

    const main = page.getByRole('main');
    const pomoTab = main
      .getByRole('tab', { name: /pomodoro/i })
      .or(main.getByRole('button', { name: /pomodoro/i }))
      .first();
    const stopwatchTab = main
      .getByRole('tab', { name: /stopwatch/i })
      .or(main.getByRole('button', { name: /stopwatch/i }))
      .first();

    await expect(pomoTab).toBeVisible();
    await expect(stopwatchTab).toBeVisible();
    await pomoTab.click();

    const beforeSessions = (await getSnapshot(page)).studySessions.length;
    await main.getByRole('button', { name: /^start\b/i }).first().click();
    await page.clock.runFor(2_100);

    await stopwatchTab.click();
    await expect(main.getByRole('button', { name: /^start\b/i }).first()).toBeVisible();

    const afterSwitchSessions = (await getSnapshot(page)).studySessions.length;
    expect(afterSwitchSessions).toBeLessThanOrEqual(beforeSessions + 1);
    expect(afterSwitchSessions).toBe(beforeSessions);

    await pomoTab.click();
    await expect(main.getByRole('button', { name: /^start\b|^resume\b/i }).first()).toBeVisible();
    expect((await getSnapshot(page)).studySessions.length).toBe(beforeSessions);

    assertNoErrors();
  });

  test('F8-T2-05: Study charts and subject carousel fit within 390x844 with zero horizontal overflow', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Study');

    const main = page.getByRole('main');
    await expect(getSectionHeading(page, /study/i)).toBeVisible();

    const chartSection = await findCardByHeading(main, /time\s*per\s*subject|study\s*time|chart/i);
    const chartVisual = chartSection
      .locator('svg, [role="img"], [aria-label*="chart" i]')
      .or(main.locator('svg[role="img"], [aria-label*="chart" i]'))
      .first();
    await expect(chartVisual).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });
});

/* ============================================================================
 * F9: 2027 Goals & Life Wheel (F9-T2-01 .. F9-T2-05)
 * ========================================================================== */
test.describe('F9: 2027 Goals & Life Wheel (Tier 2)', () => {
  test('F9-T2-01: Keyboard interaction selects all 7 Life Wheel slices with visible focus state', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Goals');

    const main = page.getByRole('main');
    const areas = ['Body', 'Mind', 'Money', 'Love', 'Family', 'Work', 'Growth'];

    for (const area of areas) {
      const slice = main
        .getByRole('button', { name: new RegExp(`\\b${area}\\b`, 'i') })
        .or(main.getByRole('tab', { name: new RegExp(`\\b${area}\\b`, 'i') }))
        .or(main.getByRole('radio', { name: new RegExp(`\\b${area}\\b`, 'i') }))
        .first();
      await assertFocusVisible(slice);
      await page.keyboard.press('Enter');

      await expect
        .poll(async () => {
          const pressed = await slice.getAttribute('aria-pressed');
          const selected = await slice.getAttribute('aria-selected');
          const checked = await slice.getAttribute('aria-checked');
          const headingVisible = await main
            .getByRole('heading', { name: new RegExp(`\\b${area}\\b`, 'i') })
            .first()
            .isVisible()
            .catch(() => false);
          return pressed === 'true' || selected === 'true' || checked === 'true' || headingVisible;
        })
        .toBe(true);
    }

    assertNoErrors();
  });

  test('F9-T2-02: Completing a goal with reducedMotion true completes cleanly without errors', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true, reducedMotion: true });
    await navigateTo(page, 'Goals');

    const main = page.getByRole('main');
    const beforeDoneCount = (await getSnapshot(page)).goals2027.filter((g) => g.done).length;

    const goalToggle = main
      .getByRole('checkbox', { checked: false })
      .or(main.getByRole('button', { name: /complete|mark\s+done/i }))
      .first();
    await expect(goalToggle).toBeVisible();
    await goalToggle.click();

    await expect
      .poll(async () => (await getSnapshot(page)).goals2027.filter((g) => g.done).length)
      .toBeGreaterThan(beforeDoneCount);

    assertNoErrors();
  });

  test('F9-T2-03: Blank 2027 goal title submission is blocked or validated', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Goals');

    const main = page.getByRole('main');
    const beforeCount = (await getSnapshot(page)).goals2027.length;

    const addGoalBtn = main
      .getByRole('button', { name: /\b(?:add|new|create)\b.*goal|^\+\s*goal|\badd\b/i })
      .first();
    await expect(addGoalBtn).toBeVisible();
    await addGoalBtn.click();

    const scope = await getFormScope(page);
    const titleInput = scope
      .getByLabel(/goal|title|name/i)
      .or(scope.getByPlaceholder(/goal|title|2027/i))
      .or(scope.getByRole('textbox'))
      .first();
    await expect(titleInput).toBeVisible();
    await titleInput.fill('   ');

    const saveBtn = scope
      .getByRole('button', { name: /^(?:save|add|create|update|done)$/i })
      .first();
    if (await saveBtn.isEnabled().catch(() => false)) {
      await saveBtn.click();
    }

    expect((await getSnapshot(page)).goals2027.length).toBe(beforeCount);
    await closeActiveDialog(page);
    assertNoErrors();
  });

  test('F9-T2-04: Linking and unlinking a habit on a Top 10 goal handles deleted-habit state gracefully', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    await navigateTo(page, 'Habits');
    const habitsMain = page.getByRole('main');
    const beforeHabits = (await getSnapshot(page)).habits;
    expect(beforeHabits.length).toBeGreaterThan(0);

    const deleteBtn = habitsMain.getByRole('button', { name: /delete|remove/i }).first();
    await expect(deleteBtn).toBeVisible();
    await acceptAnyConfirm(page, deleteBtn);

    await expect
      .poll(async () => (await getSnapshot(page)).habits.length)
      .toBeLessThan(beforeHabits.length);
    const afterIds = new Set((await getSnapshot(page)).habits.map((h) => h.id));
    const deletedHabit = beforeHabits.find((h) => !afterIds.has(h.id));
    expect(deletedHabit).toBeTruthy();

    await navigateTo(page, 'Goals');
    const goalsMain = page.getByRole('main');
    await expect(goalsMain.getByText(/top\s*10\s*for\s*2027/i).first()).toBeVisible();

    const text = await goalsMain.innerText();
    expect(text).not.toMatch(/\b(NaN|undefined)\b/);
    if (deletedHabit) {
      expect(text).not.toContain(deletedHabit.title);
    }

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('F9-T2-05: Life Wheel SVG and Top 10 list have zero horizontal overflow at 390x844', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Goals');

    const main = page.getByRole('main');
    await expect(main.locator('svg').first()).toBeVisible();
    await expect(main.getByText(/top\s*10\s*for\s*2027/i).first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });
});

/* ============================================================================
 * F10: Searchable Notes (F10-T2-01 .. F10-T2-05)
 * ========================================================================== */
test.describe('F10: Searchable Notes (Tier 2)', () => {
  test('F10-T2-01: Search query with zero matches shows clean empty state without mutating notes', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Notes');

    const main = page.getByRole('main');
    const beforeCount = (await getSnapshot(page)).notes.length;
    expect(beforeCount).toBeGreaterThan(0);

    const searchInput = main
      .getByRole('searchbox')
      .or(main.getByPlaceholder(/search/i))
      .or(main.getByLabel(/search/i))
      .first();
    await expect(searchInput).toBeVisible();

    await searchInput.fill('__zz_no_match_2027__');
    await expect(
      main.getByText(/no\s+(?:matching\s+)?notes|nothing\s+found|no\s+results/i).first()
    ).toBeVisible();

    expect((await getSnapshot(page)).notes.length).toBe(beforeCount);

    await searchInput.fill('');
    await expect(main.getByRole('button', { name: /edit/i }).first()).toBeVisible();
    assertNoErrors();
  });

  test('F10-T2-02: Case-insensitive and partial substring search matches expected notes', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Notes');

    const main = page.getByRole('main');
    await main
      .getByRole('button', { name: /\b(?:add|new|create)\b.*note|^\+\s*note|\bnew\b/i })
      .first()
      .click();

    const scope = await getFormScope(page);
    await scope
      .getByLabel(/title/i)
      .or(scope.getByPlaceholder(/title/i))
      .or(scope.getByRole('textbox').first())
      .first()
      .fill('Bloom Vision 2027');
    await scope
      .getByLabel(/body|content|note|text/i)
      .or(scope.getByPlaceholder(/write|note|content|body/i))
      .or(scope.locator('textarea').first())
      .first()
      .fill('UniqueVisionTokenXYZ');
    await scope
      .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+note)?$/i })
      .first()
      .click();

    const searchInput = main
      .getByRole('searchbox')
      .or(main.getByPlaceholder(/search/i))
      .or(main.getByLabel(/search/i))
      .first();
    await searchInput.fill('vIsIoNtOkEn');

    await expect(main.getByText('Bloom Vision 2027').first()).toBeVisible();
    await expect(main.getByText('2027 Vision & Focus Themes')).toHaveCount(0);
    assertNoErrors();
  });

  test('F10-T2-03: Submitting empty note title and body is prevented or validated', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Notes');

    const main = page.getByRole('main');
    const beforeCount = (await getSnapshot(page)).notes.length;

    await main
      .getByRole('button', { name: /\b(?:add|new|create)\b.*note|^\+\s*note|\bnew\b/i })
      .first()
      .click();

    const scope = await getFormScope(page);
    await scope
      .getByLabel(/title/i)
      .or(scope.getByPlaceholder(/title/i))
      .or(scope.getByRole('textbox').first())
      .first()
      .fill('   ');
    await scope
      .getByLabel(/body|content|note|text/i)
      .or(scope.getByPlaceholder(/write|note|content|body/i))
      .or(scope.locator('textarea').first())
      .first()
      .fill('   ');

    const saveBtn = scope
      .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+note)?$/i })
      .first();
    if (await saveBtn.isEnabled().catch(() => false)) {
      await saveBtn.click();
    }

    expect((await getSnapshot(page)).notes.length).toBe(beforeCount);
    await closeActiveDialog(page);
    assertNoErrors();
  });

  test('F10-T2-04: Special characters and script tags in note body and search render as plain text', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Notes');

    const main = page.getByRole('main');
    const xssPayload = '<script>alert(1)</script> & "Bloom"';

    await main
      .getByRole('button', { name: /\b(?:add|new|create)\b.*note|^\+\s*note|\bnew\b/i })
      .first()
      .click();

    const scope = await getFormScope(page);
    await scope
      .getByLabel(/title/i)
      .or(scope.getByPlaceholder(/title/i))
      .or(scope.getByRole('textbox').first())
      .first()
      .fill('XSS Escape Note');
    await scope
      .getByLabel(/body|content|note|text/i)
      .or(scope.getByPlaceholder(/write|note|content|body/i))
      .or(scope.locator('textarea').first())
      .first()
      .fill(xssPayload);
    await scope
      .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+note)?$/i })
      .first()
      .click();

    await expect(main.getByText(xssPayload).first()).toBeVisible();
    await expect(main.locator('script')).toHaveCount(0);

    const searchInput = main
      .getByRole('searchbox')
      .or(main.getByPlaceholder(/search/i))
      .or(main.getByLabel(/search/i))
      .first();
    await searchInput.fill('<script>');
    await expect(main.getByText('XSS Escape Note').first()).toBeVisible();
    await expect(main.locator('script')).toHaveCount(0);

    assertNoErrors();
  });

  test('F10-T2-05: Deleting filtered notes and editing on 390x844 has zero horizontal overflow', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Notes');

    const main = page.getByRole('main');
    await main
      .getByRole('button', { name: /\b(?:add|new|create)\b.*note|^\+\s*note|\bnew\b/i })
      .first()
      .click();

    const scope = await getFormScope(page);
    await scope
      .getByLabel(/title/i)
      .or(scope.getByPlaceholder(/title/i))
      .or(scope.getByRole('textbox').first())
      .first()
      .fill('Mobile Filter Delete Target');
    await scope
      .getByLabel(/body|content|note|text/i)
      .or(scope.getByPlaceholder(/write|note|content|body/i))
      .or(scope.locator('textarea').first())
      .first()
      .fill('Body to delete under filter');
    await scope
      .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+note)?$/i })
      .first()
      .click();

    const searchInput = main
      .getByRole('searchbox')
      .or(main.getByPlaceholder(/search/i))
      .or(main.getByLabel(/search/i))
      .first();
    await searchInput.fill('Mobile Filter Delete Target');
    await assertNoHorizontalOverflow(page);

    const delBtn = main.getByRole('button', { name: /delete|remove/i }).first();
    await acceptAnyConfirm(page, delBtn);
    await expect(main.getByText('Mobile Filter Delete Target')).toHaveCount(0);

    await searchInput.fill('');
    await assertNoHorizontalOverflow(page);

    const editBtn = main.getByRole('button', { name: /edit/i }).first();
    await expect(editBtn).toBeVisible();
    await editBtn.click();
    await assertNoHorizontalOverflow(page);

    await closeActiveDialog(page);
    assertNoErrors();
  });
});

/* ============================================================================
 * F11: Rule-Based Sleep & Food Coaches (F11-T2-01 .. F11-T2-05)
 * ========================================================================== */
test.describe('F11: Rule-Based Sleep & Food Coaches (Tier 2)', () => {
  test('F11-T2-01: Low sleep <=5h triggers sleep-recovery tip while keeping Not medical advice visible', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Sleep');

    const sleepMain = page.getByRole('main');
    const slider = sleepMain.getByRole('slider').first();
    await expect(slider).toBeVisible();
    await slider.focus();
    await slider.press('Home');
    await expect.poll(() => readSleepHours(sleepMain)).toBeLessThanOrEqual(5);

    const logBtn = sleepMain
      .getByRole('button', { name: /log\s*sleep|save\s*(?:sleep|entry|tonight)/i })
      .first();
    await expect(logBtn).toBeVisible();
    await logBtn.click();

    await navigateTo(page, 'Coaches');
    const coachesMain = page.getByRole('main');
    await expect(coachesMain.getByText(/not\s+medical\s+advice/i).first()).toBeVisible();

    const text = await coachesMain.innerText();
    expect(text).not.toMatch(/\b(NaN|undefined)\b/);
    expect(text).toMatch(/sleep|recovery|rest|bedtime|wind[\s-]*down|short|hours?/i);
    assertNoErrors();
  });

  test('F11-T2-02: Zero water 0ml triggers hydration coaching tip without NaN or undefined', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const todayMain = page.getByRole('main');
    const waterCard = await findWaterCard(todayMain);
    const undoBtn = waterCard.getByRole('button', { name: /^undo$/i }).first();

    for (let i = 0; i < 10; i += 1) {
      if ((await readWaterMl(waterCard)) === 0) break;
      await undoBtn.click();
    }
    expect(await readWaterMl(waterCard)).toBe(0);

    await navigateTo(page, 'Coaches');
    const coachesMain = page.getByRole('main');
    const text = await coachesMain.innerText();
    expect(text).not.toMatch(/\b(NaN|undefined)\b/);
    expect(text).toMatch(/water|hydrat|glass|0\s*ml|drink/i);
    assertNoErrors();
  });

  test('F11-T2-03: Optimal 8h sleep and >=2000ml water trigger positive maintenance coaching tips', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const todayMain = page.getByRole('main');
    const bottleBtn = todayMain.getByRole('button', { name: /\+?\s*bottle/i }).first();
    await bottleBtn.click();
    await bottleBtn.click();

    await navigateTo(page, 'Sleep');
    const sleepMain = page.getByRole('main');
    const exactTimesBtn = sleepMain
      .getByRole('button', { name: /exact\s*times/i })
      .or(sleepMain.getByRole('tab', { name: /exact\s*times/i }))
      .first();
    if (await exactTimesBtn.isVisible().catch(() => false)) {
      const pressed = await exactTimesBtn.getAttribute('aria-pressed');
      const selected = await exactTimesBtn.getAttribute('aria-selected');
      if (pressed !== 'true' && selected !== 'true') {
        await exactTimesBtn.click();
      }
    }

    const bedtimeInput = sleepMain
      .getByLabel(/bed\s*time/i)
      .or(sleepMain.locator('input[type="time"]').first())
      .first();
    const waketimeInput = sleepMain
      .getByLabel(/wake\s*(?:up\s*)?time/i)
      .or(sleepMain.locator('input[type="time"]').nth(1))
      .first();
    if (
      (await bedtimeInput.isVisible().catch(() => false)) &&
      (await waketimeInput.isVisible().catch(() => false))
    ) {
      await bedtimeInput.fill('23:00');
      await waketimeInput.fill('07:00');
    } else {
      const slider = sleepMain.getByRole('slider').first();
      await slider.focus();
      for (let i = 0; i < 20; i += 1) {
        const hrs = await readSleepHours(sleepMain);
        if (Math.abs(hrs - 8) < 0.25) break;
        await slider.press(hrs < 8 ? 'ArrowRight' : 'ArrowLeft');
      }
    }
    const logBtn = sleepMain
      .getByRole('button', { name: /log\s*sleep|save\s*(?:sleep|entry|tonight)/i })
      .first();
    await expect(logBtn).toBeVisible();
    await logBtn.click();

    await navigateTo(page, 'Coaches');
    const coachesMain = page.getByRole('main');
    const text = await coachesMain.innerText();
    expect(text).not.toMatch(/\b(NaN|undefined)\b/);
    expect(text).toMatch(/sleep\s*coach/i);
    expect(text).toMatch(/food\s*coach|nutrition\s*coach/i);
    expect(text).toMatch(/great|solid|well|target|goal|consistent|on\s*track|keep|maintain|hydrat/i);
    assertNoErrors();
  });

  test('F11-T2-04: Minimal or reset state still produces valid fallback coach tips without runtime errors', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Me');

    const meMain = page.getByRole('main');
    const resetBtn = meMain.getByRole('button', { name: /reset/i }).first();
    await acceptAnyConfirm(page, resetBtn);

    await navigateTo(page, 'Coaches');
    const coachesMain = page.getByRole('main');
    await expect(coachesMain.getByText(/not\s+medical\s+advice/i).first()).toBeVisible();
    await expect(coachesMain.getByText(/sleep\s*coach/i).first()).toBeVisible();
    await expect(coachesMain.getByText(/food\s*coach|nutrition\s*coach/i).first()).toBeVisible();

    const text = (await coachesMain.innerText()).trim();
    expect(text.length).toBeGreaterThan(40);
    expect(text).not.toMatch(/\b(NaN|undefined)\b/);
    assertNoErrors();
  });

  test('F11-T2-05: Coach cards and disclaimers fit 390x844 cleanly with visible focus rings', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Coaches');

    const main = page.getByRole('main');
    await expect(main.getByText(/not\s+medical\s+advice/i).first()).toBeVisible();

    const actionBtn = main.getByRole('button').first();
    await assertFocusVisible(actionBtn);
    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });
});

/* ============================================================================
 * F12: Me Profile, Theme & Persistence (F12-T2-01 .. F12-T2-05)
 * ========================================================================== */
test.describe('F12: Me Profile, Theme & Persistence (Tier 2)', () => {
  test('F12-T2-01: Importing malformed JSON text shows accessible error feedback and preserves state', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Me');

    const before = await getSnapshot(page);
    const payload = {
      name: 'malformed.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{not valid json!!!', 'utf8'),
    };
    const fileInput = page.locator('input[type="file"]').first();
    if ((await fileInput.count()) > 0) {
      await fileInput.setInputFiles(payload);
    } else {
      const importBtn = page.getByRole('main').getByRole('button', { name: /import/i }).first();
      await expect(importBtn).toBeVisible();
      const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        importBtn.click(),
      ]);
      await chooser.setFiles(payload);
    }

    await expect(
      getStatusRegion(page, /invalid|error|json|failed|parse/i)
        .or(page.getByRole('main').getByText(/invalid|error|malformed|failed/i))
        .first()
    ).toBeVisible();

    expect(await getSnapshot(page)).toEqual(before);
    assertNoErrors();
  });

  test('F12-T2-02: Importing JSON with wrong schemaVersion or missing state fails validation cleanly', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Me');

    const before = await getSnapshot(page);
    const payload = {
      name: 'wrong-schema.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({ schemaVersion: 999, exportedAt: '2027-01-01T00:00:00Z' }),
        'utf8'
      ),
    };
    const fileInput = page.locator('input[type="file"]').first();
    if ((await fileInput.count()) > 0) {
      await fileInput.setInputFiles(payload);
    } else {
      const importBtn = page.getByRole('main').getByRole('button', { name: /import/i }).first();
      await expect(importBtn).toBeVisible();
      const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        importBtn.click(),
      ]);
      await chooser.setFiles(payload);
    }

    await expect(
      getStatusRegion(page, /schema|invalid|unsupported|error|missing/i)
        .or(page.getByRole('main').getByText(/schema|invalid|unsupported|error|missing/i))
        .first()
    ).toBeVisible();

    expect(await getSnapshot(page)).toEqual(before);
    assertNoErrors();
  });

  test('F12-T2-03: Canceling Reset to defaults leaves user profile modifications intact', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Me');

    const main = page.getByRole('main');
    const nameInput = main
      .getByLabel(/name|profile/i)
      .or(main.getByPlaceholder(/name/i))
      .first();
    await nameInput.fill('Asha 2027');

    const saveBtn = main.getByRole('button', { name: /save/i }).first();
    if (await saveBtn.isVisible().catch(() => false)) {
      await saveBtn.click();
    }
    await expect
      .poll(async () => (await getSnapshot(page)).profile.name)
      .toBe('Asha 2027');

    const onNativeDialog = (d: { dismiss: () => Promise<void> }): void => {
      void d.dismiss();
    };
    page.once('dialog', onNativeDialog);
    try {
      await main.getByRole('button', { name: /reset/i }).first().click();

      const confirmDialog = page
        .getByRole('dialog')
        .or(page.getByRole('alertdialog'))
        .last();
      if (await confirmDialog.isVisible().catch(() => false)) {
        const cancelBtn = confirmDialog
          .getByRole('button', { name: /^(cancel|close|dismiss|no|keep)$/i })
          .first();
        await expect(cancelBtn).toBeVisible();
        await cancelBtn.click();
        await expect(confirmDialog).toBeHidden();
      }
    } finally {
      page.off('dialog', onNativeDialog);
    }

    await expect(nameInput).toHaveValue('Asha 2027');
    expect((await getSnapshot(page)).profile.name).toBe('Asha 2027');
    assertNoErrors();
  });

  test('F12-T2-04: Corrupted localStorage value recovers safely to seeded defaults on load', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page);

    await page.evaluate((key: string) => {
      window.localStorage.setItem(key, '{corrupted_json_payload');
    }, STORAGE_KEY);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expectSeededToday(page);

    const recovered = await getStoredState<StoredSnapshot>(page);
    expect(recovered).not.toBeNull();
    expect(recovered?.schemaVersion).toBe(1);
    expect(Array.isArray(recovered?.habits)).toBe(true);

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('F12-T2-05: Boundary water and step targets <= 0 are clamped or rejected cleanly', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Me');

    const main = page.getByRole('main');
    const waterInput = main.getByLabel(/water/i).first();
    const stepsInput = main.getByLabel(/steps?/i).first();

    await expect(waterInput).toBeVisible();
    await expect(stepsInput).toBeVisible();

    await waterInput.fill('0');
    await waterInput.blur();
    await stepsInput.fill('-500');
    await stepsInput.blur();

    const saveBtn = main.getByRole('button', { name: /save/i }).first();
    if (await saveBtn.isVisible().catch(() => false)) {
      await saveBtn.click();
    }

    const snapshot = await getSnapshot(page);
    expect(snapshot.profile.dailyWaterGoalMl).toBeGreaterThan(0);
    expect(snapshot.profile.dailyStepsGoal).toBeGreaterThan(0);
    expect(Number.isNaN(snapshot.profile.dailyWaterGoalMl)).toBe(false);
    expect(Number.isNaN(snapshot.profile.dailyStepsGoal)).toBe(false);

    assertNoErrors();
  });
});
