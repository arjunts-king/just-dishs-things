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

async function reloadAndEnsureSection(
  page: Page,
  section: Extract<SectionName, 'Habits' | 'Study' | 'Goals'>,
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

async function waitForDialogVisible(dialog: Locator, timeout = 1_500): Promise<boolean> {
  return dialog
    .waitFor({ state: 'visible', timeout })
    .then(() => true)
    .catch(() => false);
}

async function getFormScope(page: Page): Promise<Locator> {
  const dialog = page.getByRole('dialog').last();
  if (await waitForDialogVisible(dialog)) {
    return dialog;
  }
  return page.getByRole('main');
}

async function acceptAnyDeleteConfirm(page: Page, trigger: Locator): Promise<void> {
  const onNativeDialog = (d: { accept: () => Promise<void> }): void => {
    void d.accept();
  };
  page.once('dialog', onNativeDialog);
  await trigger.click();
  page.off('dialog', onNativeDialog);

  const confirmDialog = page
    .getByRole('dialog')
    .or(page.getByRole('alertdialog'))
    .last();
  if (await waitForDialogVisible(confirmDialog)) {
    const confirmBtn = confirmDialog
      .getByRole('button', { name: /^(confirm|delete|remove|yes|ok)$/i })
      .first();
    if (await waitForDialogVisible(confirmBtn, 1_000)) {
      await confirmBtn.click();
      await expect(confirmDialog).toBeHidden();
    }
  }
}

async function findSectionByHeading(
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

async function findCardContainingText(
  main: Locator,
  targetText: string | RegExp
): Promise<Locator> {
  const anchor = main.getByText(targetText).first();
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
    const headingCount = await candidate
      .locator('h1, h2, h3, h4, [role="heading"]')
      .count();
    if (headingCount > 1) {
      break;
    }
    chosen = candidate;
    if (tag === 'article' || tag === 'section' || tag === 'li') {
      break;
    }
  }

  return chosen;
}

test.describe('F7: Habit Tracker (Tier 1)', () => {
  test('F7-T1-01: Habits view displays preloaded habits, Habit of the week highlight, monthly heatmap, and collectible medals carousel', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Habits');

    const main = page.getByRole('main');
    await expect(getSectionHeading(page, /habits/i)).toBeVisible();

    const habitControls = main
      .getByRole('checkbox')
      .or(main.getByRole('button', { name: /check|complete|done|log|mark|toggle/i }));
    await expect.poll(() => habitControls.count()).toBeGreaterThanOrEqual(1);

    await expect(main.getByText(/habit\s+of\s+the\s+week/i).first()).toBeVisible();
    await expect(
      main
        .getByText(/heatmap|monthly/i)
        .or(main.getByRole('grid'))
        .or(main.locator('[aria-label*="heatmap" i]'))
        .first()
    ).toBeVisible();
    await expect(main.getByText(/medals?|collectibles?/i).first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('F7-T1-02: Create a new habit with custom name, icon, color, and target days; verify it appears and persists', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Habits');

    const main = page.getByRole('main');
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
    await nameInput.fill('Morning Breathwork 2027');

    const iconGroup = scope
      .getByRole('radiogroup', { name: /icon/i })
      .or(scope.getByRole('group', { name: /icon/i }))
      .first();
    if (await iconGroup.isVisible().catch(() => false)) {
      const iconOptions = iconGroup.getByRole('button').or(iconGroup.getByRole('radio'));
      const count = await iconOptions.count();
      if (count > 1) {
        await iconOptions.nth(1).click();
      } else if (count === 1) {
        await iconOptions.first().click();
      }
    }

    const colorGroup = scope
      .getByRole('radiogroup', { name: /color/i })
      .or(scope.getByRole('group', { name: /color/i }))
      .first();
    if (await colorGroup.isVisible().catch(() => false)) {
      const colorOptions = colorGroup
        .getByRole('button')
        .or(colorGroup.getByRole('radio'));
      const count = await colorOptions.count();
      if (count > 1) {
        await colorOptions.nth(1).click();
      } else if (count === 1) {
        await colorOptions.first().click();
      }
    }

    const targetInput = scope
      .getByLabel(/target|days/i)
      .or(scope.getByRole('spinbutton'))
      .first();
    if (await targetInput.isVisible().catch(() => false)) {
      await targetInput.fill('5');
    } else {
      const presetFive = scope.getByRole('button', { name: /^5(?:\s*days?)?$/i }).first();
      if (await presetFive.isVisible().catch(() => false)) {
        await presetFive.click();
      }
    }

    const submitBtn = scope
      .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+habit)?$/i })
      .first();
    await expect(submitBtn).toBeVisible();
    await submitBtn.click();

    await expect(main.getByText('Morning Breathwork 2027').first()).toBeVisible();
    expect(JSON.stringify(await getStoredState(page))).toContain('Morning Breathwork 2027');

    const reloadedMain = await reloadAndEnsureSection(page, 'Habits', /habits/i);
    await expect(reloadedMain.getByText('Morning Breathwork 2027').first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('F7-T1-03: One-tap check-off toggles today completion, updates streak count, and updates monthly heatmap', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Habits');

    const main = page.getByRole('main');
    const beforeStateJson = JSON.stringify(await getStoredState(page));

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

    const extractStreak = async (card: Locator): Promise<number> => {
      const text = await card.innerText();
      const m =
        text.match(/(\d+)\s*(?:day|days|d)?\s*streak/i) ??
        text.match(/streak[:\s]*(\d+)/i) ??
        text.match(/\b(\d+)\s*d\b/i);
      return m ? Number.parseInt(m[1], 10) : 0;
    };

    const beforeStreak = await extractStreak(habitCard);
    const checkControl = habitCard
      .getByRole('checkbox')
      .or(
        habitCard.getByRole('button', {
          name: /check|complete|done|toggle|log|mark/i,
        })
      )
      .first();
    const beforePressed = await checkControl.getAttribute('aria-pressed');
    const beforeChecked = await checkControl.getAttribute('aria-checked');
    const beforeLabel = (await checkControl.innerText().catch(() => '')).trim();

    const gridOrLabel = main
      .getByRole('grid')
      .or(main.locator('[aria-label*="heatmap" i]'))
      .first();
    const heatmapArea =
      (await gridOrLabel.count()) > 0
        ? gridOrLabel
        : await findSectionByHeading(main, /heatmap|monthly/i);
    await expect(heatmapArea).toBeVisible();

    const readHeatmapSnapshot = async (): Promise<string> =>
      heatmapArea.evaluate((el) => {
        const cells = Array.from(
          el.querySelectorAll(
            '[role="gridcell"], button, td, [aria-label], rect, div[title], span[title]'
          )
        );
        return cells
          .map((c) => {
            const cs = window.getComputedStyle(c);
            return [
              c.getAttribute('aria-pressed') ?? '',
              c.getAttribute('aria-checked') ?? '',
              c.getAttribute('aria-selected') ?? '',
              c.getAttribute('aria-label') ?? '',
              c.getAttribute('data-level') ?? '',
              c.getAttribute('data-completed') ?? '',
              c.getAttribute('fill') ?? '',
              cs.backgroundColor,
              cs.opacity,
            ].join(':');
          })
          .join('|');
      });

    const beforeHeatmapSnapshot = await readHeatmapSnapshot();
    const todayIso = formatDateLabels(new Date()).isoDate;
    const countTodayMatches = (json: string): number => json.split(todayIso).length - 1;
    const beforeTodayIsoCount = countTodayMatches(beforeStateJson);

    await checkControl.click();

    await expect
      .poll(async () => JSON.stringify(await getStoredState(page)))
      .not.toBe(beforeStateJson);

    const afterPressed = await checkControl.getAttribute('aria-pressed');
    const afterChecked = await checkControl.getAttribute('aria-checked');
    const afterLabel = (await checkControl.innerText().catch(() => '')).trim();

    expect(
      afterPressed !== beforePressed ||
        afterChecked !== beforeChecked ||
        afterLabel !== beforeLabel
    ).toBe(true);

    await expect.poll(() => extractStreak(habitCard)).not.toBe(beforeStreak);

    await expect
      .poll(async () => {
        const afterHeatmapSnapshot = await readHeatmapSnapshot();
        const afterStateJson = JSON.stringify(await getStoredState(page));
        const afterTodayIsoCount = countTodayMatches(afterStateJson);
        return (
          afterHeatmapSnapshot !== beforeHeatmapSnapshot ||
          afterTodayIsoCount !== beforeTodayIsoCount
        );
      })
      .toBe(true);

    await reloadAndEnsureSection(page, 'Habits', /habits/i);
    const afterReloadState = JSON.stringify(await getStoredState(page));
    expect(afterReloadState).not.toBe(beforeStateJson);

    await assertNoHorizontalOverflow(page);
  });

  test('F7-T1-04: Edit and delete an existing habit; verify changes persist on reload', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Habits');

    const main = page.getByRole('main');
    const editBtn = main.getByRole('button', { name: /edit/i }).first();
    await expect(editBtn).toBeVisible();
    await editBtn.click();

    const scope = await getFormScope(page);
    const nameInput = scope
      .getByLabel(/name|title|habit/i)
      .or(scope.getByPlaceholder(/habit|name|title/i))
      .first();
    await expect(nameInput).toBeVisible();
    await nameInput.fill('Edited Evening Stretch');

    const saveBtn = scope
      .getByRole('button', { name: /^(?:save|update|done)(?:\s+habit)?$/i })
      .first();
    await saveBtn.click();

    await expect(main.getByText('Edited Evening Stretch').first()).toBeVisible();

    const reloadedMain = await reloadAndEnsureSection(page, 'Habits', /habits/i);
    await expect(reloadedMain.getByText('Edited Evening Stretch').first()).toBeVisible();
    expect(JSON.stringify(await getStoredState(page))).toContain('Edited Evening Stretch');

    const editedCard = reloadedMain
      .locator('article, section, li, div')
      .filter({ hasText: 'Edited Evening Stretch' })
      .filter({ has: reloadedMain.getByRole('button', { name: /delete|remove/i }) })
      .last();
    const deleteBtn = editedCard.getByRole('button', { name: /delete|remove/i }).first();
    await expect(deleteBtn).toBeVisible();
    await acceptAnyDeleteConfirm(page, deleteBtn);

    await expect(reloadedMain.getByText('Edited Evening Stretch')).toHaveCount(0);
    expect(JSON.stringify(await getStoredState(page))).not.toContain(
      'Edited Evening Stretch'
    );

    const finalMain = await reloadAndEnsureSection(page, 'Habits', /habits/i);
    await expect(finalMain.getByText('Edited Evening Stretch')).toHaveCount(0);

    await assertNoHorizontalOverflow(page);
  });

  test('F7-T1-05: Collectible medals carousel supports navigation via arrows/drag/keyboard', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Habits');

    const main = page.getByRole('main');
    const medalsSection = await findSectionByHeading(main, /collectible\s*medals?|medals?/i);
    await expect(medalsSection).toBeVisible();
    await medalsSection.scrollIntoViewIfNeeded();

    const nextBtn = medalsSection
      .getByRole('button', { name: /next|forward|›|>/i })
      .first();
    const prevBtn = medalsSection
      .getByRole('button', { name: /prev|previous|back|‹|</i })
      .first();

    const hasNext = await nextBtn.isVisible().catch(() => false);
    const hasPrev = await prevBtn.isVisible().catch(() => false);
    const isScrollable = await medalsSection.evaluate((root) =>
      [root, ...Array.from(root.querySelectorAll('*'))].some(
        (el) => el.scrollWidth > el.clientWidth + 2
      )
    );
    const slideBtnCount = await medalsSection.getByRole('button').count();
    expect(
      hasNext || hasPrev || isScrollable || slideBtnCount >= 2,
      'Expected medals carousel to expose arrow controls, scrollable track, or slide controls'
    ).toBe(true);

    const readCarouselState = async (): Promise<string> =>
      medalsSection.evaluate((root) => {
        const all = [root, ...Array.from(root.querySelectorAll('*'))];
        const scrollables = all
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((el) => Math.round(el.scrollLeft));
        const transforms = all
          .map((el) => window.getComputedStyle(el).transform)
          .filter((t) => t !== 'none');
        const activeAttrs = all
          .map((el) =>
            [
              el.getAttribute('aria-current') ?? '',
              el.getAttribute('aria-pressed') ?? '',
              el.getAttribute('aria-selected') ?? '',
              el.getAttribute('data-active') ?? '',
              el.getAttribute('disabled') ?? '',
              el.getAttribute('aria-disabled') ?? '',
            ].join(':')
          )
          .filter((s) => s !== ':::::');
        const childPositions = Array.from(root.querySelectorAll('button, article, li, [role="group"]'))
          .slice(0, 12)
          .map((el) => Math.round(el.getBoundingClientRect().x));
        const focusedTag = root.contains(document.activeElement)
          ? (document.activeElement?.textContent ?? document.activeElement?.getAttribute('aria-label') ?? '').trim()
          : '';
        return JSON.stringify({ scrollables, transforms, activeAttrs, childPositions, focusedTag });
      });

    // 1. Arrow button navigation
    expect(hasNext || hasPrev, 'Expected visible carousel arrow button').toBe(true);
    const arrowBtn =
      hasNext && (await nextBtn.isEnabled().catch(() => false)) ? nextBtn : prevBtn;
    await expect(arrowBtn).toBeVisible();
    await expect(arrowBtn).toBeEnabled();
    const beforeArrow = await readCarouselState();
    await arrowBtn.click();
    await expect.poll(() => readCarouselState()).not.toBe(beforeArrow);

    // 2. Keyboard navigation (ArrowRight / ArrowLeft)
    const carouselFocusTarget = medalsSection
      .locator('[role="region"], [tabindex="0"], [aria-roledescription*="carousel" i]')
      .first();
    if (await carouselFocusTarget.isVisible().catch(() => false)) {
      await carouselFocusTarget.focus();
    } else {
      await arrowBtn.focus();
    }
    const beforeKey = await readCarouselState();
    await page.keyboard.press('ArrowRight');
    const afterRightKey = await readCarouselState();
    if (afterRightKey === beforeKey) {
      await page.keyboard.press('ArrowLeft');
    }
    await expect.poll(() => readCarouselState()).not.toBe(beforeKey);

    // 3. Drag / swipe gesture
    const box = await medalsSection.boundingBox();
    expect(box).not.toBeNull();
    if (box !== null) {
      const y = box.y + box.height / 2;
      const beforeDrag = await readCarouselState();
      await page.mouse.move(box.x + box.width * 0.75, y);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.25, y, { steps: 6 });
      await page.mouse.up();
      const afterLeftDrag = await readCarouselState();
      if (afterLeftDrag === beforeDrag) {
        await page.mouse.move(box.x + box.width * 0.25, y);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * 0.75, y, { steps: 6 });
        await page.mouse.up();
      }
      await expect.poll(() => readCarouselState()).not.toBe(beforeDrag);
    }

    await assertNoHorizontalOverflow(page);
  });
});

