import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  assertNoHorizontalOverflow,
  attachConsoleErrorGuard,
  getSectionHeading,
  getStatusRegion,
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
  if (!(await heading.isVisible().catch(() => false))) {
    return main;
  }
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

async function reloadAndEnsureSection(
  page: Page,
  section: Extract<SectionName, 'Notes' | 'Coaches' | 'Me'>,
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

async function getFormScope(page: Page): Promise<Locator> {
  const dialog = page.getByRole('dialog').last();
  if (await waitForDialogVisible(dialog)) {
    return dialog;
  }
  return page.getByRole('main');
}

async function acceptAnyConfirm(page: Page, trigger: Locator): Promise<void> {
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
      .getByRole('button', { name: /^(confirm|delete|remove|reset|yes|ok)$/i })
      .first();
    if (await waitForDialogVisible(confirmBtn, 1_000)) {
      await confirmBtn.click();
      await expect(confirmDialog).toBeHidden();
    }
  }
}

async function createNote(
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
    await tagInput.press('Enter');
  }

  const saveBtn = scope
    .getByRole('button', { name: /^(?:save|create|add|done)(?:\s+note)?$/i })
    .first();
  if (await saveBtn.isVisible().catch(() => false)) {
    await saveBtn.click();
  }
}

test.describe('F10: Searchable Notes (Tier 1)', () => {
  test('F10-T1-01: Notes section displays preloaded notes with search bar, tags, and pin indicators', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Notes');

    const main = page.getByRole('main');
    await expect(getSectionHeading(page, /notes/i)).toBeVisible();

    const searchInput = main
      .getByRole('searchbox')
      .or(main.getByPlaceholder(/search/i))
      .or(main.getByLabel(/search/i))
      .first();
    await expect(searchInput).toBeVisible();

    await expect(main.getByRole('button', { name: /pin|unpin/i }).first()).toBeVisible();
    await expect(main.getByRole('button', { name: /edit/i }).first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('F10-T1-02: Create a new note with title, body, and tag; verify it appears and persists after reload', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Notes');

    await createNote(
      page,
      '2027 Reading List',
      'Finish Designing Data-Intensive Applications.',
      'learning'
    );

    const main = page.getByRole('main');
    await expect(main.getByText('2027 Reading List').first()).toBeVisible();
    await expect(
      main.getByText('Finish Designing Data-Intensive Applications.').first()
    ).toBeVisible();
    await expect(main.getByText(/learning/i).first()).toBeVisible();
    expect(JSON.stringify(await getStoredState(page))).toContain('2027 Reading List');

    const reloadedMain = await reloadAndEnsureSection(page, 'Notes', /notes/i);
    await expect(reloadedMain.getByText('2027 Reading List').first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('F10-T1-03: Edit an existing note content and tags; verify changes persist', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Notes');

    const main = page.getByRole('main');
    const editBtn = main.getByRole('button', { name: /edit/i }).first();
    await expect(editBtn).toBeVisible();
    await editBtn.click();

    const scope = await getFormScope(page);
    const bodyInput = scope
      .getByLabel(/body|content|note|text/i)
      .or(scope.getByPlaceholder(/write|note|content|body/i))
      .or(scope.locator('textarea').first())
      .first();
    await expect(bodyInput).toBeVisible();
    await bodyInput.fill('Updated focus reflection for 2027 Q1');

    const tagInput = scope
      .getByLabel(/tags?/i)
      .or(scope.getByPlaceholder(/tags?/i))
      .first();
    if (await tagInput.isVisible().catch(() => false)) {
      await tagInput.fill('focus2027');
      await tagInput.press('Enter');
    }

    const saveBtn = scope
      .getByRole('button', { name: /^(?:save|update|done)(?:\s+note)?$/i })
      .first();
    if (await saveBtn.isVisible().catch(() => false)) {
      await saveBtn.click();
    }

    await expect(
      main.getByText('Updated focus reflection for 2027 Q1').first()
    ).toBeVisible();
    expect(JSON.stringify(await getStoredState(page))).toContain(
      'Updated focus reflection for 2027 Q1'
    );

    const reloadedMain = await reloadAndEnsureSection(page, 'Notes', /notes/i);
    await expect(
      reloadedMain.getByText('Updated focus reflection for 2027 Q1').first()
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('F10-T1-04: Pin/unpin a note (keeps pinned notes prioritized) and delete a note', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Notes');

    await createNote(page, 'Zebra Unpinned Note', 'First unpinned body', 'general');
    await createNote(page, 'Alpha Pin Target Note', 'Second note to pin', 'priority');

    const main = page.getByRole('main');
    const getNoteCard = (title: string): Locator =>
      main
        .locator('article, section, li, div')
        .filter({ hasText: title })
        .filter({ has: main.getByRole('button', { name: /pin|unpin/i }) })
        .last();

    const alphaCard = getNoteCard('Alpha Pin Target Note');
    const pinBtn = alphaCard.getByRole('button', { name: /pin|unpin/i }).first();
    await expect(pinBtn).toBeVisible();

    const beforePressed = await pinBtn.getAttribute('aria-pressed');
    if (beforePressed !== 'true') {
      await pinBtn.click();
    }

    await expect
      .poll(async () => {
        const pressed = await getNoteCard('Alpha Pin Target Note')
          .getByRole('button', { name: /pin|unpin/i })
          .first()
          .getAttribute('aria-pressed');
        const label = await getNoteCard('Alpha Pin Target Note')
          .getByRole('button', { name: /pin|unpin/i })
          .first()
          .innerText()
          .catch(() => '');
        return pressed === 'true' || /unpin/i.test(label);
      })
      .toBe(true);

    const alphaBox = await getNoteCard('Alpha Pin Target Note').boundingBox();
    const zebraBox = await getNoteCard('Zebra Unpinned Note').boundingBox();
    expect(alphaBox).not.toBeNull();
    expect(zebraBox).not.toBeNull();
    if (alphaBox !== null && zebraBox !== null) {
      const alphaBeforeZebra =
        alphaBox.y < zebraBox.y - 12 ||
        (Math.abs(alphaBox.y - zebraBox.y) <= 12 && alphaBox.x <= zebraBox.x);
      expect(
        alphaBeforeZebra,
        `Expected pinned note Alpha (${alphaBox.x}, ${alphaBox.y}) to precede unpinned note Zebra (${zebraBox.x}, ${zebraBox.y})`
      ).toBe(true);
    }

    const deleteBtn = getNoteCard('Zebra Unpinned Note')
      .getByRole('button', { name: /delete|remove/i })
      .first();
    await acceptAnyConfirm(page, deleteBtn);

    await expect(main.getByText('Zebra Unpinned Note')).toHaveCount(0);
    expect(JSON.stringify(await getStoredState(page))).not.toContain('Zebra Unpinned Note');

    const reloadedMain = await reloadAndEnsureSection(page, 'Notes', /notes/i);
    await expect(reloadedMain.getByText('Zebra Unpinned Note')).toHaveCount(0);
    await expect(reloadedMain.getByText('Alpha Pin Target Note').first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('F10-T1-05: Live search filters notes in real time by title, body text, or tag', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Notes');

    await createNote(page, 'Alpha Blueprint', 'UniqueBodyToken77', 'architecture');
    await createNote(page, 'Beta Journal', 'Morning gratitude notes', 'wellness');

    const main = page.getByRole('main');
    const searchInput = main
      .getByRole('searchbox')
      .or(main.getByPlaceholder(/search/i))
      .or(main.getByLabel(/search/i))
      .first();
    await expect(searchInput).toBeVisible();

    await searchInput.fill('Alpha Blueprint');
    await expect(main.getByText('Alpha Blueprint').first()).toBeVisible();
    await expect(main.getByText('Beta Journal')).toHaveCount(0);

    await searchInput.fill('UniqueBodyToken77');
    await expect(main.getByText('Alpha Blueprint').first()).toBeVisible();
    await expect(main.getByText('Beta Journal')).toHaveCount(0);

    await searchInput.fill('wellness');
    await expect(main.getByText('Beta Journal').first()).toBeVisible();
    await expect(main.getByText('Alpha Blueprint')).toHaveCount(0);

    await searchInput.fill('');
    await expect(main.getByText('Alpha Blueprint').first()).toBeVisible();
    await expect(main.getByText('Beta Journal').first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });
});

test.describe('F11: Rule-Based Sleep & Food Coaches (Tier 1)', () => {
  test('F11-T1-01: Coaches view renders both Sleep Coach and Food Coach sections with data-driven tips', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Coaches');

    const main = page.getByRole('main');
    await expect(getSectionHeading(page, /coaches?/i)).toBeVisible();
    await expect(main.getByText(/sleep\s*coach/i).first()).toBeVisible();
    await expect(main.getByText(/food\s*coach|nutrition\s*coach/i).first()).toBeVisible();

    const text = (await main.innerText()).trim();
    expect(text.length).toBeGreaterThan(40);
    expect(text).not.toMatch(/\b(NaN|undefined)\b/);

    await assertNoHorizontalOverflow(page);
  });

  test('F11-T1-02: Prominent "Not medical advice" disclaimer is visible in Coaches view', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Coaches');

    const main = page.getByRole('main');
    const disclaimer = main.getByText(/not\s+medical\s+advice/i).first();
    await expect(disclaimer).toBeVisible();

    const box = await disclaimer.boundingBox();
    expect(box).not.toBeNull();
    if (box !== null) {
      expect(box.width).toBeGreaterThan(20);
      expect(box.height).toBeGreaterThan(8);
    }

    await assertNoHorizontalOverflow(page);
  });

  test('F11-T1-03: Sleep Coach tips reflect current logged sleep hours and consistency', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    await navigateTo(page, 'Coaches');
    const initialSleepCard = await findCardByHeading(page.getByRole('main'), /sleep\s*coach/i);
    const initialSleepCoachText = (await initialSleepCard.innerText()).trim();

    await navigateTo(page, 'Sleep');
    const sleepMain = page.getByRole('main');
    const beforeSleepStateJson = JSON.stringify(await getStoredState(page));
    const slider = sleepMain.getByRole('slider').first();
    if (await slider.isVisible().catch(() => false)) {
      await slider.focus();
      await slider.press('Home');
    }

    const logBtn = sleepMain
      .getByRole('button', { name: /log\s*sleep|save\s*(?:sleep|entry|tonight)/i })
      .first();
    await expect(logBtn).toBeVisible();
    await logBtn.click();

    await expect
      .poll(async () => JSON.stringify(await getStoredState(page)))
      .not.toBe(beforeSleepStateJson);

    await navigateTo(page, 'Coaches');
    const coachesMain = page.getByRole('main');
    const updatedSleepCard = await findCardByHeading(coachesMain, /sleep\s*coach/i);
    const updatedSleepCoachText = (await updatedSleepCard.innerText()).trim();
    expect(updatedSleepCoachText).not.toMatch(/\b(NaN|undefined)\b/);
    expect(updatedSleepCoachText).not.toBe(initialSleepCoachText);
    expect(updatedSleepCoachText).toMatch(
      /recover|rest|short|low|bedtime|wind[\s-]*down|earlier|nap|consistency|sleep/i
    );
    await expect(coachesMain.getByText(/not\s+medical\s+advice/i).first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('F11-T1-04: Food Coach tips reflect current logged hydration (ml) and sugar-free streak', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });

    await navigateTo(page, 'Today');
    const todayMain = page.getByRole('main');
    const bottleBtn = todayMain.getByRole('button', { name: /\+?\s*bottle/i }).first();
    await expect(bottleBtn).toBeVisible();
    await bottleBtn.click();
    await bottleBtn.click();

    const sugarToggle = todayMain
      .getByRole('button', { name: /sugar[\s-]*free/i })
      .or(todayMain.getByRole('checkbox', { name: /sugar[\s-]*free/i }))
      .or(todayMain.getByRole('switch', { name: /sugar[\s-]*free/i }))
      .first();
    if (await sugarToggle.isVisible().catch(() => false)) {
      await sugarToggle.click();
    }

    await navigateTo(page, 'Coaches');
    const coachesMain = page.getByRole('main');
    const text = await coachesMain.innerText();
    expect(text).not.toMatch(/\b(NaN|undefined)\b/);
    expect(text).toMatch(/ml|hydrat|water|sugar/i);

    await assertNoHorizontalOverflow(page);
  });

  test('F11-T1-05: Coach tip 1-tap action button executes its action without dead buttons', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Coaches');

    const main = page.getByRole('main');
    const beforeStateJson = JSON.stringify(await getStoredState(page));
    const beforeHeading = (await getSectionHeading(page).innerText().catch(() => '')).trim();

    const actionBtn = main
      .getByRole('button', {
        name: /\+?\s*250\s*ml|log\s*water|drink|open|go\s*to|wind[\s-]*down|sleep|today|log|apply/i,
      })
      .first();
    await expect(actionBtn).toBeVisible();
    await actionBtn.click();

    await expect
      .poll(async () => {
        const afterStateJson = JSON.stringify(await getStoredState(page));
        const afterHeading = (
          await getSectionHeading(page).innerText().catch(() => '')
        ).trim();
        const statusVisible = await getStatusRegion(page)
          .first()
          .isVisible()
          .catch(() => false);
        return (
          afterStateJson !== beforeStateJson ||
          afterHeading !== beforeHeading ||
          statusVisible
        );
      })
      .toBe(true);

    await assertNoHorizontalOverflow(page);
  });
});

test.describe('F12: Me Profile, Theme & Persistence (Tier 1)', () => {
  test('F12-T1-01: Me section displays profile fields, daily targets, theme selector, and Export/Import/Reset controls', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Me');

    const main = page.getByRole('main');
    await expect(getSectionHeading(page, /\bme\b|profile|settings/i)).toBeVisible();

    await expect(
      main.getByLabel(/name|profile/i).or(main.getByPlaceholder(/name/i)).first()
    ).toBeVisible();

    const targetInputs = main
      .getByRole('spinbutton')
      .or(main.locator('input[type="number"]'));
    await expect.poll(() => targetInputs.count()).toBeGreaterThanOrEqual(2);

    await expect(main.getByText(/theme|preset/i).first()).toBeVisible();
    await expect(main.getByRole('button', { name: /export/i }).first()).toBeVisible();
    await expect(
      main
        .getByRole('button', { name: /import/i })
        .or(main.locator('label', { hasText: /import/i }))
        .first()
    ).toBeVisible();
    await expect(main.getByRole('button', { name: /reset/i }).first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
  });

  test('F12-T1-02: Editing profile name and daily targets persists in localStorage across reload', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Me');

    const main = page.getByRole('main');
    const nameInput = main
      .getByLabel(/name|profile/i)
      .or(main.getByPlaceholder(/name/i))
      .first();
    await expect(nameInput).toBeVisible();
    await nameInput.fill('Elena Bloom 2027');

    const waterInput = main.getByLabel(/water/i).first();
    await expect(waterInput).toBeVisible();
    await waterInput.fill('2500');

    const stepsInput = main.getByLabel(/steps?/i).first();
    await expect(stepsInput).toBeVisible();
    await stepsInput.fill('9500');

    const saveBtn = main.getByRole('button', { name: /save/i }).first();
    if (await saveBtn.isVisible().catch(() => false)) {
      await saveBtn.click();
    }

    await expect
      .poll(async () => {
        const serialized = JSON.stringify(await getStoredState(page));
        return (
          serialized.includes('Elena Bloom 2027') &&
          serialized.includes('2500') &&
          serialized.includes('9500')
        );
      })
      .toBe(true);

    const reloadedMain = await reloadAndEnsureSection(page, 'Me', /\bme\b|profile|settings/i);
    await expect(
      reloadedMain
        .getByLabel(/name|profile/i)
        .or(reloadedMain.getByPlaceholder(/name/i))
        .first()
    ).toHaveValue('Elena Bloom 2027');
    await expect(reloadedMain.getByLabel(/water/i).first()).toHaveValue('2500');
    await expect(reloadedMain.getByLabel(/steps?/i).first()).toHaveValue('9500');

    await assertNoHorizontalOverflow(page);
  });

  test('F12-T1-03: Switching theme preset updates visual theme state and persists across reload', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Me');

    const main = page.getByRole('main');
    const themeSection = main
      .locator('section, article, div')
      .filter({ hasText: /theme|preset/i })
      .filter({ has: main.getByRole('button').or(main.getByRole('radio')) })
      .last();
    const presets = themeSection
      .getByRole('button')
      .or(themeSection.getByRole('radio'));
    await expect.poll(() => presets.count()).toBeGreaterThanOrEqual(2);

    const beforeStateJson = JSON.stringify(await getStoredState(page));
    let targetIndex = 1;
    const count = await presets.count();
    for (let i = 0; i < count; i += 1) {
      const pressed = await presets.nth(i).getAttribute('aria-pressed');
      const checked = await presets.nth(i).getAttribute('aria-checked');
      if (pressed !== 'true' && checked !== 'true') {
        targetIndex = i;
        break;
      }
    }

    const chosenPreset = presets.nth(targetIndex);
    await chosenPreset.click();

    await expect
      .poll(async () => JSON.stringify(await getStoredState(page)))
      .not.toBe(beforeStateJson);
    const afterThemeState = JSON.stringify(await getStoredState(page));

    await reloadAndEnsureSection(page, 'Me', /\bme\b|profile|settings/i);
    expect(JSON.stringify(await getStoredState(page))).toBe(afterThemeState);

    await assertNoHorizontalOverflow(page);
  });

  test('F12-T1-04: JSON Export triggers a downloadable .json file matching { schemaVersion: 1, exportedAt, state }', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Me');

    const main = page.getByRole('main');
    const nameInput = main
      .getByLabel(/name|profile/i)
      .or(main.getByPlaceholder(/name/i))
      .first();
    await nameInput.fill('Export Check User');

    const saveBtn = main.getByRole('button', { name: /save/i }).first();
    if (await saveBtn.isVisible().catch(() => false)) {
      await saveBtn.click();
    }

    const downloadPromise = page.waitForEvent('download');
    await main.getByRole('button', { name: /export/i }).first().click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/\.json$/i);
    const stream = await download.createReadStream();
    expect(stream).not.toBeNull();

    const chunks: Buffer[] = [];
    if (stream !== null) {
      for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
    }
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
      schemaVersion: unknown;
      exportedAt: unknown;
      state: unknown;
    };

    expect(parsed.schemaVersion).toBe(1);
    expect(typeof parsed.exportedAt).toBe('string');
    expect(Number.isNaN(Date.parse(parsed.exportedAt as string))).toBe(false);
    expect(typeof parsed.state).toBe('object');
    expect(parsed.state).not.toBeNull();
    expect(Array.isArray(parsed.state)).toBe(false);
    expect(JSON.stringify(parsed.state)).toContain('Export Check User');

    await assertNoHorizontalOverflow(page);
  });

  test('F12-T1-05: JSON Import restores previously exported state and Reset to defaults restores initial seeded data', async ({
    page,
  }) => {
    await gotoApp(page, { clearStorage: true });
    await navigateTo(page, 'Me');

    const main = page.getByRole('main');
    const nameInput = main
      .getByLabel(/name|profile/i)
      .or(main.getByPlaceholder(/name/i))
      .first();
    await nameInput.fill('Restore Backup Name');

    const saveBtn = main.getByRole('button', { name: /save/i }).first();
    if (await saveBtn.isVisible().catch(() => false)) {
      await saveBtn.click();
    }

    const downloadPromise = page.waitForEvent('download');
    await main.getByRole('button', { name: /export/i }).first().click();
    const download = await downloadPromise;
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    if (stream !== null) {
      for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
    }
    const exportedBuffer = Buffer.concat(chunks);

    const resetBtn = main.getByRole('button', { name: /reset/i }).first();
    await acceptAnyConfirm(page, resetBtn);

    await expect
      .poll(async () => JSON.stringify(await getStoredState(page)))
      .not.toContain('Restore Backup Name');
    await expect(nameInput).not.toHaveValue('Restore Backup Name');

    const fileInput = page.locator('input[type="file"]').first();
    if ((await fileInput.count()) > 0) {
      await fileInput.setInputFiles({
        name: 'bloom-backup.json',
        mimeType: 'application/json',
        buffer: exportedBuffer,
      });
    } else {
      const chooserPromise = page.waitForEvent('filechooser');
      await main.getByRole('button', { name: /import/i }).first().click();
      const chooser = await chooserPromise;
      await chooser.setFiles({
        name: 'bloom-backup.json',
        mimeType: 'application/json',
        buffer: exportedBuffer,
      });
    }

    const importConfirmDialog = page.getByRole('dialog').last();
    if (await waitForDialogVisible(importConfirmDialog)) {
      const confirmBtn = importConfirmDialog
        .getByRole('button', { name: /^(confirm|import|restore|yes|ok)$/i })
        .first();
      if (await waitForDialogVisible(confirmBtn, 1_000)) {
        await confirmBtn.click();
      }
    }

    await expect(nameInput).toHaveValue('Restore Backup Name');
    expect(JSON.stringify(await getStoredState(page))).toContain('Restore Backup Name');

    const reloadedMain = await reloadAndEnsureSection(page, 'Me', /\bme\b|profile|settings/i);
    await expect(
      reloadedMain
        .getByLabel(/name|profile/i)
        .or(reloadedMain.getByPlaceholder(/name/i))
        .first()
    ).toHaveValue('Restore Backup Name');

    await assertNoHorizontalOverflow(page);
  });
});
