import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  assertNoHorizontalOverflow,
  attachConsoleErrorGuard,
  formatDateLabels,
  getSectionHeading,
  getStoredState,
  gotoApp,
  navigateTo,
  type SectionName,
} from './helpers';

let assertNoErrors: (() => void) | undefined;

test.beforeEach(({ page }) => {
  assertNoErrors = attachConsoleErrorGuard(page);
});

test.afterEach(() => {
  assertNoErrors?.();
  assertNoErrors = undefined;
});

async function reloadOnSection(
  page: Page,
  section: Extract<SectionName, 'Sleep' | 'My Week'>,
  headingPattern: RegExp
): Promise<Locator> {
  await page.reload({ waitUntil: 'domcontentloaded' });
  const main = page.getByRole('main');
  await expect(main).toBeVisible();
  await expect(page.getByRole('navigation').first()).toBeVisible();

  const heading = getSectionHeading(page, headingPattern);
  if (!(await heading.isVisible().catch(() => false))) {
    await navigateTo(page, section);
  }
  await expect(getSectionHeading(page, headingPattern)).toBeVisible();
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

async function ensureExactTimesOpen(container: Locator): Promise<void> {
  const exactTimesBtn = container
    .getByRole('button', { name: /exact\s*times/i })
    .or(container.getByRole('tab', { name: /exact\s*times/i }))
    .first();
  if (await exactTimesBtn.isVisible().catch(() => false)) {
    const pressed = await exactTimesBtn.getAttribute('aria-pressed');
    const selected = await exactTimesBtn.getAttribute('aria-selected');
    const expanded = await exactTimesBtn.getAttribute('aria-expanded');
    const timeInputsVisible = await container
      .locator('input[type="time"]')
      .first()
      .isVisible()
      .catch(() => false);
    if (pressed !== 'true' && selected !== 'true' && expanded !== 'true' && !timeInputsVisible) {
      await exactTimesBtn.click();
    }
  }
}

async function isEventPlacedOnDay(
  main: Locator,
  page: Page,
  eventRegex: RegExp,
  dayShort: 'Mon' | 'Tue' | 'Wed',
  dayLong: 'Monday' | 'Tuesday' | 'Wednesday',
  timeRegex: RegExp
): Promise<boolean> {
  const dayRegex = new RegExp(`\\b(?:${dayShort}|${dayLong})\\b`, 'i');
  const otherDays = (['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const)
    .filter((d) => d !== dayShort)
    .map((d) => new RegExp(`\\b${d}\\b`, 'i'));

  const dayHeader = main
    .locator('th, [role="columnheader"], h2, h3, h4, p, span, div')
    .filter({
      hasText: new RegExp(
        `^(?:${dayShort}|${dayLong})(?:[\\s,]+(?:[A-Za-z]+\\s+)?\\d{1,2})?$`,
        'i'
      ),
    })
    .first();
  if (await dayHeader.isVisible().catch(() => false)) {
    const ancestors = dayHeader.locator('xpath=ancestor-or-self::*');
    const count = await ancestors.count();
    for (let i = count - 1; i >= 0; i -= 1) {
      const candidate = ancestors.nth(i);
      const tag = await candidate.evaluate((el) => el.tagName.toLowerCase());
      if (tag === 'main' || tag === 'body' || tag === 'html') {
        break;
      }
      const headerTexts = await candidate
        .locator('h1, h2, h3, h4, h5, h6, [role="heading"], th, [role="columnheader"]')
        .allInnerTexts()
        .catch(() => []);
      if (headerTexts.length > 0) {
        const containsOtherDay = otherDays.some((p) =>
          headerTexts.some((t) => p.test(t))
        );
        if (containsOtherDay) {
          break;
        }
      } else {
        const rawText = await candidate.innerText().catch(() => '');
        const containsOtherDay = otherDays.some((p) => p.test(rawText));
        if (containsOtherDay) {
          break;
        }
      }
      const hasEventInCol = (await candidate.getByText(eventRegex).count()) > 0;
      if (hasEventInCol) {
        const colText = await candidate.innerText().catch(() => '');
        const hasTime = timeRegex.test(colText);
        if (hasTime) {
          return true;
        }
      }
    }

    // Fallback for CSS grid headers separate from column bodies: check horizontal x alignment
    const headerBox = await dayHeader.boundingBox();
    const matchingEvents = main.getByText(eventRegex);
    const evCount = await matchingEvents.count();
    if (headerBox !== null) {
      const headerCenterX = headerBox.x + headerBox.width / 2;
      for (let i = 0; i < evCount; i += 1) {
        const ev = matchingEvents.nth(i);
        const isInButtonChip = await ev
          .evaluate((el) => {
            const btn = el.closest('button');
            if (!btn) return false;
            const txt = (btn.textContent ?? '').toLowerCase();
            return /\bevery\b|\btue\b|\bmon\b|\bwed\b/.test(txt) && !/:/.test(txt);
          })
          .catch(() => false);
        if (isInButtonChip) continue;
        const evBox = await ev.boundingBox();
        if (evBox !== null) {
          const evCenterX = evBox.x + evBox.width / 2;
          if (Math.abs(evCenterX - headerCenterX) <= Math.max(headerBox.width, 48)) {
            return true;
          }
        }
      }
    }
  }

  // Corroborate via localStorage state schema
  const state = await getStoredState(page);
  if (state !== null) {
    const targetDayIndex = dayShort === 'Mon' ? 1 : dayShort === 'Tue' ? 2 : 3;
    const stack: unknown[] = [state];
    while (stack.length > 0) {
      const node = stack.pop();
      if (Array.isArray(node)) {
        for (const item of node) stack.push(item);
      } else if (node !== null && typeof node === 'object') {
        const rec = node as Record<string, unknown>;
        const title = String(rec.title ?? rec.name ?? rec.label ?? '');
        if (eventRegex.test(title)) {
          const serialized = JSON.stringify(rec);
          const hasTime =
            timeRegex.test(serialized) ||
            (dayShort === 'Tue' ? /16:00|16\b/.test(serialized) : /0?8:00/.test(serialized));
          const dayField = String(rec.day ?? rec.weekday ?? rec.dayOfWeek ?? '');
          const daysList =
            rec.days ?? rec.recurrenceDays ?? rec.daysOfWeek ?? rec.weekdays ?? rec.repeatDays;
          const daysField = Array.isArray(daysList) ? daysList.map(String).join(' ') : '';
          const dateField = typeof rec.date === 'string' ? rec.date : typeof rec.startDate === 'string' ? rec.startDate : '';
          let dateMatchesDay = false;
          if (/^\d{4}-\d{2}-\d{2}/.test(dateField)) {
            const parsed = new Date(`${dateField.slice(0, 10)}T12:00:00`);
            if (!Number.isNaN(parsed.getTime()) && parsed.getDay() === targetDayIndex) {
              dateMatchesDay = true;
            }
          }
          if (
            hasTime &&
            (dayRegex.test(dayField) ||
              dayRegex.test(daysField) ||
              dayField === String(targetDayIndex) ||
              dateMatchesDay)
          ) {
            return true;
          }
        }
        for (const val of Object.values(rec)) {
          if (val !== null && typeof val === 'object') {
            stack.push(val);
          }
        }
      }
    }
  }

  return false;
}

async function readSleepHours(main: Locator): Promise<number> {
  const slider = main.getByRole('slider').first();
  if (await slider.isVisible().catch(() => false)) {
    const valNow = await slider.getAttribute('aria-valuenow');
    if (valNow !== null && /^\d+(?:\.\d+)?$/.test(valNow.trim())) {
      return Number.parseFloat(valNow.trim());
    }
    const valText = (await slider.getAttribute('aria-valuetext')) ?? '';
    const vtMatch = valText.match(/(\d+(?:\.\d+)?)/);
    if (vtMatch) {
      return Number.parseFloat(vtMatch[1]);
    }
  }

  const ariaHours = main.locator('[aria-label*="hour" i], [aria-label*="h" i]').first();
  if ((await ariaHours.count()) > 0) {
    const label = (await ariaHours.getAttribute('aria-label')) ?? '';
    const m = label.match(/(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?/i);
    if (m) {
      return Number.parseFloat(m[1]);
    }
  }

  const text = await main.innerText();
  const hmMatch = text.match(/\b(\d+)\s*h\s*(\d{1,2})\s*m\b/i);
  if (hmMatch) {
    return Number.parseInt(hmMatch[1], 10) + Number.parseInt(hmMatch[2], 10) / 60;
  }
  const match = text.match(/\b(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?\b/i);
  if (!match) {
    throw new Error(`Could not parse sleep hours from "${text}"`);
  }
  return Number.parseFloat(match[1]);
}

async function readActiveSleepRating(main: Locator): Promise<string> {
  const slider = main.getByRole('slider').first();
  const valText = ((await slider.getAttribute('aria-valuetext').catch(() => '')) ?? '').trim();
  const vtMatch = valText.match(/\b(poor|fair|good|great)\b/i);
  if (vtMatch) {
    return vtMatch[1].toLowerCase();
  }

  const statusRating = main
    .locator(
      '[aria-current]:not([aria-current="false"]), [aria-pressed="true"], [aria-selected="true"], [data-active="true"]'
    )
    .filter({ hasText: /\b(poor|fair|good|great)\b/i })
    .first();
  if ((await statusRating.count()) > 0) {
    const txt = await statusRating.innerText();
    const matches = txt.match(/\b(poor|fair|good|great)\b/gi) ?? [];
    if (matches.length === 1) {
      return matches[0].toLowerCase();
    }
  }

  const summary = await main.evaluate((root) => {
    const ratingWord = /\b(poor|fair|good|great)\b/i;
    const allElements = Array.from(
      root.querySelectorAll('button, span, p, div, strong, label')
    );
    const exactMatches = allElements.filter((el) =>
      /^(poor|fair|good|great)$/i.test((el.textContent ?? '').trim())
    );
    const highlightedExact = exactMatches.find((el) => {
      const ariaCurrent = el.getAttribute('aria-current');
      const aria =
        (ariaCurrent !== null && ariaCurrent !== 'false') ||
        el.getAttribute('aria-pressed') === 'true' ||
        el.getAttribute('aria-selected') === 'true' ||
        el.getAttribute('data-active') === 'true';
      const cs = window.getComputedStyle(el);
      const opacity = Number.parseFloat(cs.opacity || '1');
      const fontWeight = Number.parseInt(cs.fontWeight || '400', 10);
      const hasHighlightBg =
        cs.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
        cs.backgroundColor !== 'transparent';
      return aria || (opacity >= 0.9 && (fontWeight >= 600 || hasHighlightBg));
    });
    if (highlightedExact) {
      return (highlightedExact.textContent ?? '').trim().toLowerCase();
    }

    const singleBadge = allElements.find((el) => {
      const txt = (el.textContent ?? '').trim();
      if (txt.length === 0 || txt.length > 32) return false;
      const matches = txt.match(/\b(poor|fair|good|great)\b/gi) ?? [];
      return matches.length === 1 && el.children.length <= 1 && ratingWord.test(txt);
    });
    if (singleBadge) {
      const m = (singleBadge.textContent ?? '').match(ratingWord);
      return m ? m[1].toLowerCase() : '';
    }
    return '';
  });

  return summary;
}

test.describe('F5: Sleep Schedule (Tier 1)', () => {
  test('F5-T1-01: Sleep dial displays Poor, Fair, Good, Great labels, dot-matrix hours, and 7-9h goal selector', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Sleep');

    const main = page.getByRole('main');
    await expect(getSectionHeading(page, /sleep/i)).toBeVisible();

    for (const label of ['Poor', 'Fair', 'Good', 'Great']) {
      await expect(main.getByText(new RegExp(`\\b${label}\\b`, 'i')).first()).toBeVisible();
    }

    await expect(
      main
        .getByText(/\b\d+(?:\.\d+)?\s*h(?:ours?|rs?)?\b/i)
        .or(main.getByLabel(/\d+(?:\.\d+)?\s*h/i))
        .first()
    ).toBeAttached();

    const goalArea = main.getByText(/goal/i).first();
    await expect(goalArea).toBeVisible();

    const labelledGoalControl = main
      .getByLabel(/goal/i)
      .or(main.getByRole('slider', { name: /goal/i }))
      .or(main.getByRole('spinbutton', { name: /goal/i }))
      .or(main.getByRole('combobox', { name: /goal/i }))
      .or(main.getByRole('button', { name: /\b[789](?:\.0|\.5)?\s*h\b/i }))
      .or(main.getByRole('radio', { name: /\b[789](?:\.0|\.5)?\s*h\b/i }));

    let goalControlCount = await labelledGoalControl.count();
    if (goalControlCount === 0) {
      const goalAncestors = goalArea.locator('xpath=ancestor::*');
      const ancCount = await goalAncestors.count();
      for (let i = ancCount - 1; i >= 0; i -= 1) {
        const cand = goalAncestors.nth(i);
        const tag = await cand.evaluate((el) => el.tagName.toLowerCase());
        if (tag === 'main' || tag === 'body' || tag === 'html') {
          break;
        }
        const candText = await cand.innerText().catch(() => '');
        if (/\bpoor\b/i.test(candText) && /\bgreat\b/i.test(candText)) {
          break;
        }
        const scopedCount = await cand
          .getByRole('slider')
          .or(cand.getByRole('spinbutton'))
          .or(cand.getByRole('combobox'))
          .or(cand.getByRole('button', { name: /\b[789](?:\.0|\.5)?\s*h\b|\+|-/i }))
          .count();
        if (scopedCount > 0) {
          goalControlCount = scopedCount;
          break;
        }
      }
    }
    expect(goalControlCount).toBeGreaterThanOrEqual(1);

    await assertNoHorizontalOverflow(page);
  });

  test('F5-T1-02: adjusting sleep dial handle updates dot-matrix hours and quality rating', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Sleep');

    const main = page.getByRole('main');
    const slider = main.getByRole('slider').first();
    await expect(slider).toBeVisible();
    await slider.scrollIntoViewIfNeeded();
    await slider.focus();

    await slider.press('Home');
    for (let i = 0; i < 6; i += 1) {
      await slider.press('ArrowLeft');
    }
    const lowHours = await readSleepHours(main);
    const lowRating = await readActiveSleepRating(main);

    await slider.press('End');
    for (let i = 0; i < 6; i += 1) {
      await slider.press('ArrowRight');
    }
    const highHours = await readSleepHours(main);
    const highRating = await readActiveSleepRating(main);

    expect(highHours).toBeGreaterThan(lowHours);
    expect(lowRating.length).toBeGreaterThan(0);
    expect(highRating.length).toBeGreaterThan(0);
    expect(highRating).not.toBe(lowRating);
    expect(['good', 'great']).toContain(highRating);

    await assertNoHorizontalOverflow(page);
  });

  test('F5-T1-03: bedtime and wake-time settings update calculated sleep duration and persist', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Sleep');

    const main = page.getByRole('main');
    await ensureExactTimesOpen(main);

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

    await bedtimeInput.fill('23:00');
    await waketimeInput.fill('07:30');

    await expect
      .poll(async () => {
        const text = await main.innerText();
        if (/8\.5\s*h|8\s*h\s*30\s*m/i.test(text)) {
          return 8.5;
        }
        return readSleepHours(main);
      })
      .toBe(8.5);

    const reloadedMain = await reloadOnSection(page, 'Sleep', /sleep/i);
    await ensureExactTimesOpen(reloadedMain);
    const reloadedBedtime = reloadedMain
      .getByLabel(/bed\s*time/i)
      .or(reloadedMain.locator('input[type="time"]').first())
      .first();
    const reloadedWaketime = reloadedMain
      .getByLabel(/wake\s*(?:up\s*)?time/i)
      .or(reloadedMain.locator('input[type="time"]').nth(1))
      .first();

    await expect(reloadedBedtime).toHaveValue('23:00');
    await expect(reloadedWaketime).toHaveValue('07:30');
    await expect
      .poll(async () => {
        const text = await reloadedMain.innerText();
        if (/8\.5\s*h|8\s*h\s*30\s*m/i.test(text)) {
          return 8.5;
        }
        return readSleepHours(reloadedMain);
      })
      .toBe(8.5);

    await assertNoHorizontalOverflow(page);
  });

  test('F5-T1-04: wind-down checklist toggles items complete and expands/collapses Done group', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Sleep');

    const main = page.getByRole('main');
    const windDownCard = await findCardByHeading(main, /wind[\s-]*down/i);
    await expect(windDownCard).toBeVisible();

    const unchecked = windDownCard.getByRole('checkbox', { checked: false }).first();
    await expect(unchecked).toBeVisible();
    const checkedBefore = await windDownCard.getByRole('checkbox', { checked: true }).count();
    await unchecked.click();

    const doneToggle = windDownCard
      .getByRole('button', { name: /\bdone\b|\bcompleted\b/i })
      .first();
    await expect(doneToggle).toBeVisible();

    const initialExpanded = await doneToggle.getAttribute('aria-expanded');
    await doneToggle.click();

    if (initialExpanded !== null) {
      const afterFirstClick = await doneToggle.getAttribute('aria-expanded');
      expect(afterFirstClick).not.toBe(initialExpanded);
      await doneToggle.click();
      expect(await doneToggle.getAttribute('aria-expanded')).toBe(initialExpanded);
    } else {
      const checkedAfter = await windDownCard
        .getByRole('checkbox', { checked: true })
        .count();
      expect(checkedAfter).toBeGreaterThanOrEqual(checkedBefore);
      await doneToggle.click();
    }

    await assertNoHorizontalOverflow(page);
  });

  test('F5-T1-05: logging a sleep entry updates sleep log list, weekly chart, and consistency score', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Sleep');

    const main = page.getByRole('main');
    const chartSection = await findCardByHeading(main, /weekly|sleep\s*chart|trend|history/i);
    const chartVisual = chartSection
      .locator('svg, [role="img"], [aria-label*="chart" i]')
      .or(main.locator('svg[role="img"], [aria-label*="chart" i]'))
      .first();
    await expect(chartVisual).toBeVisible();

    await expect(main.getByText(/consistency/i).first()).toBeVisible();
    await expect(main.getByText(/\b\d{1,3}\s*%/).first()).toBeVisible();

    const slider = main.getByRole('slider').first();
    if (await slider.isVisible().catch(() => false)) {
      await slider.focus();
      await slider.press('End');
      await slider.press('ArrowLeft');
    }
    const targetHours = await readSleepHours(main);

    const beforeStateJson = JSON.stringify(await getStoredState(page));
    const logBtn = main
      .getByRole('button', { name: /log\s*sleep|save\s*(?:sleep|entry|tonight)/i })
      .first();
    await expect(logBtn).toBeVisible();
    await logBtn.click();

    await expect
      .poll(async () => JSON.stringify(await getStoredState(page)))
      .not.toBe(beforeStateJson);

    const logCard = await findCardByHeading(main, /sleep\s*log|recent\s*logs?|history/i);
    const escapedTargetHours = String(targetHours).replace(/\./g, '\\.');
    const wholeH = Math.floor(targetHours);
    const mins = Math.round((targetHours - wholeH) * 60);
    const durationPattern =
      mins > 0
        ? `(?:${escapedTargetHours}(?:\\.0)?\\s*h|${wholeH}\\s*h\\s*${mins}\\s*m)`
        : `(?:${escapedTargetHours}(?:\\.0)?\\s*h|${wholeH}\\s*h\\s*0{1,2}\\s*m)`;
    const durationRegex = new RegExp(durationPattern, 'i');
    await expect(
      logCard
        .getByText(durationRegex)
        .or(main.getByText(durationRegex))
        .first()
    ).toBeVisible();

    const chartBox = await chartVisual.boundingBox();
    expect(chartBox).not.toBeNull();
    if (chartBox !== null) {
      expect(chartBox.width).toBeGreaterThan(0);
      expect(chartBox.height).toBeGreaterThan(0);
    }

    const mainText = await main.innerText();
    expect(mainText).not.toMatch(/\b(NaN|undefined)\b/);

    await reloadOnSection(page, 'Sleep', /sleep/i);
    expect(JSON.stringify(await getStoredState(page))).not.toBe(beforeStateJson);
    await assertNoHorizontalOverflow(page);
  });
});