test.describe('F8: Study Tracker (Tier 1)', () => {
  test('F8-T1-01: Study displays subjects with weekly hour goals, exam countdowns, and time-per-subject chart', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Study');

    const main = page.getByRole('main');
    await expect(getSectionHeading(page, /study/i)).toBeVisible();
    await expect(
      main.getByText(/\d+(?:\.\d+)?\s*(?:h|hr|hrs|hours?)\b/i).first()
    ).toBeVisible();
    await expect(
      main.getByText(/\d+\s*d(?:ays?)?|exam|countdown|today/i).first()
    ).toBeVisible();

    const chartSection = await findSectionByHeading(
      main,
      /time\s*per\s*subject|study\s*time|chart/i
    );
    const chartVisual = chartSection
      .locator('svg, [role="img"], [aria-label*="chart" i]')
      .or(main.locator('svg[role="img"], [aria-label*="chart" i]'))
      .first();
    await expect(chartVisual).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('F8-T1-02: Add a new study subject with weekly goal and exam date; verify countdown renders and persists', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Study');

    const main = page.getByRole('main');
    const targetDate = formatDateLabels(new Date(Date.now() + 14 * 86_400_000)).isoDate;

    const addBtn = main
      .getByRole('button', { name: /\b(?:add|new|create)\b.*subject|^\+\s*subject|\badd\b/i })
      .first();
    await expect(addBtn).toBeVisible();
    await addBtn.click();

    const scope = await getFormScope(page);
    const titleInput = scope
      .getByLabel(/subject|name|title/i)
      .or(scope.getByPlaceholder(/subject|name|title/i))
      .first();
    await expect(titleInput).toBeVisible();
    await titleInput.fill('Organic Chemistry 2027');

    const goalInput = scope
      .getByLabel(/goal|hours|weekly/i)
      .or(scope.getByRole('spinbutton'))
      .first();
    if (await goalInput.isVisible().catch(() => false)) {
      await goalInput.fill('8');
    }

    const examInput = scope
      .locator('input[type="date"]')
      .or(scope.getByLabel(/exam/i))
      .first();
    if (await examInput.isVisible().catch(() => false)) {
      await examInput.fill(targetDate);
    }

    const submitBtn = scope
      .getByRole('button', { name: /^(?:save|add|create|done)(?:\s+subject)?$/i })
      .first();
    await submitBtn.click();

    await expect(main.getByText('Organic Chemistry 2027').first()).toBeVisible();
    const chemistryCard = await findCardContainingText(main, 'Organic Chemistry 2027');
    await expect(chemistryCard.getByText(/\b1[34]\s*d(?:ays?)?\b/i).first()).toBeVisible();
    expect(JSON.stringify(await getStoredState(page))).toContain('Organic Chemistry 2027');

    const reloadedMain = await reloadAndEnsureSection(page, 'Study', /study/i);
    await expect(reloadedMain.getByText('Organic Chemistry 2027').first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('F8-T1-03: Subject 3D flip card flips between front and back faces on click/tap', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Study');

    const main = page.getByRole('main');
    const flipBtn = main
      .getByRole('button', { name: /flip|details|back|front|stats/i })
      .first();
    await expect(flipBtn).toBeVisible();

    const beforePressed = await flipBtn.getAttribute('aria-pressed');
    const beforeExpanded = await flipBtn.getAttribute('aria-expanded');
    const beforeLabel = (await flipBtn.innerText().catch(() => '')).trim();
    const beforeAriaLabel = (await flipBtn.getAttribute('aria-label')) ?? '';

    await flipBtn.click();

    await expect
      .poll(async () => {
        const afterPressed = await flipBtn.getAttribute('aria-pressed');
        const afterExpanded = await flipBtn.getAttribute('aria-expanded');
        const afterLabel = (await flipBtn.innerText().catch(() => '')).trim();
        const afterAriaLabel = (await flipBtn.getAttribute('aria-label')) ?? '';
        return (
          afterPressed !== beforePressed ||
          afterExpanded !== beforeExpanded ||
          afterLabel !== beforeLabel ||
          afterAriaLabel !== beforeAriaLabel
        );
      })
      .toBe(true);

    await flipBtn.click();

    await expect
      .poll(async () => {
        const finalPressed = await flipBtn.getAttribute('aria-pressed');
        const finalExpanded = await flipBtn.getAttribute('aria-expanded');
        const finalLabel = (await flipBtn.innerText().catch(() => '')).trim();
        const finalAriaLabel = (await flipBtn.getAttribute('aria-label')) ?? '';
        return (
          finalPressed === beforePressed &&
          finalExpanded === beforeExpanded &&
          finalLabel === beforeLabel &&
          finalAriaLabel === beforeAriaLabel
        );
      })
      .toBe(true);

    await assertNoHorizontalOverflow(page);
  });

  test('F8-T1-04: Pomodoro timer starts, pauses/resets, and logs a study session to the selected subject', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Study');
    await page.clock.install({ time: new Date() });

    const main = page.getByRole('main');
    const pomoTab = main
      .getByRole('button', { name: /pomodoro/i })
      .or(main.getByRole('tab', { name: /pomodoro/i }))
      .first();
    if (await pomoTab.isVisible().catch(() => false)) {
      await pomoTab.click();
    }

    const subjectSelect = main.getByRole('combobox').first();
    if (await subjectSelect.isVisible().catch(() => false)) {
      await subjectSelect.selectOption({ index: 0 });
    }

    const beforeStateJson = JSON.stringify(await getStoredState(page));
    const timerDisplay = main.getByText(/\b\d{1,2}:\d{2}\b/).first();
    await expect(timerDisplay).toBeVisible();
    const initialText = (await timerDisplay.innerText()).trim();

    const startBtn = main.getByRole('button', { name: /^start\b|^resume\b/i }).first();
    await expect(startBtn).toBeVisible();
    await startBtn.click();

    await page.clock.runFor(2_100);
    await expect(timerDisplay).not.toHaveText(initialText);

    const pauseBtn = main.getByRole('button', { name: /^pause\b/i }).first();
    await expect(pauseBtn).toBeVisible();
    await pauseBtn.click();
    const pausedText = (await timerDisplay.innerText()).trim();

    await page.clock.runFor(2_000);
    await expect(timerDisplay).toHaveText(pausedText);

    const resetBtn = main.getByRole('button', { name: /^reset\b/i }).first();
    await expect(resetBtn).toBeVisible();
    await resetBtn.click();
    await expect(timerDisplay).toHaveText(initialText);

    await main.getByRole('button', { name: /^start\b|^resume\b/i }).first().click();
    await page.clock.runFor(62_000);

    const logBtn = main
      .getByRole('button', { name: /log\s*(?:session)?|complete|finish|save\s*session/i })
      .first();
    if (await logBtn.isVisible().catch(() => false)) {
      await logBtn.click();
    } else {
      await page.clock.runFor(24 * 60_000);
    }

    await expect
      .poll(async () => JSON.stringify(await getStoredState(page)))
      .not.toBe(beforeStateJson);

    await page.clock.resume();
    await reloadAndEnsureSection(page, 'Study', /study/i);
    expect(JSON.stringify(await getStoredState(page))).not.toBe(beforeStateJson);

    await assertNoHorizontalOverflow(page);
  });

  test('F8-T1-05: Stopwatch timer runs and stopping/logging records session time onto the subject and chart', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Study');
    await page.clock.install({ time: new Date() });

    const main = page.getByRole('main');
    const stopwatchTab = main
      .getByRole('button', { name: /stopwatch/i })
      .or(main.getByRole('tab', { name: /stopwatch/i }))
      .first();
    await expect(stopwatchTab).toBeVisible();
    await stopwatchTab.click();

    const beforeStateJson = JSON.stringify(await getStoredState(page));
    const timerDisplay = main.getByText(/\b0?0:00\b/).first();
    await expect(timerDisplay).toBeVisible();

    const startBtn = main.getByRole('button', { name: /^start\b/i }).first();
    await startBtn.click();

    await page.clock.runFor(65_000);
    await expect(main.getByText(/\b0?1:\d{2}\b/).first()).toBeVisible();

    const stopOrLogBtn = main
      .getByRole('button', { name: /^stop\b|^log\b|^save\b|^finish\b/i })
      .first();
    await expect(stopOrLogBtn).toBeVisible();
    await stopOrLogBtn.click();

    const followUpLogBtn = main
      .getByRole('button', { name: /log\s*session|save\s*session|log\s*time/i })
      .first();
    if (await followUpLogBtn.isVisible().catch(() => false)) {
      await followUpLogBtn.click();
    }

    await expect
      .poll(async () => JSON.stringify(await getStoredState(page)))
      .not.toBe(beforeStateJson);

    const chartSection = await findSectionByHeading(
      main,
      /time\s*per\s*subject|study\s*time|chart/i
    );
    const chartVisual = chartSection
      .locator('svg, [role="img"], [aria-label*="chart" i]')
      .or(main.locator('svg[role="img"], [aria-label*="chart" i]'))
      .first();
    await expect(chartVisual).toBeVisible();

    await page.clock.resume();
    await reloadAndEnsureSection(page, 'Study', /study/i);
    expect(JSON.stringify(await getStoredState(page))).not.toBe(beforeStateJson);

    await assertNoHorizontalOverflow(page);
  });
});

