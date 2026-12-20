import { expect, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';

const ggbFixture = (unsupported = false) =>
  Buffer.from(
    zipSync({
      'geogebra.xml': strToU8(`<geogebra><construction>
        <element type="point" label="A"><coords x="0" y="0" z="1"/><show object="true" label="true"/></element>
        <element type="point" label="B"><coords x="4" y="0" z="1"/><show object="true" label="true"/></element>
        <command name="${unsupported ? 'UnknownCmd' : 'Midpoint'}"><input a0="A" a1="B"/><output a0="M"/></command>
        <element type="point" label="M"><coords x="2" y="0" z="1"/><show object="true" label="true"/></element>
      </construction></geogebra>`),
    })
  );

test('Phase A3 & A4: Workspaces isolation, Unified Save Dialog, and Batch Import into Lesson Deck', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByTestId('geometry-board')).toBeVisible();

  // 1. Verify Phase A4.1 UI simplification: redundant Lesson Deck button removed, Floating Canvas Toolbar present
  await expect(page.getByTestId('btn-lesson-decks')).toHaveCount(0);
  await expect(page.getByTestId('floating-canvas-toolbar')).toBeVisible();
  await expect(page.getByTestId('btn-toggle-snap')).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('btn-toggle-snap').click();
  await expect(page.getByTestId('btn-toggle-snap')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('btn-toggle-axes').click();
  await expect(page.getByTestId('btn-toggle-axes')).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('btn-toggle-grid').click();
  await expect(page.getByTestId('btn-toggle-grid')).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('btn-reset-viewport').click();

  // Create geometry in Geometry Studio
  const cmdInput = page.getByTestId('command-input');
  await cmdInput.fill('A = Point(1, 2)');
  await cmdInput.press('Enter');
  await cmdInput.fill('B = Point(4, 2)');
  await cmdInput.press('Enter');
  await expect(page.getByTestId('explorer-count')).toHaveText('2');

  // 2. Open Unified Save Dialog via Save button, test Local Library only save
  await page.getByTestId('btn-quick-save').click();
  await expect(page.getByTestId('unified-save-modal')).toBeVisible();
  await page.getByTestId('unified-save-filename').fill('Workspace-Test-Fig');
  await page.getByTestId('unified-save-to-file').uncheck();
  await page.getByTestId('unified-save-confirm').click();
  await expect(page.getByTestId('unified-save-library-status')).toHaveAttribute('data-status', 'saved');
  await page.getByTestId('unified-save-cancel').click();
  await expect(page.getByTestId('unified-save-modal')).toHaveCount(0);

  // 3. Switch to Lesson Deck Studio -> Empty State hides Geometry Canvas & Command Bar while preserving Geometry Studio work
  await page.getByTestId('workspace-tab-deck').click();
  await expect(page.getByTestId('deck-workspace-empty')).toBeVisible();
  await expect(page.getByTestId('geometry-board')).toHaveCount(0);
  await expect(page.getByTestId('command-input')).toHaveCount(0);

  // 4. Open Batch Import from Lesson Deck Studio, upload mixed full + partial + corrupt .ggb
  await page.getByTestId('deck-empty-batch-import').click();
  await expect(page.getByTestId('batch-import-modal')).toBeVisible();
  await page.getByTestId('batch-import-input').setInputFiles([
    { name: 'slide-full.ggb', mimeType: 'application/vnd.geogebra.file', buffer: ggbFixture(false) },
    { name: 'slide-partial.ggb', mimeType: 'application/vnd.geogebra.file', buffer: ggbFixture(true) },
    { name: 'broken.ggb', mimeType: 'application/vnd.geogebra.file', buffer: Buffer.from('not zip') },
  ]);

  await expect(page.getByTestId('batch-import-item-0')).toHaveAttribute('data-status', 'full');
  await expect(page.getByTestId('batch-import-item-1')).toHaveAttribute('data-status', 'partial');
  await expect(page.getByTestId('batch-import-item-2')).toHaveAttribute('data-status', 'failed');

  // Rename first slide & reorder item 1 up
  await page.getByTestId('batch-item-title-0').fill('Midpoint Intro');
  await page.getByTestId('batch-item-up-1').click();
  await page.getByTestId('batch-deck-title').fill('Batch Olympiad Deck');
  await page.getByTestId('batch-action-new-deck').click();
  await expect(page.getByTestId('batch-import-modal')).toHaveCount(0);

  // 5. Verify 2 slides created in Lesson Deck Studio, enter & exit Presentation Mode
  await expect(page.getByTestId('deck-slide-rail')).toBeVisible();
  await expect(page.getByTestId('deck-slide-rail')).toContainText('Batch Olympiad Deck');
  await expect(page.getByTestId('deck-slide-rail')).toContainText('1 / 2');
  await expect(page.getByTestId('deck-slide-rail').locator('input[value="Midpoint Intro"]')).toBeVisible();
  await page.getByTestId('btn-present-deck').click();
  await expect(page.getByTestId('presentation-bar')).toBeVisible();
  await page.getByTestId('btn-exit-presentation').click();

  // 6. Switch back to Geometry Studio -> original 2 points A, B & viewport toggles are still intact!
  await page.getByTestId('workspace-tab-geometry').click();
  await expect(page.getByTestId('explorer-count')).toHaveText('2');
  await expect(page.getByTestId('btn-toggle-snap')).toHaveAttribute('aria-pressed', 'true');

  // 7. Verify Floating Canvas Toolbar stays inside canvas bounds across Desktop, Tablet, and Mobile
  for (const vp of [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(vp);
    const boardBox = await page.getByTestId('geometry-board').boundingBox();
    const floatBox = await page.getByTestId('floating-canvas-toolbar').boundingBox();
    expect(boardBox).not.toBeNull();
    expect(floatBox).not.toBeNull();
    if (boardBox && floatBox) {
      expect(floatBox.x).toBeGreaterThanOrEqual(boardBox.x - 1);
      expect(floatBox.x + floatBox.width).toBeLessThanOrEqual(boardBox.x + boardBox.width + 1);
      expect(floatBox.y + floatBox.height).toBeLessThanOrEqual(boardBox.y + boardBox.height + 1);
    }
  }

  expect(errors).toEqual([]);
});
