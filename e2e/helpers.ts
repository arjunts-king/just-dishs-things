import { expect, type Locator, type Page } from '@playwright/test';

export const STORAGE_KEY = 'bloom_planner_2027_v1' as const;

export const SECTIONS = [
  'Today',
  'My Week',
  'Sleep',
  'Habits',
  'Study',
  'Notes',
  'Coaches',
  'Goals',
  'Me',
] as const;

export type SectionName = (typeof SECTIONS)[number];

export const MOBILE_PRIMARY_SECTIONS: readonly SectionName[] = [
  'Today',
  'My Week',
  'Habits',
  'Goals',
] as const;

export const MOBILE_MORE_SECTIONS: readonly SectionName[] = [
  'Sleep',
  'Study',
  'Notes',
  'Coaches',
  'Me',
] as const;

export interface GotoAppOptions {
  reducedMotion?: boolean;
  clearStorage?: boolean;
}

export interface DateLabels {
  dayNumber: string;
  weekdayShort: string;
  weekdayLong: string;
  monthShort: string;
  monthLong: string;
  year: string;
  isoDate: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function formatDateLabels(date: Date = new Date()): DateLabels {
  const yearNum = date.getFullYear();
  const monthNum = date.getMonth() + 1;
  const dayNum = date.getDate();

  const pad = (n: number): string => String(n).padStart(2, '0');
  const isoDate = `${yearNum}-${pad(monthNum)}-${pad(dayNum)}`;

  return {
    dayNumber: String(dayNum),
    weekdayShort: new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(date),
    weekdayLong: new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(date),
    monthShort: new Intl.DateTimeFormat('en-US', { month: 'short' }).format(date),
    monthLong: new Intl.DateTimeFormat('en-US', { month: 'long' }).format(date),
    year: String(yearNum),
    isoDate,
  };
}

export async function isMobileViewport(page: Page): Promise<boolean> {
  const viewport = page.viewportSize();
  if (viewport !== null) {
    return viewport.width < 768;
  }
  return page.evaluate(() => window.innerWidth < 768);
}

export async function gotoApp(page: Page, options: GotoAppOptions = {}): Promise<void> {
  if (options.reducedMotion !== undefined) {
    await page.emulateMedia({
      reducedMotion: options.reducedMotion ? 'reduce' : 'no-preference',
    });
  }

  if (options.clearStorage) {
    if (page.url().startsWith('http')) {
      await page.evaluate((key: string) => {
        window.localStorage.removeItem(key);
        window.sessionStorage.removeItem('__bloom_e2e_cleared__');
      }, STORAGE_KEY);
    }
    await page.addInitScript((key: string) => {
      const guardKey = '__bloom_e2e_cleared__';
      if (!window.sessionStorage.getItem(guardKey)) {
        window.localStorage.removeItem(key);
        window.sessionStorage.setItem(guardKey, '1');
      }
    }, STORAGE_KEY);
  }

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const skipIntro = page.getByRole('button', { name: /^Skip$/i });
  if (await skipIntro.isVisible().catch(() => false)) {
    await skipIntro.click();
  }
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByRole('navigation').first()).toBeVisible();
}

export async function navigateTo(page: Page, section: SectionName): Promise<void> {
  const namePattern = new RegExp(`^${escapeRegExp(section)}$`, 'i');
  const mobile = await isMobileViewport(page);
  const nav = page.getByRole('navigation').first();

  if (!mobile) {
    const item = nav
      .getByRole('button', { name: namePattern })
      .or(nav.getByRole('link', { name: namePattern }))
      .first();
    await expect(item).toBeVisible();
    await item.click();
  } else {
    const directItem = nav
      .getByRole('button', { name: namePattern })
      .or(nav.getByRole('link', { name: namePattern }))
      .first();

    const isDirectVisible = await directItem.isVisible().catch(() => false);
    if (isDirectVisible) {
      await directItem.click();
    } else {
      const moreButton = nav.getByRole('button', { name: /^more$/i }).first();
      await expect(moreButton).toBeVisible();
      await moreButton.click();

      const dialog = page.getByRole('dialog').last();
      const hasDialog = await dialog
        .waitFor({ state: 'visible', timeout: 1_500 })
        .then(() => true)
        .catch(() => false);

      const drawerScope: Page | Locator = hasDialog ? dialog : page;
      const drawerItem = drawerScope
        .getByRole('button', { name: namePattern })
        .or(drawerScope.getByRole('link', { name: namePattern }))
        .first();

      await expect(drawerItem).toBeVisible();
      await drawerItem.click();

      if (hasDialog) {
        await expect(dialog).toBeHidden();
      }
    }
  }

  const main = page.getByRole('main');
  await expect(main).toBeVisible();
  await expect
    .poll(async () => (await main.innerText()).trim().length)
    .toBeGreaterThan(0);
}

export async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await expect
    .poll(
      async () =>
        page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      {
        message: 'Expected no horizontal overflow (scrollWidth <= innerWidth + 1)',
      }
    )
    .toBeLessThanOrEqual(1);
}