test.describe('F9: 2027 Goals & Life Wheel (Tier 1)', () => {
  test('F9-T1-01: Interactive 7-slice Life Wheel renders all 7 areas (Body, Mind, Money, Love, Family, Work, Growth)', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Goals');

    const main = page.getByRole('main');
    await expect(getSectionHeading(page, /goals|2027/i)).toBeVisible();

    for (const area of ['Body', 'Mind', 'Money', 'Love', 'Family', 'Work', 'Growth']) {
      await expect(main.getByText(new RegExp(`\\b${area}\\b`, 'i')).first()).toBeVisible();
    }

    await expect(main.getByText(/top\s*10\s*for\s*2027/i).first()).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test('F9-T1-02: Clicking a Life Wheel slice activates/rotates that area and opens its associated goals and linked habits', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Goals');

    const main = page.getByRole('main');
    const selectSlice = (area: string): Locator => {
      const areaRegex = new RegExp(`\\b${area}\\b`, 'i');
      return main
        .getByRole('button', { name: areaRegex })
        .or(main.getByRole('tab', { name: areaRegex }))
        .or(main.getByRole('radio', { name: areaRegex }))
        .or(main.getByLabel(areaRegex))
        .first();
    };

    const workSlice = selectSlice('Work');
    await expect(workSlice).toBeVisible();
    await workSlice.click();

    await expect
      .poll(async () => {
        const pressed = await workSlice.getAttribute('aria-pressed');
        const selected = await workSlice.getAttribute('aria-selected');
        const checked = await workSlice.getAttribute('aria-checked');
        const headingVisible = await main
          .getByRole('heading', { name: /\bwork\b/i })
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

    const workText = await main.innerText();
    expect(workText).toMatch(/goal|habit/i);

    const growthSlice = selectSlice('Growth');
    await expect(growthSlice).toBeVisible();
    await growthSlice.click();

    await expect
      .poll(async () => {
        const pressed = await growthSlice.getAttribute('aria-pressed');
        const selected = await growthSlice.getAttribute('aria-selected');
        const checked = await growthSlice.getAttribute('aria-checked');
        const headingVisible = await main
          .getByRole('heading', { name: /\bgrowth\b/i })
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

    expect(await main.innerText()).not.toBe(workText);
    await assertNoHorizontalOverflow(page);
  });

  test('F9-T1-03: Top 10 for 2027 list displays items, allows adding/editing a 2027 goal, and links to a habit', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Goals');

    const main = page.getByRole('main');
    const top10Section = await findSectionByHeading(main, /top\s*10\s*for\s*2027/i);
    await expect(top10Section).toBeVisible();

    const addGoalBtn = main
      .getByRole('button', { name: /\b(?:add|new|create)\b.*goal|^\+\s*goal|\badd\b/i })
      .first();
    if (
      (await addGoalBtn.isVisible().catch(() => false)) &&
      (await addGoalBtn.isEnabled().catch(() => false))
    ) {
      await addGoalBtn.click();
    } else {
      const editBtn = top10Section.getByRole('button', { name: /edit/i }).first();
      await expect(editBtn).toBeVisible();
      await editBtn.click();
    }

    const scope = await getFormScope(page);
    const titleInput = scope
      .getByLabel(/goal|title|name/i)
      .or(scope.getByPlaceholder(/goal|title|2027/i))
      .or(scope.getByRole('textbox'))
      .first();
    await expect(titleInput).toBeVisible();
    await titleInput.fill('Publish 2027 Design Portfolio');

    const habitLinkSelect = scope
      .getByLabel(/habit|link/i)
      .or(scope.getByRole('combobox'))
      .first();
    if (await habitLinkSelect.isVisible().catch(() => false)) {
      const optionCount = await habitLinkSelect.locator('option').count();
      if (optionCount > 1) {
        await habitLinkSelect.selectOption({ index: 1 });
      } else if (optionCount === 1) {
        await habitLinkSelect.selectOption({ index: 0 });
      }
    }

    const saveBtn = scope
      .getByRole('button', { name: /^(?:save|add|create|update|done)$/i })
      .first();
    await saveBtn.click();

    await expect(main.getByText('Publish 2027 Design Portfolio').first()).toBeVisible();
    expect(JSON.stringify(await getStoredState(page))).toContain(
      'Publish 2027 Design Portfolio'
    );

    const reloadedMain = await reloadAndEnsureSection(page, 'Goals', /goals|2027/i);
    await expect(
      reloadedMain.getByText('Publish 2027 Design Portfolio').first()
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('F9-T1-04: Completing a goal updates goal completion status and persists across reload', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Goals');

    const main = page.getByRole('main');
    const beforeStateJson = JSON.stringify(await getStoredState(page));

    const goalToggle = main
      .getByRole('checkbox', { checked: false })
      .or(main.getByRole('button', { name: /complete|mark\s+done/i }))
      .first();
    await expect(goalToggle).toBeVisible();
    await goalToggle.click();

    await expect
      .poll(async () => JSON.stringify(await getStoredState(page)))
      .not.toBe(beforeStateJson);

    const reloadedMain = await reloadAndEnsureSection(page, 'Goals', /goals|2027/i);
    expect(JSON.stringify(await getStoredState(page))).not.toBe(beforeStateJson);
    await expect(reloadedMain).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('F9-T1-05: 2027 planning links/shortcuts are accessible and navigate properly without dead controls', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Goals');

    const main = page.getByRole('main');
    await expect(main.getByText(/2027/i).first()).toBeVisible();

    const buttons = main.getByRole('button');
    const buttonCount = await buttons.count();
    expect(buttonCount).toBeGreaterThan(0);

    for (let i = 0; i < Math.min(buttonCount, 12); i += 1) {
      const btn = buttons.nth(i);
      if (await btn.isVisible().catch(() => false)) {
        const name =
          (await btn.innerText().catch(() => '')).trim() ||
          ((await btn.getAttribute('aria-label')) ?? '').trim() ||
          ((await btn.getAttribute('title')) ?? '').trim();
        expect(name.length).toBeGreaterThan(0);
      }
    }

    const beforeHeading = (await getSectionHeading(page).innerText().catch(() => '')).trim();
    const beforeUrl = page.url();
    const shortcut = main
      .getByRole('button', {
        name: /(?:view|go\s*to|open|jump(?:\s*to)?|plan(?:\s*in)?)\s*(?:habits?|today|my\s*week|week|study|sleep|notes|coaches|2027)|^(?:habits?|today|my\s*week)$/i,
      })
      .or(main.getByRole('link', { name: /habits?|today|my\s*week|week|2027/i }))
      .first();
    await expect(shortcut).toBeVisible();
    await shortcut.click();

    await expect
      .poll(async () => {
        const afterHeading = (await getSectionHeading(page).innerText().catch(() => '')).trim();
        const afterUrl = page.url();
        const dialogVisible = await page.getByRole('dialog').last().isVisible().catch(() => false);
        return afterHeading !== beforeHeading || afterUrl !== beforeUrl || dialogVisible;
      })
      .toBe(true);

    await assertNoHorizontalOverflow(page);
  });
});
