import { Buffer } from 'node:buffer';
import { expect, test, type Dialog, type Locator, type Page } from '@playwright/test';
import {
  assertNoHorizontalOverflow,
  attachConsoleErrorGuard,
  expectSeededToday,
  expectTapTargetSize,
  formatDateLabels,
  getSectionHeading,
  getStoredState,
  gotoApp,
  isMobileViewport,
  MOBILE_MORE_SECTIONS,
  MOBILE_PRIMARY_SECTIONS,
  navigateTo,
  type SectionName,
} from './helpers';

interface ExportPayload {
  schemaVersion: number;
  exportedAt: string;
  state: Record<string, unknown>;
}

async function reloadAndNavigate(page: Page, section: SectionName): Promise<Locator> {
  await expect
    .poll(async () => (await getStoredState(page)) !== null)
    .toBe(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  const main = page.getByRole('main');
  await expect(main).toBeVisible();
  await expect(page.getByRole('navigation').first()).toBeVisible();
  if (section !== 'Today') {
    await navigateTo(page, section);
  } else {
    const heading = getSectionHeading(page, /today/i);
    if (!(await heading.isVisible().catch(() => false))) {
      await navigateTo(page, 'Today');
    }
  }
  return page.getByRole('main');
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
    const text = await candidate.innerText().catch(() => '');
    if (otherLabels.some((pattern) => pattern.test(text))) {
      break;
    }
    chosen = candidate;
  }
  return chosen;
}

async function getFormScope(page: Page): Promise<Locator> {
  const dialog = page.getByRole('dialog').last();
  if (await dialog.isVisible().catch(() => false)) {
    return dialog;
  }
  return page.getByRole('main');
}

async function readDotMatrixPercent(container: Locator): Promise<number> {
  const progressBar = container.getByRole('progressbar').first();
  if (await progressBar.isVisible().catch(() => false)) {
    const valNow = await progressBar.getAttribute('aria-valuenow');
    if (valNow !== null && /^\d+$/.test(valNow.trim())) {
      return Number.parseInt(valNow.trim(), 10);
    }
    const barLabel = (await progressBar.getAttribute('aria-label')) ?? '';
    const m = barLabel.match(/(\d{1,3})\s*%/);
    if (m) {
      return Number.parseInt(m[1], 10);
    }
  }

  const pctLocator = container
    .locator('[aria-label*="%"]')
    .or(container.getByText(/\b\d{1,3}\s*%/))
    .first();
  await expect(pctLocator).toBeVisible();

  const ariaLabel = (await pctLocator.getAttribute('aria-label')) ?? '';
  const ariaMatch = ariaLabel.match(/(\d{1,3})\s*%/);
  if (ariaMatch) {
    return Number.parseInt(ariaMatch[1], 10);
  }

  const text = await pctLocator.innerText();
  const textMatch = text.match(/(\d{1,3})\s*%/);
  if (!textMatch) {
    throw new Error(`Could not extract percentage from "${text}"`);
  }
  return Number.parseInt(textMatch[1], 10);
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
    const m = ariaLabel.replace(/,/g, '').match(/(\d{1,5})\s*ml\b/i);
    if (m) {
      return Number.parseInt(m[1], 10);
    }
  }
  throw new Error(`Could not extract water ml from "${text}"`);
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
  if (!match) {
    throw new Error(`Could not extract steps count from "${text}"`);
  }
  return Number.parseInt(match[1], 10);
}

async function readReadingPages(readingCard: Locator): Promise<number> {
  const spin = readingCard.getByRole('spinbutton').first();
  if (await spin.isVisible().catch(() => false)) {
    const val = (await spin.inputValue()).replace(/,/g, '').trim();
    if (/^\d+$/.test(val)) {
      return Number.parseInt(val, 10);
    }
  }
  const text = (await readingCard.innerText()).replace(/,/g, '');
  const match = text.match(/\b(\d{1,5})\s*(?:\/\s*\d+\s*)?(?:pages?|pg)\b/i);
  if (!match) {
    throw new Error(`Could not extract reading pages from "${text}"`);
  }
  return Number.parseInt(match[1], 10);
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
  const text = await main.innerText();
  const match = text.match(/\b(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?\b/i);
  if (!match) {
    throw new Error(`Could not extract sleep hours from "${text}"`);
  }
  return Number.parseFloat(match[1]);
}

async function addTodoItem(page: Page, title: string): Promise<void> {
  const main = page.getByRole('main');
  const plannerCard = await findCardByHeading(
    main,
    /to-?do|daily\s*planner|tasks/i
  ).catch(() => main);
  const scope = (await plannerCard.isVisible().catch(() => false)) ? plannerCard : main;

  const input = scope
    .getByPlaceholder(/add\s*(?:a\s*)?to-?do|new\s*task|add\s*task/i)
    .or(scope.getByLabel(/add\s*(?:a\s*)?to-?do|new\s*task|task\s*title/i))
    .first();

  if (await input.isVisible().catch(() => false)) {
    await input.fill(title);
    const addBtn = scope.getByRole('button', { name: /^(?:add|save|\+)$/i }).first();
    if (await addBtn.isVisible().catch(() => false)) {
      await addBtn.click();
    } else {
      await input.press('Enter');
    }
  } else {
    const openAddBtn = scope
      .getByRole('button', { name: /add\s*to-?do|new\s*to-?do|add\s*task/i })
      .first();
    await expect(openAddBtn).toBeVisible();
    await openAddBtn.click();
    const formScope = await getFormScope(page);
    const modalInput = formScope
      .getByLabel(/title|task|to-?do/i)
      .or(formScope.getByPlaceholder(/title|task|to-?do/i))
      .or(formScope.getByRole('textbox').first())
      .first();
    await expect(modalInput).toBeVisible();
    await modalInput.fill(title);
    await formScope
      .getByRole('button', { name: /^(?:add|save|create|done)$/i })
      .first()
      .click();
  }

  await expect(main.getByText(title).first()).toBeVisible();
}

async function exportBackupJson(
  page: Page
): Promise<{ raw: string; parsed: ExportPayload }> {
  const main = page.getByRole('main');
  const exportBtn = main.getByRole('button', { name: /export/i }).first();
  await expect(exportBtn).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    exportBtn.click(),
  ]);

  expect(download.suggestedFilename()).toMatch(/\.json$/i);

  const stream = await download.createReadStream();
  if (!stream) {
    throw new Error('Download stream unavailable for JSON export');
  }
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  const parsed = JSON.parse(raw) as ExportPayload;

  expect(parsed.schemaVersion).toBe(1);
  expect(typeof parsed.exportedAt).toBe('string');
  expect(Number.isNaN(Date.parse(parsed.exportedAt))).toBe(false);
  expect(typeof parsed.state).toBe('object');
  expect(parsed.state).not.toBeNull();

  return { raw, parsed };
}

