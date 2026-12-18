import { Buffer } from 'node:buffer';
import { expect, test, type Dialog, type Locator, type Page } from '@playwright/test';
import {
  assertNoHorizontalOverflow,
  attachConsoleErrorGuard,
  expectSeededToday,
  formatDateLabels,
  getSectionHeading,
  getStoredState,
  gotoApp,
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

  const ariaHours = main.locator('[aria-label*="hour" i]').first();
  if ((await ariaHours.count()) > 0) {
    const label = (await ariaHours.getAttribute('aria-label')) ?? '';
    const m = label.match(/(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?/i);
    if (m) {
      return Number.parseFloat(m[1]);
    }
  }

  const text = await main.innerText();
  const match = text.match(/\b(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?\b/i);
  if (!match) {
    throw new Error(`Could not extract sleep hours from "${text}"`);
  }
  return Number.parseFloat(match[1]);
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
    const saveBtn = formScope
      .getByRole('button', { name: /^(?:add|save|create|done)$/i })
      .first();
    await saveBtn.click();
  }

  await expect(main.getByText(title)).toBeVisible();
}

async function createHabitItem(
  page: Page,
  name: string,
  targetDays = 5
): Promise<void> {
  const main = page.getByRole('main');
  const addBtn = main
    .getByRole('button', { name: /\b(?:add|new|create)\b.*habit|^\+\s*habit/i })
    .first();
  await expect(addBtn).toBeVisible();
  await addBtn.click();

  const scope = await getFormScope(page);
  const nameInput = scope
    .getByLabel(/name|title|habit/i)
    .or(scope.getByPlaceholder(/habit|name|title/i))
    .or(scope.getByRole('textbox').first())
    .first();
  await expect(nameInput).toBeVisible();
  await nameInput.fill(name);

  const targetInput = scope
    .getByLabel(/target|days/i)
    .or(scope.getByRole('spinbutton').first())
    .first();
  if (await targetInput.isVisible().catch(() => false)) {
    await targetInput.fill(String(targetDays));
  }

  const saveBtn = scope
    .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+habit)?$/i })
    .first();
  await expect(saveBtn).toBeVisible();
  await saveBtn.click();

  await expect(main.getByText(name)).toBeVisible();
}

async function createNoteItem(
  page: Page,
  title: string,
  body: string,
  tag: string
): Promise<void> {
  const main = page.getByRole('main');
  const addBtn = main
    .getByRole('button', { name: /\b(?:add|new|create)\b.*note|^\+\s*note|\bnew\b/i })
    .first();
  await expect(addBtn).toBeVisible();
  await addBtn.click();

  const scope = await getFormScope(page);
  const titleInput = scope
    .getByLabel(/title/i)
    .or(scope.getByPlaceholder(/title/i))
    .or(scope.getByRole('textbox').first())
    .first();
  await expect(titleInput).toBeVisible();
  await titleInput.fill(title);

  const bodyInput = scope
    .getByLabel(/body|content|note|text/i)
    .or(scope.getByPlaceholder(/write|note|content|body/i))
    .or(scope.locator('textarea').first())
    .first();
  await expect(bodyInput).toBeVisible();
  await bodyInput.fill(body);

  const tagInput = scope
    .getByLabel(/tags?/i)
    .or(scope.getByPlaceholder(/tags?/i))
    .first();
  if (await tagInput.isVisible().catch(() => false)) {
    await tagInput.fill(tag);
    await tagInput.press('Enter').catch(() => {});
  }

  const saveBtn = scope
    .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+note)?$/i })
    .first();
  await expect(saveBtn).toBeVisible();
  await saveBtn.click();
}