export async function assertFocusVisible(locator: Locator): Promise<void> {
  await expect(locator).toBeVisible();
  await locator.scrollIntoViewIfNeeded();
  await locator.page().keyboard.press('Shift');
  await locator.focus();
  await expect(locator).toBeFocused();

  const focusStyle = await locator.evaluate((el: Element) => {
    const cs = window.getComputedStyle(el);
    const outlineWidth = Number.parseFloat(cs.outlineWidth || '0');
    const hasOutline =
      cs.outlineStyle !== 'none' &&
      outlineWidth > 0 &&
      cs.outlineColor !== 'rgba(0, 0, 0, 0)' &&
      cs.outlineColor !== 'transparent';
    const hasBoxShadow = cs.boxShadow !== 'none' && cs.boxShadow.trim() !== '';
    return {
      matchesFocus: el.matches(':focus'),
      hasOutline,
      hasBoxShadow,
      outline: `${cs.outlineWidth} ${cs.outlineStyle} ${cs.outlineColor}`,
      boxShadow: cs.boxShadow,
    };
  });

  expect(focusStyle.matchesFocus).toBe(true);
  expect(
    focusStyle.hasOutline || focusStyle.hasBoxShadow,
    `Expected visible focus ring (outline or box-shadow), got outline="${focusStyle.outline}", boxShadow="${focusStyle.boxShadow}"`
  ).toBe(true);
}

export async function getStoredState<T = Record<string, unknown>>(
  page: Page
): Promise<T | null> {
  const raw = await page.evaluate(
    (key: string) => window.localStorage.getItem(key),
    STORAGE_KEY
  );
  if (raw === null) {
    return null;
  }
  try {
    return JSON.parse(raw) as T;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid JSON in localStorage['${STORAGE_KEY}']: ${message}`);
  }
}

export async function expectSeededToday(page: Page): Promise<void> {
  const labels = formatDateLabels(new Date());
  const main = page.getByRole('main');

  await expect(main).toBeVisible();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);

  const datePattern = new RegExp(
    `(?:${escapeRegExp(labels.monthShort)}|${escapeRegExp(labels.monthLong)})\\s+${labels.dayNumber}\\b|(?:${escapeRegExp(labels.weekdayShort)}|${escapeRegExp(labels.weekdayLong)})[\\s,]+(?:${escapeRegExp(labels.monthShort)}|${escapeRegExp(labels.monthLong)})?\\s*${labels.dayNumber}\\b`,
    'i'
  );
  const currentDateItem = main
    .locator('[aria-current="date"]')
    .filter({ hasText: new RegExp(`\\b${labels.dayNumber}\\b`) })
    .first();
  const dateTextItem = main.getByText(datePattern).first();

  await expect(dateTextItem.or(currentDateItem).first()).toBeVisible();
  await expect(
    main.getByText(/\d+%|good\s+(?:morning|afternoon|evening)|welcome/i).first()
  ).toBeVisible();
}

export function getSectionHeading(page: Page, name?: string | RegExp): Locator {
  return page
    .getByRole('main')
    .getByRole('heading', name ? { name } : undefined)
    .first();
}

export function getActiveDialog(page: Page, name?: string | RegExp): Locator {
  return page.getByRole('dialog', name ? { name } : undefined).last();
}

export async function closeActiveDialog(page: Page): Promise<void> {
  const dialogs = page.getByRole('dialog');
  if ((await dialogs.count()) === 0) {
    return;
  }

  const active = dialogs.last();
  const closeButton = active
    .getByRole('button', { name: /^(close|cancel|dismiss|done)$/i })
    .first();

  if (await closeButton.isVisible().catch(() => false)) {
    await closeButton.click();
  } else {
    await page.keyboard.press('Escape');
  }

  await expect(dialogs).toHaveCount(0);
}

export function getStatusRegion(page: Page, text?: string | RegExp): Locator {
  const region = page.getByRole('status').or(page.getByRole('alert'));
  return text ? region.filter({ hasText: text }) : region;
}

export async function expectTapTargetSize(
  locator: Locator,
  minPx = 44
): Promise<void> {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  expect(box, 'Expected visible locator to have a bounding box').not.toBeNull();
  if (box !== null) {
    expect(
      box.width,
      `Expected tap target width >= ${minPx}px, got ${box.width}px`
    ).toBeGreaterThanOrEqual(minPx);
    expect(
      box.height,
      `Expected tap target height >= ${minPx}px, got ${box.height}px`
    ).toBeGreaterThanOrEqual(minPx);
  }
}

export function attachConsoleErrorGuard(page: Page): () => void {
  const pageErrors: string[] = [];
  const onPageError = (error: Error): void => {
    pageErrors.push(error.message);
  };
  page.on('pageerror', onPageError);

  return () => {
    page.off('pageerror', onPageError);
    expect(
      pageErrors,
      `Expected zero uncaught pageerror exceptions, got: ${pageErrors.join(' | ')}`
    ).toEqual([]);
  };
}