async function importBackupJson(page: Page, rawJson: string): Promise<void> {
  const main = page.getByRole('main');
  const payload = {
    name: 'bloom-planner-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(rawJson, 'utf8'),
  };

  const fileInput = page.locator('input[type="file"]').first();
  if ((await fileInput.count()) > 0) {
    await fileInput.setInputFiles(payload);
  } else {
    const importBtn = main.getByRole('button', { name: /import/i }).first();
    await expect(importBtn).toBeVisible();
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      importBtn.click(),
    ]);
    await chooser.setFiles(payload);
  }

  const dialog = page.getByRole('dialog').or(page.getByRole('alertdialog')).last();
  if (await dialog.isVisible().catch(() => false)) {
    const confirmBtn = dialog
      .getByRole('button', { name: /^(?:confirm|import|restore|yes|ok)$/i })
      .first();
    if (await confirmBtn.isVisible().catch(() => false)) {
      await confirmBtn.click();
      await expect(dialog).toBeHidden();
    }
  }
}

async function triggerAndConfirmReset(page: Page): Promise<void> {
  const main = page.getByRole('main');
  const resetBtn = main.getByRole('button', { name: /reset/i }).first();
  await expect(resetBtn).toBeVisible();

  const onDialog = (d: Dialog): void => {
    void d.accept();
  };
  page.once('dialog', onDialog);
  try {
    await resetBtn.click();
    const confirmDialog = page
      .getByRole('dialog')
      .or(page.getByRole('alertdialog'))
      .last();
    if (await confirmDialog.isVisible().catch(() => false)) {
      const confirmBtn = confirmDialog
        .getByRole('button', { name: /^(?:confirm|reset|yes|continue|ok)$/i })
        .first();
      if (await confirmBtn.isVisible().catch(() => false)) {
        await confirmBtn.click();
        await expect(confirmDialog).toBeHidden();
      }
    }
  } finally {
    page.off('dialog', onDialog);
  }
}