test.describe('Tier 3: Cross-Feature Pairwise Interactions', () => {
  test('T3-01 [P-F2xF10]: Save daily quote on Today appears in searchable Notes and persists on reload', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await expectSeededToday(page);

    const main = page.getByRole('main');
    const saveQuoteBtn = main
      .getByRole('button', { name: /save\s+to\s+notes/i })
      .first();
    await expect(saveQuoteBtn).toBeVisible();

    const quoteCard = await findQuoteCard(main, saveQuoteBtn);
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

    const words = rawQuote.split(' ').filter((w) => w.length >= 3);
    const searchSnippet = words.slice(0, 3).join(' ') || rawQuote.slice(0, 14);
    expect(searchSnippet.length).toBeGreaterThanOrEqual(8);

    await saveQuoteBtn.click();
    await expect
      .poll(async () => JSON.stringify(await getStoredState(page)))
      .toContain(searchSnippet);

    await navigateTo(page, 'Notes');
    const notesMain = page.getByRole('main');
    await expect(getSectionHeading(page, /notes/i)).toBeVisible();

    const searchBox = notesMain
      .getByRole('searchbox')
      .or(notesMain.getByPlaceholder(/search/i))
      .or(notesMain.getByLabel(/search/i))
      .first();
    await expect(searchBox).toBeVisible();
    await searchBox.fill(searchSnippet);
    await expect(notesMain.getByText(searchSnippet).first()).toBeVisible();

    const reloadedMain = await reloadAndNavigate(page, 'Notes');
    const reloadedSearch = reloadedMain
      .getByRole('searchbox')
      .or(reloadedMain.getByPlaceholder(/search/i))
      .or(reloadedMain.getByLabel(/search/i))
      .first();
    await reloadedSearch.fill(searchSnippet);
    await expect(reloadedMain.getByText(searchSnippet).first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T3-02 [P-F4xF11]: Logging hydration and sugar-free streak on Today updates Food Coach tips', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    await navigateTo(page, 'Coaches');
    const coachesMain = page.getByRole('main');
    await expect(coachesMain.getByText(/not\s+medical\s+advice/i).first()).toBeVisible();
    const foodCoachCard = await findCardByHeading(coachesMain, /food\s+coach|nutrition/i);
    const baselineFoodCoachText = (await foodCoachCard.innerText())
      .replace(/\s+/g, ' ')
      .trim();

    await navigateTo(page, 'Today');
    const todayMain = page.getByRole('main');
    const waterCard = await findCardByHeading(
      todayMain,
      /food\s*(?:&|and)?\s*water|water|hydration/i
    );
    const addBottleBtn = todayMain.getByRole('button', { name: /\+\s*bottle/i }).first();
    await expect(addBottleBtn).toBeVisible();

    for (let i = 0; i < 5; i += 1) {
      const currentMl = await readWaterMl(waterCard);
      if (currentMl >= 2500) {
        break;
      }
      await addBottleBtn.click();
    }
    await expect.poll(() => readWaterMl(waterCard)).toBeGreaterThanOrEqual(2000);

    const mealInput = todayMain
      .getByPlaceholder(/meal|food|snack|breakfast|lunch|dinner/i)
      .or(todayMain.getByLabel(/meal|food/i))
      .first();
    if (await mealInput.isVisible().catch(() => false)) {
      await mealInput.fill('Mediterranean Lentil Bowl');
      const logMealBtn = todayMain
        .getByRole('button', { name: /log\s*meal|add\s*meal|add\s*food|\+\s*meal/i })
        .first();
      if (await logMealBtn.isVisible().catch(() => false)) {
        await logMealBtn.click();
      } else {
        await mealInput.press('Enter');
      }
      await expect(todayMain.getByText('Mediterranean Lentil Bowl').first()).toBeVisible();
    }

    const sugarFreeControl = todayMain
      .getByRole('switch', { name: /sugar[- ]?free/i })
      .or(todayMain.getByRole('checkbox', { name: /sugar[- ]?free/i }))
      .or(todayMain.getByRole('button', { name: /sugar[- ]?free/i }))
      .first();
    if (await sugarFreeControl.isVisible().catch(() => false)) {
      const checked = await sugarFreeControl.getAttribute('aria-checked');
      const pressed = await sugarFreeControl.getAttribute('aria-pressed');
      if (checked !== 'true' && pressed !== 'true') {
        await sugarFreeControl.click();
      }
    }

    await navigateTo(page, 'Coaches');
    const updatedCoachesMain = page.getByRole('main');
    await expect(
      updatedCoachesMain.getByText(/not\s+medical\s+advice/i).first()
    ).toBeVisible();
    const updatedFoodCard = await findCardByHeading(
      updatedCoachesMain,
      /food\s+coach|nutrition/i
    );
    const updatedFoodCoachText = (await updatedFoodCard.innerText())
      .replace(/\s+/g, ' ')
      .trim();

    expect(updatedFoodCoachText).not.toMatch(/\b(?:NaN|undefined)\b/);
    expect(updatedFoodCoachText).not.toBe(baselineFoodCoachText);

    const reloadedMain = await reloadAndNavigate(page, 'Coaches');
    await expect(reloadedMain.getByText(/not\s+medical\s+advice/i).first()).toBeVisible();
    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T3-03 [P-F5xF11]: Adjusting Sleep dial/log between 5h and 8h updates Sleep Coach tips', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    await navigateTo(page, 'Sleep');
    const sleepMain = page.getByRole('main');

    const exactTimesBtn5h = sleepMain
      .getByRole('button', { name: /exact\s*times/i })
      .or(sleepMain.getByRole('tab', { name: /exact\s*times/i }))
      .first();
    if (await exactTimesBtn5h.isVisible().catch(() => false)) {
      const pressed = await exactTimesBtn5h.getAttribute('aria-pressed');
      const selected = await exactTimesBtn5h.getAttribute('aria-selected');
      if (pressed !== 'true' && selected !== 'true') {
        await exactTimesBtn5h.click();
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
    if (
      (await bedtimeInput.isVisible().catch(() => false)) &&
      (await wakeInput.isVisible().catch(() => false))
    ) {
      await bedtimeInput.fill('02:00');
      await wakeInput.fill('07:00');
    } else {
      const slider = sleepMain.getByRole('slider').first();
      await expect(slider).toBeVisible();
      await slider.focus();
      for (let i = 0; i < 46; i += 1) {
        const hrs = await readSleepHours(sleepMain);
        if (hrs <= 5.1) {
          break;
        }
        await slider.press('ArrowLeft');
      }
    }

    const logSleepBtn = sleepMain
      .getByRole('button', { name: /log\s*sleep|save\s*(?:sleep|entry|tonight)/i })
      .first();
    if (await logSleepBtn.isVisible().catch(() => false)) {
      await logSleepBtn.click();
    }

    await expect.poll(() => readSleepHours(sleepMain)).toBeLessThanOrEqual(5.5);

    await navigateTo(page, 'Coaches');
    const coachesMain = page.getByRole('main');
    await expect(coachesMain.getByText(/not\s+medical\s+advice/i).first()).toBeVisible();
    const sleepCoachCard5h = await findCardByHeading(coachesMain, /sleep\s+coach/i);
    const sleepTip5h = (await sleepCoachCard5h.innerText()).replace(/\s+/g, ' ').trim();
    expect(sleepTip5h).not.toMatch(/\b(?:NaN|undefined)\b/);

    await navigateTo(page, 'Sleep');
    const sleepMain8h = page.getByRole('main');

    const exactTimesBtn8h = sleepMain8h
      .getByRole('button', { name: /exact\s*times/i })
      .or(sleepMain8h.getByRole('tab', { name: /exact\s*times/i }))
      .first();
    if (await exactTimesBtn8h.isVisible().catch(() => false)) {
      const pressed = await exactTimesBtn8h.getAttribute('aria-pressed');
      const selected = await exactTimesBtn8h.getAttribute('aria-selected');
      if (pressed !== 'true' && selected !== 'true') {
        await exactTimesBtn8h.click();
      }
    }

    const bedtime8h = sleepMain8h
      .getByLabel(/bed\s*time/i)
      .or(sleepMain8h.locator('input[type="time"]').first())
      .first();
    const wake8h = sleepMain8h
      .getByLabel(/wake\s*(?:up\s*)?time/i)
      .or(sleepMain8h.locator('input[type="time"]').nth(1))
      .first();
    if (
      (await bedtime8h.isVisible().catch(() => false)) &&
      (await wake8h.isVisible().catch(() => false))
    ) {
      await bedtime8h.fill('23:30');
      await wake8h.fill('07:30');
    } else {
      const slider8h = sleepMain8h.getByRole('slider').first();
      await expect(slider8h).toBeVisible();
      await slider8h.focus();
      for (let i = 0; i < 46; i += 1) {
        const hrs = await readSleepHours(sleepMain8h);
        if (hrs >= 7.9) {
          break;
        }
        await slider8h.press('ArrowRight');
      }
    }

    const logSleepBtn8h = sleepMain8h
      .getByRole('button', { name: /log\s*sleep|save\s*(?:sleep|entry|tonight)/i })
      .first();
    if (await logSleepBtn8h.isVisible().catch(() => false)) {
      await logSleepBtn8h.click();
    }

    await expect.poll(() => readSleepHours(sleepMain8h)).toBeGreaterThanOrEqual(7.5);

    await navigateTo(page, 'Coaches');
    const coachesMain8h = page.getByRole('main');
    const sleepCoachCard8h = await findCardByHeading(coachesMain8h, /sleep\s+coach/i);
    const sleepTip8h = (await sleepCoachCard8h.innerText()).replace(/\s+/g, ' ').trim();
    expect(sleepTip8h).not.toMatch(/\b(?:NaN|undefined)\b/);
    expect(sleepTip8h).not.toBe(sleepTip5h);

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T3-04 [P-F7xF9]: Linking a habit to a Top 10 for 2027 goal syncs habit check-off state', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const habitName = 'Hydrate Early 2027';
    const goalTitle = '2027 Wellness Milestone';

    await navigateTo(page, 'Habits');
    await createHabitItem(page, habitName, 5);

    await navigateTo(page, 'Goals');
    const goalsMain = page.getByRole('main');
    const addGoalBtn = goalsMain
      .getByRole('button', { name: /\b(?:add|new|create)\b.*goal|^\+\s*goal/i })
      .first();
    await expect(addGoalBtn).toBeVisible();
    await addGoalBtn.click();

    const scope = await getFormScope(page);
    const titleInput = scope
      .getByLabel(/title|goal/i)
      .or(scope.getByPlaceholder(/goal|title/i))
      .or(scope.getByRole('textbox').first())
      .first();
    await expect(titleInput).toBeVisible();
    await titleInput.fill(goalTitle);

    const habitSelect = scope
      .getByLabel(/link(?:ed)?\s*habit|habit/i)
      .or(scope.getByRole('combobox').filter({ hasText: /habit|none/i }))
      .first();
    if (await habitSelect.isVisible().catch(() => false)) {
      const tagName = await habitSelect.evaluate((el) => el.tagName.toLowerCase());
      if (tagName === 'select') {
        await habitSelect.selectOption({ label: habitName }).catch(async () => {
          const opts = await habitSelect.locator('option').allInnerTexts();
          const match = opts.find((o) => o.includes(habitName));
          if (match) {
            await habitSelect.selectOption({ label: match });
          }
        });
      } else {
        await habitSelect.click();
        await page.getByRole('option', { name: new RegExp(habitName, 'i') }).first().click();
      }
    } else {
      const habitCheckbox = scope
        .getByRole('checkbox', { name: new RegExp(habitName, 'i') })
        .first();
      if (await habitCheckbox.isVisible().catch(() => false)) {
        await habitCheckbox.check();
      }
    }

    const saveGoalBtn = scope
      .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+goal)?$/i })
      .first();
    await saveGoalBtn.click();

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
    if (!(await goalCard.getByText(habitName).isVisible().catch(() => false))) {
      const linkTrigger = goalCard
        .getByRole('combobox')
        .or(goalCard.getByRole('button', { name: /link\s*habit/i }))
        .first();
      if (await linkTrigger.isVisible().catch(() => false)) {
        const tagName = await linkTrigger.evaluate((el) => el.tagName.toLowerCase());
        if (tagName === 'select') {
          await linkTrigger.selectOption({ label: habitName });
        } else {
          await linkTrigger.click();
          await page
            .getByRole('option', { name: new RegExp(habitName, 'i') })
            .or(page.getByText(habitName))
            .first()
            .click();
        }
      }
    }

    const todayIso = formatDateLabels(new Date()).isoDate;
    const beforeGoalText = (await goalCard.innerText()).replace(/\s+/g, ' ').trim();
    const stateBeforeCheck = await getStoredState<{
      goals2027: Array<{
        id: string;
        title: string;
        progress: number;
        linkedHabitIds: string[];
      }>;
      habits: Array<{ id: string; title: string; completedDates: string[] }>;
    }>(page);
    const createdHabit = stateBeforeCheck?.habits.find((h) => h.title === habitName);
    const createdGoal = stateBeforeCheck?.goals2027.find((g) => g.title === goalTitle);
    expect(createdHabit).toBeTruthy();
    expect(createdGoal).toBeTruthy();
    expect(createdGoal!.linkedHabitIds).toContain(createdHabit!.id);
    expect(createdHabit!.completedDates).not.toContain(todayIso);
    const beforeGoalProgress = createdGoal!.progress;

    await navigateTo(page, 'Habits');
    const habitsMain = page.getByRole('main');
    const habitCard = habitsMain
      .locator('li, [role="listitem"], article, section, div')
      .filter({ hasText: habitName })
      .filter({
        has: habitsMain
          .getByRole('checkbox')
          .or(habitsMain.getByRole('button', { name: /check|complete|done|log/i })),
      })
      .last();
    const checkBtn = habitCard
      .getByRole('checkbox')
      .or(habitCard.getByRole('button', { name: /check|complete|done|log/i }))
      .first();
    await expect(checkBtn).toBeVisible();
    await checkBtn.click();

    await expect
      .poll(async () => {
        const st = await getStoredState<{
          habits: Array<{ id: string; completedDates: string[] }>;
        }>(page);
        return (
          st?.habits.find((h) => h.id === createdHabit!.id)?.completedDates.includes(todayIso) ??
          false
        );
      })
      .toBe(true);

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
    await expect(goalCardAfter).toBeVisible();
    await expect(goalCardAfter.getByText(habitName).first()).toBeVisible();

    const afterGoalText = (await goalCardAfter.innerText()).replace(/\s+/g, ' ').trim();
    const stateAfterCheck = await getStoredState<{
      goals2027: Array<{
        id: string;
        title: string;
        progress: number;
        linkedHabitIds: string[];
      }>;
      habits: Array<{ id: string; title: string; completedDates: string[] }>;
    }>(page);
    const goalAfter = stateAfterCheck?.goals2027.find((g) => g.id === createdGoal!.id);
    expect(
      afterGoalText !== beforeGoalText || (goalAfter?.progress ?? 0) > beforeGoalProgress
    ).toBe(true);

    const reloadedGoals = await reloadAndNavigate(page, 'Goals');
    await expect(reloadedGoals.getByText(goalTitle).first()).toBeVisible();
    await expect(reloadedGoals.getByText(habitName).first()).toBeVisible();
    const reloadedState = await getStoredState<{
      goals2027: Array<{ id: string; linkedHabitIds: string[] }>;
      habits: Array<{ id: string; completedDates: string[] }>;
    }>(page);
    expect(
      reloadedState?.habits
        .find((h) => h.id === createdHabit!.id)
        ?.completedDates.includes(todayIso)
    ).toBe(true);
    expect(
      reloadedState?.goals2027
        .find((g) => g.id === createdGoal!.id)
        ?.linkedHabitIds.includes(createdHabit!.id)
    ).toBe(true);

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T3-05 [P-F12xF4]: Updating daily water and steps targets in Me updates Today tracker goals', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    await navigateTo(page, 'Me');
    const meMain = page.getByRole('main');

    const waterTargetInput = meMain
      .getByLabel(/water.*target|daily\s*water/i)
      .first();
    await expect(waterTargetInput).toBeVisible();
    await waterTargetInput.fill('3000');

    const stepsTargetInput = meMain
      .getByLabel(/steps?.*target|daily\s*steps?/i)
      .first();
    await expect(stepsTargetInput).toBeVisible();
    await stepsTargetInput.fill('12000');

    const saveBtn = meMain
      .getByRole('button', { name: /save\s*(?:profile|targets?|changes)?/i })
      .first();
    if (await saveBtn.isVisible().catch(() => false)) {
      await saveBtn.click();
    }

    await expect
      .poll(async () => {
        const s = JSON.stringify(await getStoredState(page));
        return s.includes('3000') && s.includes('12000');
      })
      .toBe(true);

    await navigateTo(page, 'Today');
    const todayMain = page.getByRole('main');
    await expect(todayMain.getByText(/3,?000\s*ml/i).first()).toBeVisible();
    await expect(todayMain.getByText(/12,?000/i).first()).toBeVisible();

    const waterCard = await findCardByHeading(
      todayMain,
      /food\s*(?:&|and)?\s*water|water|hydration/i
    );
    const beforeMl = await readWaterMl(waterCard);
    await todayMain.getByRole('button', { name: /\+\s*bottle/i }).first().click();
    await expect.poll(() => readWaterMl(waterCard)).toBe(beforeMl + 500);

    const reloadedToday = await reloadAndNavigate(page, 'Today');
    await expect(reloadedToday.getByText(/3,?000\s*ml/i).first()).toBeVisible();
    await expect(reloadedToday.getByText(/12,?000/i).first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T3-06 [P-F6xF1]: Quick-adding recurring NLP event persists across Week, Month, and reload', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    await navigateTo(page, 'My Week');
    const weekMain = page.getByRole('main');

    const quickAddInput = weekMain
      .getByPlaceholder(/quick|dentist|pilates|add\s*event/i)
      .or(weekMain.getByLabel(/quick\s*add/i))
      .first();
    await expect(quickAddInput).toBeVisible();
    await quickAddInput.fill('pilates every Mon Wed 8am');

    const addEventBtn = weekMain
      .getByRole('button', { name: /^(?:add|schedule|create|\+)$/i })
      .first();
    if (await addEventBtn.isVisible().catch(() => false)) {
      await addEventBtn.click();
    } else {
      await quickAddInput.press('Enter');
    }

    await expect
      .poll(() => weekMain.getByText(/pilates/i).count())
      .toBeGreaterThanOrEqual(2);

    const monthBtn = weekMain.getByRole('button', { name: /^month$/i }).first();
    await expect(monthBtn).toBeVisible();
    await monthBtn.click();
    await expect(weekMain.getByText(/pilates/i).first()).toBeVisible();

    const weekBtn = weekMain.getByRole('button', { name: /^week$/i }).first();
    await expect(weekBtn).toBeVisible();
    await weekBtn.click();
    await expect
      .poll(() => weekMain.getByText(/pilates/i).count())
      .toBeGreaterThanOrEqual(2);

    const reloadedWeek = await reloadAndNavigate(page, 'My Week');
    await expect
      .poll(() => reloadedWeek.getByText(/pilates/i).count())
      .toBeGreaterThanOrEqual(2);
    await reloadedWeek.getByRole('button', { name: /^month$/i }).first().click();
    await expect(reloadedWeek.getByText(/pilates/i).first()).toBeVisible();

    const stored = JSON.stringify(await getStoredState(page));
    expect(stored.toLowerCase()).toContain('pilates');

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T3-07 [P-F8xF2]: Jumping from Today 3D Coverflow to Study and logging a timer session updates chart and storage', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await expectSeededToday(page);

    const todayMain = page.getByRole('main');
    const coverflowRegion = await findCardByHeading(
      todayMain,
      /jump\s*to|trackers|coverflow|focus/i
    );
    const nextSlideBtn = coverflowRegion
      .getByRole('button', { name: /next/i })
      .or(todayMain.getByRole('button', { name: /next\s*(?:slide|tracker|card)/i }))
      .first();

    let studyJumped = false;
    for (let step = 0; step < 8; step += 1) {
      const studyCardBtn = todayMain
        .getByRole('button', { name: /\bopen\s*study\b|\bjump\s*to\s*study\b|\bstudy\b/i })
        .or(todayMain.getByRole('link', { name: /\bstudy\b/i }))
        .first();
      if (await studyCardBtn.isVisible().catch(() => false)) {
        await studyCardBtn.click();
        if (await getSectionHeading(page, /study/i).isVisible().catch(() => false)) {
          studyJumped = true;
          break;
        }
      }
      if (await nextSlideBtn.isVisible().catch(() => false)) {
        await nextSlideBtn.click();
      }
    }
    expect(studyJumped).toBe(true);

    const studyMain = page.getByRole('main');
    await expect(getSectionHeading(page, /study/i)).toBeVisible();
    const beforeState = JSON.stringify(await getStoredState(page));

    const stopwatchTab = studyMain
      .getByRole('button', { name: /stopwatch/i })
      .or(studyMain.getByRole('tab', { name: /stopwatch/i }))
      .first();
    if (await stopwatchTab.isVisible().catch(() => false)) {
      await stopwatchTab.click();
    }

    const timerReadout = studyMain
      .locator('[aria-label*="timer" i], [role="timer"]')
      .or(studyMain.getByText(/\b\d{2}:\d{2}\b/))
      .first();
    await expect(timerReadout).toBeVisible();
    const initialTimerText = (await timerReadout.innerText()).trim();

    const startBtn = studyMain
      .getByRole('button', { name: /^(?:start|resume)(?:\s+timer)?$/i })
      .first();
    await expect(startBtn).toBeVisible();
    await startBtn.click();

    await expect
      .poll(async () => (await timerReadout.innerText()).trim(), { timeout: 6_000 })
      .not.toBe(initialTimerText);

    const stopOrLogBtn = studyMain
      .getByRole('button', { name: /stop\s*(?:&|and)?\s*log|log\s*session|stop|finish/i })
      .first();
    await expect(stopOrLogBtn).toBeVisible();
    await stopOrLogBtn.click();

    const logSessionBtn = studyMain
      .getByRole('button', { name: /log\s*session|save\s*session/i })
      .first();
    if (await logSessionBtn.isVisible().catch(() => false)) {
      await logSessionBtn.click();
    }

    await expect
      .poll(async () => JSON.stringify(await getStoredState(page)))
      .not.toBe(beforeState);

    const reloadedStudy = await reloadAndNavigate(page, 'Study');
    await expect(getSectionHeading(page, /study/i)).toBeVisible();
    await expect(reloadedStudy.locator('svg').first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T3-08 [P-F12xALL]: Multi-section mutations survive Export -> Reset -> Import roundtrip', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });

    const todoMarker = 'RT-Todo-Alpha';
    const habitMarker = 'RT-Habit-Beta';
    const noteMarker = 'RT-Note-Gamma';
    const goalMarker = 'RT-Goal-Delta';

    await addTodoItem(page, todoMarker);

    await navigateTo(page, 'Habits');
    await createHabitItem(page, habitMarker, 4);

    await navigateTo(page, 'Notes');
    await createNoteItem(page, noteMarker, 'Roundtrip verification note body', 'roundtrip');
    await expect(page.getByRole('main').getByText(noteMarker).first()).toBeVisible();

    await navigateTo(page, 'Goals');
    const goalsMain = page.getByRole('main');
    const addGoalBtn = goalsMain
      .getByRole('button', { name: /\b(?:add|new|create)\b.*goal|^\+\s*goal/i })
      .first();
    await addGoalBtn.click();
    const goalScope = await getFormScope(page);
    const goalInput = goalScope
      .getByLabel(/title|goal/i)
      .or(goalScope.getByPlaceholder(/goal|title/i))
      .or(goalScope.getByRole('textbox').first())
      .first();
    await goalInput.fill(goalMarker);
    await goalScope
      .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+goal)?$/i })
      .first()
      .click();
    await expect(goalsMain.getByText(goalMarker).first()).toBeVisible();

    await navigateTo(page, 'Me');
    const exported = await exportBackupJson(page);
    expect(exported.raw).toContain(todoMarker);
    expect(exported.raw).toContain(habitMarker);
    expect(exported.raw).toContain(noteMarker);
    expect(exported.raw).toContain(goalMarker);

    await triggerAndConfirmReset(page);
    await expect
      .poll(async () => {
        const s = JSON.stringify(await getStoredState(page));
        return !s.includes(todoMarker) && !s.includes(habitMarker);
      })
      .toBe(true);

    await navigateTo(page, 'Me');
    await importBackupJson(page, exported.raw);

    await expect
      .poll(async () => {
        const s = JSON.stringify(await getStoredState(page));
        return (
          s.includes(todoMarker) &&
          s.includes(habitMarker) &&
          s.includes(noteMarker) &&
          s.includes(goalMarker)
        );
      })
      .toBe(true);

    const reloadedToday = await reloadAndNavigate(page, 'Today');
    await expect(reloadedToday.getByText(todoMarker).first()).toBeVisible();

    await navigateTo(page, 'Habits');
    await expect(page.getByRole('main').getByText(habitMarker).first()).toBeVisible();

    await navigateTo(page, 'Notes');
    await expect(page.getByRole('main').getByText(noteMarker).first()).toBeVisible();

    await navigateTo(page, 'Goals');
    await expect(page.getByRole('main').getByText(goalMarker).first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T3-09 [P-F1xF9]: Reduced-motion mode keeps Today Coverflow/Water, Study Flip Cards, and Goals Life Wheel + completion functional', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true, reducedMotion: true });

    const reducedMotionActive = await page.evaluate(
      () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
    expect(reducedMotionActive).toBe(true);

    const todayMain = page.getByRole('main');
    const waterCard = await findCardByHeading(
      todayMain,
      /food\s*(?:&|and)?\s*water|water|hydration/i
    );
    const beforeMl = await readWaterMl(waterCard);
    await todayMain.getByRole('button', { name: /\+\s*glass/i }).first().click();
    await expect.poll(() => readWaterMl(waterCard)).toBe(beforeMl + 250);

    const coverflowNext = todayMain
      .getByRole('button', { name: /next\s*(?:slide|tracker|card)?/i })
      .first();
    if (await coverflowNext.isVisible().catch(() => false)) {
      await coverflowNext.click();
    }

    await navigateTo(page, 'Study');
    const studyMain = page.getByRole('main');
    const flipBtn = studyMain
      .getByRole('button', { name: /flip|details|front|back|exam/i })
      .first();
    await expect(flipBtn).toBeVisible();
    await flipBtn.click();

    await navigateTo(page, 'Goals');
    const goalsMain = page.getByRole('main');
    const bodySlice = goalsMain
      .getByRole('button', { name: /\bbody\b/i })
      .or(goalsMain.getByRole('tab', { name: /\bbody\b/i }))
      .first();
    const growthSlice = goalsMain
      .getByRole('button', { name: /\bgrowth\b/i })
      .or(goalsMain.getByRole('tab', { name: /\bgrowth\b/i }))
      .first();
    await expect(bodySlice).toBeVisible();
    await bodySlice.click();
    await expect(growthSlice).toBeVisible();
    await growthSlice.click();

    const beforeDoneCount =
      ((await getStoredState<{ goals2027: Array<{ done: boolean }> }>(page))?.goals2027 ?? [])
        .filter((g) => g.done).length;

    const goalToggle = goalsMain
      .getByRole('checkbox', { checked: false })
      .or(goalsMain.getByRole('button', { name: /complete|mark\s*done/i }))
      .first();
    await expect(goalToggle).toBeVisible();
    await goalToggle.click();

    await expect
      .poll(
        async () =>
          ((await getStoredState<{ goals2027: Array<{ done: boolean }> }>(page))?.goals2027 ?? [])
            .filter((g) => g.done).length
      )
      .toBeGreaterThan(beforeDoneCount);

    await reloadAndNavigate(page, 'Goals');
    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });

  test('T3-10 [P-F3xF2]: Completing Top 3 priority, to-dos, and supplements on Today dynamically increases Today dot-matrix daily progress %', async ({
    page,
  }) => {
    const assertNoErrors = attachConsoleErrorGuard(page);
    await gotoApp(page, { clearStorage: true });
    await expectSeededToday(page);

    const main = page.getByRole('main');
    const baselinePct = await readDotMatrixPercent(main);

    const priorityCard = await findCardByHeading(main, /top\s*3|priorit/i);
    const uncheckedPriority = priorityCard
      .locator('[aria-checked="false"], input[type="checkbox"]:not(:checked)')
      .first();
    if (await uncheckedPriority.isVisible().catch(() => false)) {
      await uncheckedPriority.click();
    } else {
      const priorityInput = priorityCard.getByRole('textbox').first();
      if (await priorityInput.isVisible().catch(() => false)) {
        await priorityInput.fill('Ship 2027 Blueprint');
        await priorityInput.press('Enter').catch(() => {});
      }
    }

    const todoTitle = 'Sync Progress Item';
    await addTodoItem(page, todoTitle);
    const todoRow = main
      .locator('li, [role="listitem"], article, div')
      .filter({ hasText: todoTitle })
      .filter({
        has: main
          .getByRole('checkbox')
          .or(main.getByRole('button', { name: /complete|toggle|done|check/i })),
      })
      .last();
    const todoCheck = todoRow
      .getByRole('checkbox')
      .or(todoRow.getByRole('button', { name: /complete|toggle|done|check/i }))
      .first();
    await expect(todoCheck).toBeVisible();
    await todoCheck.click();

    const suppCard = await findCardByHeading(main, /supplement/i);
    const takeBtn = suppCard
      .getByRole('button', { name: /^(?:take|taken|mark\s*taken)$/i })
      .filter({ hasNotText: /^taken$/i })
      .first();
    const fallbackTakeBtn = suppCard
      .locator('button[aria-pressed="false"]')
      .first();
    if (await takeBtn.isVisible().catch(() => false)) {
      await takeBtn.click();
    } else if (await fallbackTakeBtn.isVisible().catch(() => false)) {
      await fallbackTakeBtn.click();
    }

    await expect
      .poll(() => readDotMatrixPercent(main))
      .toBeGreaterThan(baselinePct);
    const afterPct = await readDotMatrixPercent(main);

    const reloadedMain = await reloadAndNavigate(page, 'Today');
    await expect(reloadedMain.getByText(todoTitle).first()).toBeVisible();
    await expect
      .poll(() => readDotMatrixPercent(reloadedMain))
      .toBeGreaterThanOrEqual(afterPct);

    await assertNoHorizontalOverflow(page);
    assertNoErrors();
  });
});
