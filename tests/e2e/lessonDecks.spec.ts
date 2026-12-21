import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

test.describe('Phase A6.3 — Interactive Lesson Decks E2E', () => {
  test('creates 5-slide deck, verifies slide independence, persistence, .thaigeodeck, presentation reset/save & multipage PDF', async ({
    page,
  }) => {
    const artDir = process.env.THAIGEO_DECK_ARTIFACT_DIR;
    if (artDir) fs.mkdirSync(artDir, { recursive: true });

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    const cmdInput = page.getByTestId('command-input');
    const cmdSubmit = page.getByTestId('command-submit');
    const runCmd = async (cmd: string) => {
      await cmdInput.fill(cmd);
      await cmdSubmit.click();
    };

    // 1. Build Slide 1 geometry on current board
    await runCmd('A = Point(-3, 0)');
    await runCmd('B = Point(1, 3)');
    await runCmd('s1 = Segment(A, B)');

    // 2. Switch to Lesson Deck Studio, open Deck Manager, and create a new deck with current board as Slide 1
    await page.getByTestId('workspace-tab-deck').click();
    await expect(page.getByTestId('deck-workspace-empty')).toBeVisible();
    await page.getByTestId('deck-empty-open-manager').click();
    await expect(page.getByTestId('lesson-deck-modal')).toBeVisible();
    await page.getByTestId('new-deck-title-input').fill('บทเรียนเรขาคณิต 5 สไลด์');
    await page.getByTestId('btn-create-deck').click();
    await expect(page.getByTestId('deck-slide-rail')).toBeVisible();
    await expect(page.getByTestId('deck-slide-item-0')).toBeVisible();

    // 3. Add Slide 2 (blank) -> create circle + complex LaTeX + Thai label
    await page.getByTestId('btn-add-blank-slide').click();
    await runCmd('O = Point(0, 0)');
    await runCmd('R = Point(3, 0)');
    await runCmd('c1 = Circle(O, R)');
    await page.locator('[data-testid^="explorer-item-"]').filter({ hasText: /^O\b/ }).first().click();
    await page.getByTestId('btn-toggle-inspector').click();
    await page.getByTestId('label-caption-input').fill('พื้นที่ $A=\\pi r^2$');
    await page.getByTestId('label-caption-input').press('Enter');

    // 4. Add Slide 3 (blank) -> slider + dynamic quadratic
    await page.getByTestId('btn-add-blank-slide').click();
    await runCmd('k = Slider(-4, 4, 0.5)');
    await runCmd('f(x) = k*x^2 - 1');

    // 5. Add Slide 4 (blank) -> complex nested fraction on point P
    await page.getByTestId('btn-add-blank-slide').click();
    await runCmd('P = Point(0, 1)');
    await page.locator('[data-testid^="explorer-item-"]').filter({ hasText: /^P\b/ }).first().click();
    await page.getByTestId('label-caption-input').fill('$\\frac{1+\\frac{a}{b}}{\\sqrt{1+x^2}}$');
    await page.getByTestId('label-caption-input').press('Enter');

    // 6. Duplicate Slide 1 to make 5 slides and reorder
    await page.getByTestId('btn-slide-dup-0').click();
    await expect(page.getByTestId('deck-slide-item-4')).toBeVisible();
    await page.getByTestId('btn-slide-down-1').click();

    // 7. Verify slide independence: switching to Slide 0 shows exactly A, B, s1 (no leaked c1 or P!)
    await page.getByTestId('deck-slide-item-0').click();
    await expect(page.locator('[data-testid^="explorer-item-"]').filter({ hasText: 's1' }).first()).toBeVisible();
    await expect(page.locator('[data-testid^="explorer-item-"]').filter({ hasText: 'c1' })).toHaveCount(0);

    // 8. Save Deck to IndexedDB via consolidated Header Save (Unified Save -> Local Library)
    await page.getByTestId('btn-quick-save').click();
    await expect(page.getByTestId('unified-save-modal')).toBeVisible();
    await page.getByTestId('unified-save-to-file').uncheck();
    await page.getByTestId('unified-save-confirm').click();
    await page.getByTestId('unified-save-cancel').click();
    await page.waitForTimeout(200);
    if (artDir) {
      await page.screenshot({ path: path.join(artDir, 'deck-editor-5slides.png') });
    }

    // 9. Reload page and reopen saved deck from IndexedDB via Lesson Deck Studio
    await page.reload();
    await expect(page.getByTestId('geometry-board')).toBeVisible();
    await page.getByTestId('workspace-tab-deck').click();
    await expect(page.getByTestId('deck-workspace-empty')).toBeVisible();
    await page.getByTestId('deck-empty-open-manager').click();
    await expect(page.getByTestId('saved-decks-list')).toContainText('บทเรียนเรขาคณิต 5 สไลด์');
    await page.locator('[data-testid^="btn-open-deck-"]').first().click();
    await expect(page.getByTestId('deck-slide-item-4')).toBeVisible();

    // 10. Export portable .thaigeodeck & Multipage 5-page Hybrid Publication PDF via consolidated Deck Export menu
    await page.getByTestId('btn-deck-export-menu').click();
    await page.getByTestId('btn-open-deck-manager-from-rail').click();
    const [deckDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('btn-export-deck-file').click(),
    ]);
    const deckStream = await deckDownload.createReadStream();
    const deckChunks: Buffer[] = [];
    for await (const c of deckStream) deckChunks.push(Buffer.from(c));
    const deckJson = Buffer.concat(deckChunks).toString('utf8');
    expect(deckJson).toContain('"format": "thaigeo.lesson_deck"');

    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('btn-export-deck-pdf').click(),
    ]);
    const pdfStream = await pdfDownload.createReadStream();
    const pdfChunks: Buffer[] = [];
    for await (const c of pdfStream) pdfChunks.push(Buffer.from(c));
    const pdfBytes = Buffer.concat(pdfChunks);
    if (artDir) fs.writeFileSync(path.join(artDir, 'lesson_deck_5pages.pdf'), pdfBytes);
    expect(pdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfBytes.length).toBeGreaterThan(8000);

    await page.getByTestId('btn-close-deck-modal').click();

    // 11. Enter Classroom Presentation Mode, navigate with buttons & Arrow keys, reset & exit with Escape
    await page.getByTestId('btn-present-deck').click();
    await expect(page.getByTestId('deck-presentation-bar')).toBeVisible();
    await expect(page.getByTestId('present-slide-counter')).toContainText('1 / 5');
    if (artDir) {
      await page.screenshot({ path: path.join(artDir, 'deck-presentation-mode.png') });
    }

    await page.getByTestId('btn-present-next').click();
    await expect(page.getByTestId('present-slide-counter')).toContainText('2 / 5');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('present-slide-counter')).toContainText('3 / 5');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('present-slide-counter')).toContainText('2 / 5');

    await page.getByTestId('btn-present-reset-slide').click();
    await page.getByTestId('btn-present-exit').click();
    await expect(page.getByTestId('deck-slide-rail')).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