test.describe('F6: My Week & Quick-Add NLP (Tier 1)', () => {
  test('F6-T1-01: My Week defaults to Week view with color-coded event blocks and current-time line', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'My Week');

    const main = page.getByRole('main');
    await expect(getSectionHeading(page, /my\s*week|week/i)).toBeVisible();

    const weekToggle = main
      .getByRole('button', { name: /^week$/i })
      .or(main.getByRole('tab', { name: /^week$/i }))
      .first();
    await expect(weekToggle).toBeVisible();

    const pressed = await weekToggle.getAttribute('aria-pressed');
    const selected = await weekToggle.getAttribute('aria-selected');
    expect(pressed === 'true' || selected === 'true').toBe(true);

    for (const day of ['Mon', 'Tue', 'Wed']) {
      await expect(main.getByText(new RegExp(`\\b${day}\\b`, 'i')).first()).toBeVisible();
    }

    const nowIndicator = main
      .getByLabel(/current\s*time|now/i)
      .or(main.getByText(/^now$/i))
      .or(main.getByRole('separator', { name: /current\s*time|now/i }))
      .first();
    const hasAccessibleNow = await nowIndicator.isVisible().catch(() => false);

    if (!hasAccessibleNow) {
      const hasVisualTimeLine = await main.evaluate((root) => {
        const els = Array.from(root.querySelectorAll('div, hr, span'));
        return els.some((el) => {
          const rect = el.getBoundingClientRect();
          const cs = window.getComputedStyle(el);
          const hasBg =
            cs.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
            cs.backgroundColor !== 'transparent';
          const hasBorder = Number.parseFloat(cs.borderTopWidth || '0') > 0;
          return rect.width >= 24 && rect.height > 0 && rect.height <= 4 && (hasBg || hasBorder);
        });
      });
      expect(hasVisualTimeLine).toBe(true);
    }

    await assertNoHorizontalOverflow(page);
  });

  test('F6-T1-02: Week and Month pill toggle switches cleanly between Week and Month calendars', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'My Week');

    const main = page.getByRole('main');
    const weekBtn = main
      .getByRole('button', { name: /^week$/i })
      .or(main.getByRole('tab', { name: /^week$/i }))
      .first();
    const monthBtn = main
      .getByRole('button', { name: /^month$/i })
      .or(main.getByRole('tab', { name: /^month$/i }))
      .first();

    await expect(weekBtn).toBeVisible();
    await expect(monthBtn).toBeVisible();

    await monthBtn.click();
    await expect
      .poll(async () => {
        const pressed = await monthBtn.getAttribute('aria-pressed');
        const selected = await monthBtn.getAttribute('aria-selected');
        return pressed === 'true' || selected === 'true';
      })
      .toBe(true);

    const monthLong = formatDateLabels(new Date()).monthLong;
    await expect(main.getByText(new RegExp(monthLong, 'i')).first()).toBeVisible();
    await expect(main.getByText(/^28$/).first()).toBeVisible();

    await weekBtn.click();
    await expect
      .poll(async () => {
        const pressed = await weekBtn.getAttribute('aria-pressed');
        const selected = await weekBtn.getAttribute('aria-selected');
        return pressed === 'true' || selected === 'true';
      })
      .toBe(true);

    await assertNoHorizontalOverflow(page);
  });

  test('F6-T1-03: quick-add parses single event "dentist Tue 4pm" onto Tuesday at 4:00 PM', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'My Week');

    const main = page.getByRole('main');
    const quickInput = main
      .getByPlaceholder(/quick\s*add|dentist|pilates|add\s*event/i)
      .or(main.getByLabel(/quick\s*add|add\s*event/i))
      .first();
    await expect(quickInput).toBeVisible();
    await quickInput.fill('dentist Tue 4pm');

    const addBtn = quickInput
      .locator('xpath=ancestor::*[self::form or .//button][1]')
      .getByRole('button', { name: /add|schedule|save|\+/i })
      .first();
    if (await addBtn.isVisible().catch(() => false)) {
      await addBtn.click();
    } else {
      await quickInput.press('Enter');
    }

    const eventEl = main.getByText(/dentist/i).first();
    await expect(eventEl).toBeVisible();

    const stateJson = JSON.stringify(await getStoredState(page));
    expect(stateJson.toLowerCase()).toContain('dentist');
    await expect
      .poll(() =>
        isEventPlacedOnDay(
          main,
          page,
          /dentist/i,
          'Tue',
          'Tuesday',
          /4:00|4\s*pm|16:00/i
        )
      )
      .toBe(true);

    const reloadedMain = await reloadOnSection(page, 'My Week', /my\s*week|week/i);
    await expect(reloadedMain.getByText(/dentist/i).first()).toBeVisible();
    await expect
      .poll(() =>
        isEventPlacedOnDay(
          reloadedMain,
          page,
          /dentist/i,
          'Tue',
          'Tuesday',
          /4:00|4\s*pm|16:00/i
        )
      )
      .toBe(true);

    await assertNoHorizontalOverflow(page);
  });

  test('F6-T1-04: quick-add parses recurring event "pilates every Mon Wed 8am" onto Mon and Wed at 8:00 AM', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'My Week');

    const main = page.getByRole('main');
    const quickInput = main
      .getByPlaceholder(/quick\s*add|dentist|pilates|add\s*event/i)
      .or(main.getByLabel(/quick\s*add|add\s*event/i))
      .first();
    await expect(quickInput).toBeVisible();
    await quickInput.fill('pilates every Mon Wed 8am');

    const addBtn = quickInput
      .locator('xpath=ancestor::*[self::form or .//button][1]')
      .getByRole('button', { name: /add|schedule|save|\+/i })
      .first();
    if (await addBtn.isVisible().catch(() => false)) {
      await addBtn.click();
    } else {
      await quickInput.press('Enter');
    }

    await expect
      .poll(() => main.getByText(/pilates/i).count())
      .toBeGreaterThanOrEqual(2);

    const stateJson = JSON.stringify(await getStoredState(page)).toLowerCase();
    expect(stateJson).toContain('pilates');
    await expect
      .poll(() =>
        isEventPlacedOnDay(main, page, /pilates/i, 'Mon', 'Monday', /8:00|8\s*am|08:00/i)
      )
      .toBe(true);
    await expect
      .poll(() =>
        isEventPlacedOnDay(main, page, /pilates/i, 'Wed', 'Wednesday', /8:00|8\s*am|08:00/i)
      )
      .toBe(true);

    const reloadedMain = await reloadOnSection(page, 'My Week', /my\s*week|week/i);
    await expect
      .poll(() => reloadedMain.getByText(/pilates/i).count())
      .toBeGreaterThanOrEqual(2);
    await expect
      .poll(() =>
        isEventPlacedOnDay(
          reloadedMain,
          page,
          /pilates/i,
          'Mon',
          'Monday',
          /8:00|8\s*am|08:00/i
        )
      )
      .toBe(true);
    await expect
      .poll(() =>
        isEventPlacedOnDay(
          reloadedMain,
          page,
          /pilates/i,
          'Wed',
          'Wednesday',
          /8:00|8\s*am|08:00/i
        )
      )
      .toBe(true);

    await assertNoHorizontalOverflow(page);
  });

  test('F6-T1-05: suggestion chips populate/add events and category filters narrow calendar events', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'My Week');

    const main = page.getByRole('main');
    const quickInput = main
      .getByPlaceholder(/quick\s*add|dentist|pilates|add\s*event/i)
      .or(main.getByLabel(/quick\s*add|add\s*event/i))
      .first();
    await expect(quickInput).toBeVisible();

    const submitQuickInput = async (text: string): Promise<void> => {
      await quickInput.fill(text);
      const addBtn = quickInput
        .locator('xpath=ancestor::*[self::form or .//button][1]')
        .getByRole('button', { name: /add|schedule|save|\+/i })
        .first();
      if (await addBtn.isVisible().catch(() => false)) {
        await addBtn.click();
      } else {
        await quickInput.press('Enter');
      }
    };

    const chip = main
      .getByRole('button', { name: /dentist|pilates|study|gym|deep\s*work|call|yoga|coffee/i })
      .first();
    await expect(chip).toBeVisible();
    const chipLabel = (await chip.innerText()).trim();
    const keyword =
      chipLabel
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .trim()
        .split(/\s+/)
        .find((w) => w.length >= 3) ?? '';
    expect(keyword.length).toBeGreaterThan(0);

    const keywordRegex = new RegExp(keyword, 'i');
    const beforeKeywordCount = await main.getByText(keywordRegex).count();
    const beforeStateJson = JSON.stringify(await getStoredState(page));

    await chip.click();
    const inputVal = (await quickInput.inputValue()).trim();
    if (inputVal.length > 0) {
      const addBtn = quickInput
        .locator('xpath=ancestor::*[self::form or .//button][1]')
        .getByRole('button', { name: /add|schedule|save|\+/i })
        .first();
      if (await addBtn.isVisible().catch(() => false)) {
        await addBtn.click();
      } else {
        await quickInput.press('Enter');
      }
    }

    await expect
      .poll(() => main.getByText(keywordRegex).count())
      .toBeGreaterThan(beforeKeywordCount);
    await expect
      .poll(async () => JSON.stringify(await getStoredState(page)))
      .not.toBe(beforeStateJson);

    const distinctEvents = [
      { input: 'Linear Algebra Study Thu 2pm', title: 'Linear Algebra Study' },
      { input: 'Dental Checkup Fri 3pm', title: 'Dental Checkup' },
      { input: 'Cardio Workout Sat 9am', title: 'Cardio Workout' },
      { input: 'Project Standup Mon 10am', title: 'Project Standup' },
    ];
    for (const ev of distinctEvents) {
      await submitQuickInput(ev.input);
      await expect(main.getByText(ev.title).first()).toBeVisible();
    }

    const allFilterBtn = main.getByRole('button', { name: /^all$/i }).first();
    await expect(allFilterBtn).toBeVisible();
    await allFilterBtn.click();

    const filterButtons = allFilterBtn.locator('xpath=..').getByRole('button');
    const filterCount = await filterButtons.count();
    expect(filterCount).toBeGreaterThanOrEqual(2);

    let narrowedTitle: string | null = null;
    for (let i = 0; i < filterCount; i += 1) {
      const btn = filterButtons.nth(i);
      const label = (await btn.innerText().catch(() => '')).trim();
      if (/^all$/i.test(label)) continue;
      await btn.click();

      const visibility = await Promise.all(
        distinctEvents.map(async (ev) => ({
          title: ev.title,
          count: await main.getByText(ev.title).count(),
        }))
      );
      const hidden = visibility.find((v) => v.count === 0);
      const visible = visibility.find((v) => v.count > 0);
      if (hidden && visible) {
        narrowedTitle = hidden.title;
        await expect(main.getByText(hidden.title)).toHaveCount(0);
        await expect(main.getByText(visible.title).first()).toBeVisible();
        break;
      }
    }
    expect(
      narrowedTitle,
      'Expected a category filter button to hide at least one non-matching event'
    ).not.toBeNull();

    await allFilterBtn.click();
    if (narrowedTitle !== null) {
      await expect(main.getByText(narrowedTitle).first()).toBeVisible();
    }

    await assertNoHorizontalOverflow(page);
  });
});