test.describe('Tier 4: Real-World End-to-End Workflows (Desktop & Mobile)', () => {
  test('T4-01: Morning Launch & Daily Planning Routine', async ({ page }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await expectSeededToday(page);

    const main = page.getByRole('main');
    const baselinePct = await readDotMatrixPercent(main);

    const priorityCard = await findCardByHeading(main, /top\s*3|priorit/i);
    const priorityInput = priorityCard.getByRole('textbox').first();
    if (await priorityInput.isVisible().catch(() => false)) {
      await priorityInput.fill('Deep Work Launch');
      await priorityInput.press('Enter').catch(() => {});
    } else {
      const editPriorityBtn = priorityCard
        .getByRole('button', { name: /edit|add|priority/i })
        .first();
      if (await editPriorityBtn.isVisible().catch(() => false)) {
        await editPriorityBtn.click();
        const scope = await getFormScope(page);
        const input = scope.getByRole('textbox').first();
        await input.fill('Deep Work Launch');
        const savePriorityBtn = scope
          .getByRole('button', { name: /^(?:save|done|update|apply)$/i })
          .first();
        if (await savePriorityBtn.isVisible().catch(() => false)) {
          await savePriorityBtn.click();
        } else {
          await input.press('Enter').catch(() => {});
        }
      }
    }

    await addTodoItem(page, 'Triage inbox');
    await addTodoItem(page, 'Draft 2027 plan');

    const draftRow = main
      .locator('li, [role="listitem"], article, div')
      .filter({ hasText: 'Draft 2027 plan' })
      .filter({
        has: main
          .locator('[draggable="true"]')
          .or(main.getByRole('combobox'))
          .or(main.getByRole('button', { name: /reschedule|move|slot|afternoon/i })),
      })
      .last();
    const afternoonBlock = await findTimeBlockContainer(main, /\bafternoon\b/i, [
      /\bmorning\b/i,
      /\bevening\b/i,
    ]);

    const mobile = await isMobileViewport(page);
    const draggableItem = draftRow.locator('[draggable="true"]').first();
    if (
      !mobile &&
      (await draggableItem.count()) > 0 &&
      (await afternoonBlock.isVisible().catch(() => false))
    ) {
      await draggableItem.dragTo(afternoonBlock).catch(() => {});
    }

    if (
      !(await afternoonBlock.getByText('Draft 2027 plan').isVisible().catch(() => false))
    ) {
      const slotSelect = draftRow.getByRole('combobox').first();
      if (await slotSelect.isVisible().catch(() => false)) {
        const tag = await slotSelect.evaluate((el) => el.tagName.toLowerCase());
        if (tag === 'select') {
          await slotSelect.selectOption({ label: 'Afternoon' }).catch(async () => {
            await slotSelect.selectOption('afternoon').catch(() => {});
          });
        } else {
          await slotSelect.click();
          await page.getByRole('option', { name: /afternoon/i }).first().click();
        }
      } else {
        const rescheduleBtn = draftRow
          .getByRole('button', { name: /reschedule|move|slot|afternoon/i })
          .first();
        if (await rescheduleBtn.isVisible().catch(() => false)) {
          await rescheduleBtn.click();
          const afternoonOpt = page
            .getByRole('button', { name: /afternoon/i })
            .or(page.getByRole('menuitem', { name: /afternoon/i }))
            .or(page.getByRole('option', { name: /afternoon/i }))
            .first();
          if (await afternoonOpt.isVisible().catch(() => false)) {
            await afternoonOpt.click();
          }
        }
      }
    }

    await expect(afternoonBlock.getByText('Draft 2027 plan').first()).toBeVisible();

    const triageRow = main
      .locator('li, [role="listitem"], article, div')
      .filter({ hasText: 'Triage inbox' })
      .filter({
        has: main
          .getByRole('checkbox')
          .or(main.getByRole('button', { name: /complete|done|toggle|check/i })),
      })
      .last();
    const triageCheck = triageRow
      .getByRole('checkbox')
      .or(triageRow.getByRole('button', { name: /complete|done|toggle|check/i }))
      .first();
    await expect(triageCheck).toBeVisible();
    await triageCheck.click();

    const waterCard = await findCardByHeading(
      main,
      /food\s*(?:&|and)?\s*water|water|hydration/i
    );
    const beforeWaterMl = await readWaterMl(waterCard);
    await main.getByRole('button', { name: /\+\s*glass/i }).first().click();
    await main.getByRole('button', { name: /\+\s*bottle/i }).first().click();
    await expect.poll(() => readWaterMl(waterCard)).toBe(beforeWaterMl + 750);

    const suppCard = await findCardByHeading(main, /supplement/i);
    const takeSuppBtn = suppCard
      .locator('button[aria-pressed="false"]')
      .or(suppCard.getByRole('button', { name: /^(?:take|mark\s*taken)$/i }))
      .first();
    if (await takeSuppBtn.isVisible().catch(() => false)) {
      await takeSuppBtn.click();
    }

    await expect
      .poll(() => readDotMatrixPercent(main))
      .toBeGreaterThan(baselinePct);

    const reloadedMain = await reloadAndNavigate(page, 'Today');
    const reloadedPriorityCard = await findCardByHeading(reloadedMain, /top\s*3|priorit/i);
    await expect
      .poll(async () => {
        if (
          await reloadedPriorityCard
            .getByText('Deep Work Launch')
            .first()
            .isVisible()
            .catch(() => false)
        ) {
          return true;
        }
        const inputs = reloadedPriorityCard.getByRole('textbox');
        const count = await inputs.count();
        for (let i = 0; i < count; i += 1) {
          const val = await inputs.nth(i).inputValue().catch(() => '');
          if (val.includes('Deep Work Launch')) {
            return true;
          }
        }
        return false;
      })
      .toBe(true);

    const reloadedAfternoon = await findTimeBlockContainer(
      reloadedMain,
      /\bafternoon\b/i,
      [/\bmorning\b/i, /\bevening\b/i]
    );
    await expect(reloadedAfternoon.getByText('Draft 2027 plan').first()).toBeVisible();
    await expect(reloadedMain.getByText('Triage inbox').first()).toBeVisible();

    const reloadedWaterCard = await findCardByHeading(
      reloadedMain,
      /food\s*(?:&|and)?\s*water|water|hydration/i
    );
    await expect
      .poll(() => readWaterMl(reloadedWaterCard))
      .toBe(beforeWaterMl + 750);
    await expect
      .poll(() => readDotMatrixPercent(reloadedMain))
      .toBeGreaterThan(baselinePct);

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T4-02: Sleep Review, Coach Guidance & Wind-Down', async ({ page }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    await navigateTo(page, 'Sleep');
    const sleepMain = page.getByRole('main');
    await expect(getSectionHeading(page, /sleep/i)).toBeVisible();

    const slider = sleepMain.getByRole('slider').first();
    await expect(slider).toBeVisible();
    await slider.focus();
    await slider.press('ArrowRight');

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
    const wakeInput = sleepMain
      .getByLabel(/wake\s*(?:up\s*)?time/i)
      .or(sleepMain.locator('input[type="time"]').nth(1))
      .first();
    await expect(bedtimeInput).toBeVisible();
    await expect(wakeInput).toBeVisible();
    await bedtimeInput.fill('23:30');
    await wakeInput.fill('07:30');

    await expect.poll(() => readSleepHours(sleepMain)).toBeCloseTo(8, 1);

    const windDownCard = await findCardByHeading(sleepMain, /wind[- ]?down/i);
    const checkedWindDownSelector =
      '[aria-checked="true"], [aria-pressed="true"], input[type="checkbox"]:checked';
    const beforeWindDownCount = await windDownCard.locator(checkedWindDownSelector).count();
    const uncheckedWindDown = windDownCard
      .locator(
        '[aria-checked="false"], [aria-pressed="false"], input[type="checkbox"]:not(:checked)'
      )
      .first();
    if (await uncheckedWindDown.isVisible().catch(() => false)) {
      await uncheckedWindDown.click();
      const secondUnchecked = windDownCard
        .locator(
          '[aria-checked="false"], [aria-pressed="false"], input[type="checkbox"]:not(:checked)'
        )
        .first();
      if (await secondUnchecked.isVisible().catch(() => false)) {
        await secondUnchecked.click();
      }
      await expect
        .poll(() => windDownCard.locator(checkedWindDownSelector).count())
        .toBeGreaterThan(beforeWindDownCount);
    } else {
      expect(beforeWindDownCount).toBeGreaterThan(0);
    }

    const doneGroupToggle = windDownCard
      .getByRole('button', { name: /\bdone\b/i })
      .first();
    if (await doneGroupToggle.isVisible().catch(() => false)) {
      const expanded = await doneGroupToggle.getAttribute('aria-expanded');
      if (expanded === 'false') {
        await doneGroupToggle.click();
        await expect(doneGroupToggle).toHaveAttribute('aria-expanded', 'true');
      }
    }

    const logSleepBtn = sleepMain
      .getByRole('button', { name: /log\s*sleep|save\s*(?:sleep|entry|tonight)/i })
      .first();
    if (await logSleepBtn.isVisible().catch(() => false)) {
      await logSleepBtn.click();
      const todayIso = formatDateLabels(new Date()).isoDate;
      await expect
        .poll(async () => {
          const st = await getStoredState<{
            dailyLogs?: Record<string, { sleep?: { hours: number } | null }>;
          }>(page);
          return st?.dailyLogs?.[todayIso]?.sleep?.hours;
        })
        .toBeCloseTo(8, 1);
    }
    await expect(sleepMain.getByText(/consistency/i).first()).toBeVisible();

    await navigateTo(page, 'Coaches');
    const coachesMain = page.getByRole('main');
    await expect(coachesMain.getByText(/not\s+medical\s+advice/i).first()).toBeVisible();
    const sleepCoachCard = await findCardByHeading(coachesMain, /sleep\s+coach/i);
    await expect(sleepCoachCard).toBeVisible();
    const coachText = (await sleepCoachCard.innerText()).replace(/\s+/g, ' ').trim();
    expect(coachText.length).toBeGreaterThan(20);
    expect(coachText).not.toMatch(/\b(?:NaN|undefined)\b/);
    expect(coachText).toMatch(/sleep|bed|consistency|rest|hour|wind/i);

    const beforeActionState = JSON.stringify(await getStoredState(page));
    const actionBtn = sleepCoachCard.getByRole('button').first();
    await expect(actionBtn).toBeVisible();
    await actionBtn.click();
    await expect
      .poll(async () => {
        const stateChanged = JSON.stringify(await getStoredState(page)) !== beforeActionState;
        const leftCoaches = !(await getSectionHeading(page, /coaches/i)
          .isVisible()
          .catch(() => false));
        const feedbackVisible = await page
          .getByRole('status')
          .or(page.getByRole('alert'))
          .first()
          .isVisible()
          .catch(() => false);
        return stateChanged || leftCoaches || feedbackVisible;
      })
      .toBe(true);

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T4-03: On-the-Go Hydration, Steps, Reading & Habit Check-Off', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const nav = page.getByRole('navigation').first();
    if (await isMobileViewport(page)) {
      for (const section of MOBILE_PRIMARY_SECTIONS) {
        const btn = nav
          .getByRole('button', { name: new RegExp(`^${section}$`, 'i') })
          .or(nav.getByRole('link', { name: new RegExp(`^${section}$`, 'i') }))
          .first();
        await expectTapTargetSize(btn, 44);
      }
      const moreBtn = nav.getByRole('button', { name: /^more$/i }).first();
      await expectTapTargetSize(moreBtn, 44);
    } else {
      await expect(
        nav.getByRole('button', { name: /^sleep$/i }).or(nav.getByRole('link', { name: /^sleep$/i })).first()
      ).toBeVisible();
    }
    await assertNoHorizontalOverflow(page);

    const todayMain = page.getByRole('main');
    const waterCard = await findCardByHeading(
      todayMain,
      /food\s*(?:&|and)?\s*water|water|hydration/i
    );
    const initialMl = await readWaterMl(waterCard);
    await todayMain.getByRole('button', { name: /\+\s*glass/i }).first().click();
    await expect.poll(() => readWaterMl(waterCard)).toBe(initialMl + 250);

    await todayMain.getByRole('button', { name: /^undo$/i }).first().click();
    await expect.poll(() => readWaterMl(waterCard)).toBe(initialMl);

    await todayMain.getByRole('button', { name: /\+\s*glass/i }).first().click();
    await expect.poll(() => readWaterMl(waterCard)).toBe(initialMl + 250);

    const stepsCard = await findCardByHeading(todayMain, /steps/i);
    const initialSteps = await readStepsCount(stepsCard);
    const addStepsBtn = stepsCard
      .getByRole('button', { name: /\+|add\s*steps|increment/i })
      .first();
    if (await addStepsBtn.isVisible().catch(() => false)) {
      await addStepsBtn.click();
    } else {
      const stepsInput = stepsCard.getByRole('spinbutton').first();
      await stepsInput.fill(String(initialSteps + 500));
    }
    await expect.poll(() => readStepsCount(stepsCard)).toBeGreaterThan(initialSteps);
    const afterSteps = await readStepsCount(stepsCard);

    const readingCard = await findCardByHeading(todayMain, /reading|pages/i);
    const initialPages = await readReadingPages(readingCard);
    const plusPageBtn = readingCard
      .getByRole('button', { name: /\+|add\s*page|increment/i })
      .first();
    await expect(plusPageBtn).toBeVisible();
    await plusPageBtn.click();
    await expect.poll(() => readReadingPages(readingCard)).toBeGreaterThan(initialPages);
    const afterPages = await readReadingPages(readingCard);

    await navigateTo(page, 'Habits');
    const habitsMain = page.getByRole('main');
    const todayIso = formatDateLabels(new Date()).isoDate;
    const beforeHabits =
      ((await getStoredState<{
        habits: Array<{ id: string; title: string; completedDates: string[] }>;
      }>(page))?.habits) ?? [];
    const beforeCompletedCount = beforeHabits.filter((h) =>
      h.completedDates.includes(todayIso)
    ).length;

    const untoggledHabitCheck = habitsMain
      .locator('[aria-checked="false"], [aria-pressed="false"], input[type="checkbox"]:not(:checked)')
      .first();
    await expect(untoggledHabitCheck).toBeVisible();
    await untoggledHabitCheck.click();

    await expect
      .poll(async () => {
        const after =
          ((await getStoredState<{
            habits: Array<{ id: string; title: string; completedDates: string[] }>;
          }>(page))?.habits) ?? [];
        return after.filter((h) => h.completedDates.includes(todayIso)).length;
      })
      .toBe(beforeCompletedCount + 1);

    const afterHabits =
      ((await getStoredState<{
        habits: Array<{ id: string; title: string; completedDates: string[] }>;
      }>(page))?.habits) ?? [];
    const toggledHabit = afterHabits.find(
      (h) =>
        h.completedDates.includes(todayIso) &&
        !beforeHabits.find((b) => b.id === h.id)?.completedDates.includes(todayIso)
    );
    expect(toggledHabit).toBeTruthy();

    const reloadedHabits = await reloadAndNavigate(page, 'Habits');
    const reloadedHabitCard = reloadedHabits
      .locator('li, article, section, div')
      .filter({ hasText: toggledHabit!.title })
      .filter({
        has: reloadedHabits.locator(
          '[aria-checked="true"], [aria-pressed="true"], input[type="checkbox"]:checked'
        ),
      })
      .last();
    await expect(reloadedHabitCard).toBeVisible();

    await navigateTo(page, 'Today');
    const reloadedToday = page.getByRole('main');
    const reloadedWaterCard = await findCardByHeading(
      reloadedToday,
      /food\s*(?:&|and)?\s*water|water|hydration/i
    );
    const reloadedStepsCard = await findCardByHeading(reloadedToday, /steps/i);
    const reloadedReadingCard = await findCardByHeading(reloadedToday, /reading|pages/i);
    await expect
      .poll(() => readWaterMl(reloadedWaterCard))
      .toBe(initialMl + 250);
    await expect
      .poll(() => readStepsCount(reloadedStepsCard))
      .toBe(afterSteps);
    await expect
      .poll(() => readReadingPages(reloadedReadingCard))
      .toBe(afterPages);

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T4-04: Weekly Schedule Planning with NLP & Filters', async ({ page }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    await navigateTo(page, 'My Week');
    const weekMain = page.getByRole('main');
    await expect(getSectionHeading(page, /my\s*week|week/i)).toBeVisible();

    const quickAddInput = weekMain
      .getByPlaceholder(/quick|dentist|pilates|add\s*event/i)
      .or(weekMain.getByLabel(/quick\s*add/i))
      .first();
    await expect(quickAddInput).toBeVisible();

    const submitQuickAdd = async (phrase: string): Promise<void> => {
      await quickAddInput.fill(phrase);
      const addBtn = weekMain
        .getByRole('button', { name: /^(?:add|schedule|create|\+)$/i })
        .first();
      if (await addBtn.isVisible().catch(() => false)) {
        await addBtn.click();
      } else {
        await quickAddInput.press('Enter');
      }
    };

    await submitQuickAdd('dentist Tue 4pm');
    await expect(weekMain.getByText(/dentist/i).first()).toBeVisible();

    await submitQuickAdd('pilates every Mon Wed 8am');
    await expect
      .poll(() => weekMain.getByText(/pilates/i).count())
      .toBeGreaterThanOrEqual(2);

    const suggestionChip = weekMain
      .getByRole('button', { name: /yoga|gym|deep\s*work|study|groceries|coffee|therapy|standup/i })
      .first();
    if (await suggestionChip.isVisible().catch(() => false)) {
      await suggestionChip.click();
      if ((await quickAddInput.inputValue()).trim().length > 0) {
        await quickAddInput.press('Enter');
      }
    }

    await weekMain.getByRole('button', { name: /^month$/i }).first().click();
    await expect(weekMain.getByText(/dentist/i).first()).toBeVisible();
    await expect(weekMain.getByText(/pilates/i).first()).toBeVisible();

    await weekMain.getByRole('button', { name: /^week$/i }).first().click();

    const categoryFilter = weekMain
      .getByRole('button', { name: /^(?:health|wellness|work|personal|study)$/i })
      .first();
    const allFilter = weekMain.getByRole('button', { name: /^all$/i }).first();
    if (await categoryFilter.isVisible().catch(() => false)) {
      await categoryFilter.click();
      if (await allFilter.isVisible().catch(() => false)) {
        await allFilter.click();
      }
    }

    const reloadedWeek = await reloadAndNavigate(page, 'My Week');
    await expect(reloadedWeek.getByText(/dentist/i).first()).toBeVisible();
    await expect
      .poll(() => reloadedWeek.getByText(/pilates/i).count())
      .toBeGreaterThanOrEqual(2);

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T4-05: Mobile More Drawer Study & Notes Session', async ({ page }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    if (await isMobileViewport(page)) {
      const nav = page.getByRole('navigation').first();
      const moreBtn = nav.getByRole('button', { name: /^more$/i }).first();
      await expectTapTargetSize(moreBtn, 44);
      await moreBtn.click();

      const drawer = page.getByRole('dialog').last();
      await expect(drawer).toBeVisible();
      for (const sec of MOBILE_MORE_SECTIONS) {
        const item = drawer
          .getByRole('button', { name: new RegExp(`^${sec}$`, 'i') })
          .or(drawer.getByRole('link', { name: new RegExp(`^${sec}$`, 'i') }))
          .first();
        await expectTapTargetSize(item, 44);
      }
      await drawer
        .getByRole('button', { name: /^study$/i })
        .or(drawer.getByRole('link', { name: /^study$/i }))
        .first()
        .click();
      await expect(drawer).toBeHidden();
    } else {
      await navigateTo(page, 'Study');
    }

    const studyMain = page.getByRole('main');
    await expect(getSectionHeading(page, /study/i)).toBeVisible();

    const addSubjectBtn = studyMain
      .getByRole('button', { name: /\b(?:add|new|create)\b.*subject|^\+\s*subject/i })
      .first();
    await expect(addSubjectBtn).toBeVisible();
    await addSubjectBtn.click();

    const scope = await getFormScope(page);
    const subjectInput = scope
      .getByLabel(/name|title|subject/i)
      .or(scope.getByPlaceholder(/subject|title|name/i))
      .or(scope.getByRole('textbox').first())
      .first();
    await subjectInput.fill('Systems Design 2027');

    const goalHoursInput = scope
      .getByLabel(/goal|hours/i)
      .or(scope.getByRole('spinbutton').first())
      .first();
    if (await goalHoursInput.isVisible().catch(() => false)) {
      await goalHoursInput.fill('5');
    }

    const examDateInput = scope.locator('input[type="date"]').first();
    if (await examDateInput.isVisible().catch(() => false)) {
      const future = new Date(Date.now() + 14 * 86_400_000)
        .toISOString()
        .slice(0, 10);
      await examDateInput.fill(future);
    }

    await scope
      .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+subject)?$/i })
      .first()
      .click();
    await expect(studyMain.getByText('Systems Design 2027').first()).toBeVisible();

    const flipBtn = studyMain
      .getByRole('button', { name: /flip|details|front|back/i })
      .first();
    if (await flipBtn.isVisible().catch(() => false)) {
      await flipBtn.click();
    }

    const stopwatchBtn = studyMain
      .getByRole('button', { name: /stopwatch/i })
      .or(studyMain.getByRole('tab', { name: /stopwatch/i }))
      .first();
    if (await stopwatchBtn.isVisible().catch(() => false)) {
      await stopwatchBtn.click();
    }

    const timerReadout = studyMain
      .locator('[aria-label*="timer" i], [role="timer"]')
      .or(studyMain.getByText(/\b\d{2}:\d{2}\b/))
      .first();
    await expect(timerReadout).toBeVisible();
    const initialTimer = (await timerReadout.innerText()).trim();

    await studyMain
      .getByRole('button', { name: /^(?:start|resume)(?:\s+timer)?$/i })
      .first()
      .click();
    await expect
      .poll(async () => (await timerReadout.innerText()).trim(), { timeout: 6_000 })
      .not.toBe(initialTimer);

    const stopOrLogBtn = studyMain
      .getByRole('button', { name: /stop\s*(?:&|and)?\s*log|log\s*session|stop|finish/i })
      .first();
    await stopOrLogBtn.click();
    const saveSessionBtn = studyMain
      .getByRole('button', { name: /log\s*session|save\s*session/i })
      .first();
    if (await saveSessionBtn.isVisible().catch(() => false)) {
      await saveSessionBtn.click();
    }

    await assertNoHorizontalOverflow(page);

    await navigateTo(page, 'Notes');
    const notesMain = page.getByRole('main');
    await notesMain
      .getByRole('button', { name: /\b(?:add|new|create)\b.*note|^\+\s*note|\bnew\b/i })
      .first()
      .click();

    const noteScope = await getFormScope(page);
    await noteScope
      .getByLabel(/title/i)
      .or(noteScope.getByPlaceholder(/title/i))
      .or(noteScope.getByRole('textbox').first())
      .first()
      .fill('Systems Architecture Notes');
    await noteScope
      .getByLabel(/body|content|note|text/i)
      .or(noteScope.getByPlaceholder(/write|note|content|body/i))
      .or(noteScope.locator('textarea').first())
      .first()
      .fill('Distributed caching and load balancing study summary');

    const tagInput = noteScope
      .getByLabel(/tags?/i)
      .or(noteScope.getByPlaceholder(/tags?/i))
      .first();
    if (await tagInput.isVisible().catch(() => false)) {
      await tagInput.fill('systems');
      await tagInput.press('Enter').catch(() => {});
    }

    const pinToggle = noteScope
      .getByRole('checkbox', { name: /pin/i })
      .or(noteScope.getByRole('button', { name: /pin/i }))
      .first();
    if (await pinToggle.isVisible().catch(() => false)) {
      await pinToggle.click();
    }

    await noteScope
      .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+note)?$/i })
      .first()
      .click();

    const searchBox = notesMain
      .getByRole('searchbox')
      .or(notesMain.getByPlaceholder(/search/i))
      .or(notesMain.getByLabel(/search/i))
      .first();
    await searchBox.fill('Systems');
    await expect(notesMain.getByText('Systems Architecture Notes').first()).toBeVisible();

    const reloadedNotes = await reloadAndNavigate(page, 'Notes');
    await expect(
      reloadedNotes.getByText('Systems Architecture Notes').first()
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T4-06: 2027 Life Wheel & Top 10 Goal Achievement', async ({ page }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    await navigateTo(page, 'Goals');
    const goalsMain = page.getByRole('main');
    await expect(getSectionHeading(page, /goals|2027/i)).toBeVisible();

    for (const area of ['Body', 'Mind', 'Work', 'Growth']) {
      const slice = goalsMain
        .getByRole('button', { name: new RegExp(`^${area}$`, 'i') })
        .or(goalsMain.getByRole('tab', { name: new RegExp(`^${area}$`, 'i') }))
        .or(goalsMain.getByRole('radio', { name: new RegExp(`^${area}$`, 'i') }))
        .first();
      await expect(slice).toBeVisible();
      await slice.click();
      await expect
        .poll(async () => {
          const pressed = await slice.getAttribute('aria-pressed');
          const selected = await slice.getAttribute('aria-selected');
          const checked = await slice.getAttribute('aria-checked');
          if (pressed !== null || selected !== null || checked !== null) {
            return pressed === 'true' || selected === 'true' || checked === 'true';
          }
          return (await goalsMain.getByText(new RegExp(area, 'i')).count()) >= 1;
        })
        .toBe(true);
    }

    const goalTitle = 'Publish 2027 Portfolio';
    let linkedHabitName = '';
    const knownHabits =
      ((await getStoredState<{ habits: Array<{ id: string; title: string }> }>(page))
        ?.habits) ?? [];

    await goalsMain
      .getByRole('button', { name: /\b(?:add|new|create)\b.*goal|^\+\s*goal/i })
      .first()
      .click();

    const goalScope = await getFormScope(page);
    await goalScope
      .getByLabel(/title|goal/i)
      .or(goalScope.getByPlaceholder(/goal|title/i))
      .or(goalScope.getByRole('textbox').first())
      .first()
      .fill(goalTitle);

    const habitSelect = goalScope
      .getByLabel(/link(?:ed)?\s*habit|habit/i)
      .or(goalScope.getByRole('combobox').filter({ hasText: /habit|none|select/i }))
      .first();
    if (await habitSelect.isVisible().catch(() => false)) {
      const tagName = await habitSelect.evaluate((el) => el.tagName.toLowerCase());
      if (tagName === 'select') {
        const options = await habitSelect.locator('option').allInnerTexts();
        const validOption = options.find(
          (opt) => opt.trim().length > 0 && !/^(?:none|select\b)/i.test(opt.trim())
        );
        if (validOption) {
          linkedHabitName = validOption.trim();
          await habitSelect.selectOption({ label: validOption });
        }
      } else {
        await habitSelect.click();
        const roleOptions = page.getByRole('option');
        const optCount = await roleOptions.count();
        for (let i = 0; i < optCount; i += 1) {
          const opt = roleOptions.nth(i);
          const optText = (await opt.innerText()).trim();
          if (optText.length > 0 && !/^(?:none|select\b)/i.test(optText)) {
            linkedHabitName = optText;
            await opt.click();
            break;
          }
        }
      }
    } else {
      const checkboxes = goalScope.getByRole('checkbox');
      const cbCount = await checkboxes.count();
      for (let i = 0; i < cbCount; i += 1) {
        const cb = checkboxes.nth(i);
        const ariaLabel = ((await cb.getAttribute('aria-label')) ?? '').trim();
        const parentText = (
          (await cb.locator('xpath=ancestor::label[1]').innerText().catch(() => '')) ||
          ariaLabel
        )
          .replace(/\s+/g, ' ')
          .trim();
        const matchedHabit = knownHabits.find((h) =>
          parentText.toLowerCase().includes(h.title.toLowerCase())
        );
        if (matchedHabit && !/top\s*10/i.test(parentText)) {
          linkedHabitName = matchedHabit.title;
          await cb.check();
          break;
        }
      }
    }

    await goalScope
      .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+goal)?$/i })
      .first()
      .click();
    await expect(goalsMain.getByText(goalTitle).first()).toBeVisible();

    const goalCard = goalsMain
      .locator('li, [role="listitem"], article, section, div')
      .filter({ hasText: goalTitle })
      .filter({
        has: goalsMain
          .getByRole('checkbox')
          .or(goalsMain.getByRole('button', { name: /complete|done|toggle|check|link/i }))
          .or(goalsMain.getByRole('combobox')),
      })
      .last();
    await expect(goalCard).toBeVisible();

    if (linkedHabitName.length === 0) {
      const inlineLink = goalCard
        .getByRole('combobox')
        .or(goalCard.getByRole('button', { name: /link\s*habit/i }))
        .first();
      if (await inlineLink.isVisible().catch(() => false)) {
        const tagName = await inlineLink.evaluate((el) => el.tagName.toLowerCase());
        if (tagName === 'select') {
          const options = await inlineLink.locator('option').allInnerTexts();
          const validOption = options.find(
            (opt) => opt.trim().length > 0 && !/^(?:none|select\b)/i.test(opt.trim())
          );
          if (validOption) {
            linkedHabitName = validOption.trim();
            await inlineLink.selectOption({ label: validOption });
          }
        } else {
          await inlineLink.click();
          const roleOptions = page.getByRole('option');
          const optCount = await roleOptions.count();
          for (let i = 0; i < optCount; i += 1) {
            const opt = roleOptions.nth(i);
            const optText = (await opt.innerText()).trim();
            if (optText.length > 0 && !/^(?:none|select\b)/i.test(optText)) {
              linkedHabitName = optText;
              await opt.click();
              break;
            }
          }
          if (linkedHabitName.length === 0 && knownHabits.length > 0) {
            const habitOpt = page
              .getByRole('button', { name: new RegExp(knownHabits[0].title, 'i') })
              .or(page.getByRole('checkbox', { name: new RegExp(knownHabits[0].title, 'i') }))
              .or(page.getByText(knownHabits[0].title))
              .first();
            if (await habitOpt.isVisible().catch(() => false)) {
              linkedHabitName = knownHabits[0].title;
              await habitOpt.click();
            }
          }
        }
      }
    }

    expect(linkedHabitName.length).toBeGreaterThan(0);

    await navigateTo(page, 'Habits');
    const habitsMain = page.getByRole('main');
    const linkedHabitRow = habitsMain
      .locator('li, [role="listitem"], article, section, div')
      .filter({ hasText: linkedHabitName })
      .filter({
        has: habitsMain
          .getByRole('checkbox')
          .or(habitsMain.getByRole('button', { name: /check|complete|done|log/i })),
      })
      .last();
    const checkBtn = linkedHabitRow
      .getByRole('checkbox')
      .or(linkedHabitRow.getByRole('button', { name: /check|complete|done|log/i }))
      .first();
    await expect(checkBtn).toBeVisible();
    await checkBtn.click();
    await navigateTo(page, 'Goals');

    const goalsAfterMain = page.getByRole('main');
    const goalCardAfter = goalsAfterMain
      .locator('li, [role="listitem"], article, section, div')
      .filter({ hasText: goalTitle })
      .filter({
        has: goalsAfterMain
          .getByRole('checkbox')
          .or(goalsAfterMain.getByRole('button', { name: /complete|done|toggle|check/i })),
      })
      .last();
    const completeBtn = goalCardAfter
      .getByRole('checkbox')
      .or(goalCardAfter.getByRole('button', { name: /complete|done|toggle|check/i }))
      .first();
    await expect(completeBtn).toBeVisible();
    await completeBtn.click();

    const reloadedGoals = await reloadAndNavigate(page, 'Goals');
    await expect(reloadedGoals.getByText(goalTitle).first()).toBeVisible();
    const persistedGoalCard = reloadedGoals
      .locator('li, [role="listitem"], article, section, div')
      .filter({ hasText: goalTitle })
      .filter({
        has: reloadedGoals
          .locator('[aria-checked="true"], [aria-pressed="true"], input:checked')
          .or(reloadedGoals.getByText(/completed|done/i)),
      })
      .last();
    await expect(persistedGoalCard).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T4-07: Today Coverflow Jump + Quote-to-Notes + Food Coach Loop', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await expectSeededToday(page);

    const todayMain = page.getByRole('main');
    const saveQuoteBtn = todayMain
      .getByRole('button', { name: /save\s+to\s+notes/i })
      .first();
    await expect(saveQuoteBtn).toBeVisible();
    const quoteCard = await findQuoteCard(todayMain, saveQuoteBtn);
    const nextQuoteBtn = quoteCard
      .getByRole('button', { name: /^next(?:\s+quote)?$/i })
      .first();
    if (await nextQuoteBtn.isVisible().catch(() => false)) {
      await nextQuoteBtn.click();
    }
    const rawQuote = (await readQuoteText(quoteCard))
      .replace(/save\s+to\s+notes|next/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    const snippet = rawQuote.split(' ').filter((w) => w.length >= 3).slice(0, 3).join(' ');
    expect(snippet.length).toBeGreaterThanOrEqual(8);
    await saveQuoteBtn.click();

    const coverflowNext = todayMain
      .getByRole('button', { name: /next\s*(?:slide|tracker|card)/i })
      .first();
    let jumped = false;
    for (let step = 0; step < 8; step += 1) {
      const goalsJump = todayMain
        .getByRole('button', { name: /\bopen\s*goals\b|\bjump\s*to\s*goals\b|\bgoals\b/i })
        .first();
      if (await goalsJump.isVisible().catch(() => false)) {
        await goalsJump.click();
        if (await getSectionHeading(page, /goals|2027/i).isVisible().catch(() => false)) {
          jumped = true;
          break;
        }
      }
      if (await coverflowNext.isVisible().catch(() => false)) {
        await coverflowNext.click();
      }
    }
    expect(jumped).toBe(true);

    await navigateTo(page, 'Today');
    const backTodayMain = page.getByRole('main');
    const mealInput = backTodayMain
      .getByPlaceholder(/meal|food|snack|breakfast|lunch|dinner/i)
      .or(backTodayMain.getByLabel(/meal|food/i))
      .first();
    if (await mealInput.isVisible().catch(() => false)) {
      await mealInput.fill('Berry Quinoa Bowl');
      const logMealBtn = backTodayMain
        .getByRole('button', { name: /log\s*meal|add\s*meal|add\s*food|\+\s*meal/i })
        .first();
      if (await logMealBtn.isVisible().catch(() => false)) {
        await logMealBtn.click();
      } else {
        await mealInput.press('Enter');
      }
      await expect(backTodayMain.getByText('Berry Quinoa Bowl').first()).toBeVisible();
    }

    const sugarFreeToggle = backTodayMain
      .getByRole('switch', { name: /sugar[- ]?free/i })
      .or(backTodayMain.getByRole('checkbox', { name: /sugar[- ]?free/i }))
      .or(backTodayMain.getByRole('button', { name: /sugar[- ]?free/i }))
      .first();
    if (await sugarFreeToggle.isVisible().catch(() => false)) {
      const checked = await sugarFreeToggle.getAttribute('aria-checked');
      const pressed = await sugarFreeToggle.getAttribute('aria-pressed');
      if (checked !== 'true' && pressed !== 'true') {
        await sugarFreeToggle.click();
      }
    }

    await navigateTo(page, 'Coaches');
    const coachesMain = page.getByRole('main');
    await expect(coachesMain.getByText(/not\s+medical\s+advice/i).first()).toBeVisible();
    const foodCoachCard = await findCardByHeading(coachesMain, /food\s+coach|nutrition/i);
    await expect(foodCoachCard).toBeVisible();
    expect(await foodCoachCard.innerText()).not.toMatch(/\b(?:NaN|undefined)\b/);

    await navigateTo(page, 'Notes');
    const notesMain = page.getByRole('main');
    const searchBox = notesMain
      .getByRole('searchbox')
      .or(notesMain.getByPlaceholder(/search/i))
      .or(notesMain.getByLabel(/search/i))
      .first();
    await searchBox.fill(snippet);
    await expect(notesMain.getByText(snippet).first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T4-08: Profile Customization, Backup Export, Reset & Restore', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    await navigateTo(page, 'Me');
    const meMain = page.getByRole('main');
    await expect(getSectionHeading(page, /\bme\b|profile/i)).toBeVisible();

    const nameInput = meMain
      .getByLabel(/name|display\s*name|profile\s*name/i)
      .or(meMain.getByPlaceholder(/your\s*name|name/i))
      .first();
    await expect(nameInput).toBeVisible();
    await nameInput.fill('Maya Bloom');

    const waterTargetInput = meMain
      .getByLabel(/water.*target|daily\s*water/i)
      .first();
    await expect(waterTargetInput).toBeVisible();
    await waterTargetInput.fill('2750');

    const initialTheme = (
      await getStoredState<{ profile?: { theme?: string } }>(page)
    )?.profile?.theme;
    const themeControls = meMain
      .getByRole('button', {
        name: /magenta|plum|rose|berry|midnight|velvet|blossom|sunset|orchid/i,
      })
      .or(
        meMain.getByRole('radio', {
          name: /magenta|plum|rose|berry|midnight|velvet|blossom|sunset|orchid/i,
        })
      );
    const themeCount = await themeControls.count();
    let chosenThemeLabel = '';
    for (let i = 0; i < themeCount; i += 1) {
      const btn = themeControls.nth(i);
      const pressed = await btn.getAttribute('aria-pressed');
      const checked = await btn.getAttribute('aria-checked');
      const nativeChecked = await btn.isChecked().catch(() => false);
      if (pressed !== 'true' && checked !== 'true' && !nativeChecked) {
        chosenThemeLabel = (
          (await btn.getAttribute('aria-label')) || (await btn.innerText())
        ).trim();
        await btn.click();
        break;
      }
    }
    expect(chosenThemeLabel.length).toBeGreaterThan(0);

    const saveBtn = meMain
      .getByRole('button', { name: /save\s*(?:profile|targets?|changes)?/i })
      .first();
    if (await saveBtn.isVisible().catch(() => false)) {
      await saveBtn.click();
    }

    await expect
      .poll(async () => {
        const s = JSON.stringify(await getStoredState(page));
        return s.includes('Maya Bloom') && s.includes('2750');
      })
      .toBe(true);

    const exported = await exportBackupJson(page);
    expect(exported.raw).toContain('Maya Bloom');
    expect(exported.raw).toContain('2750');

    await triggerAndConfirmReset(page);
    await expect
      .poll(async () => {
        const s = JSON.stringify(await getStoredState(page));
        return !s.includes('Maya Bloom');
      })
      .toBe(true);

    await importBackupJson(page, exported.raw);

    await expect
      .poll(async () => {
        const s = JSON.stringify(await getStoredState(page));
        return s.includes('Maya Bloom') && s.includes('2750');
      })
      .toBe(true);

    const reloadedMe = await reloadAndNavigate(page, 'Me');
    await expect(
      reloadedMe
        .getByLabel(/name|display\s*name|profile\s*name/i)
        .or(reloadedMe.getByPlaceholder(/your\s*name|name/i))
        .first()
    ).toHaveValue('Maya Bloom');
    await expect(
      reloadedMe.getByLabel(/water.*target|daily\s*water/i).first()
    ).toHaveValue('2750');
    const escapedTheme = chosenThemeLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const selectedThemeControl = reloadedMe
      .getByRole('button', { name: new RegExp(escapedTheme, 'i') })
      .or(reloadedMe.getByRole('radio', { name: new RegExp(escapedTheme, 'i') }))
      .first();
    await expect(selectedThemeControl).toBeVisible();
    const pressedAfter = await selectedThemeControl.getAttribute('aria-pressed');
    const checkedAfter = await selectedThemeControl.getAttribute('aria-checked');
    const nativeCheckedAfter = await selectedThemeControl.isChecked().catch(() => false);
    if (pressedAfter !== null) {
      expect(pressedAfter).toBe('true');
    } else if (checkedAfter !== null) {
      expect(checkedAfter).toBe('true');
    } else if (
      (await selectedThemeControl.evaluate((el) => el.tagName.toLowerCase())) === 'input'
    ) {
      expect(nativeCheckedAfter).toBe(true);
    }
    const persistedTheme = (
      await getStoredState<{ profile?: { theme?: string } }>(page)
    )?.profile?.theme;
    expect(persistedTheme).toBeTruthy();
    if (initialTheme) {
      expect(persistedTheme).not.toBe(initialTheme);
    }

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });
});
