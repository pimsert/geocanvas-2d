import { expect, test } from '@playwright/test';

test('Phase A4.6: Contextual Workspace Menus, Consolidated Save & Deck Export, Presentation Zoom/Fit & Regression Fixes', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByTestId('geometry-board')).toBeVisible();

  // 1. Geometry Studio shows Global Export button & Geometry File Menu items
  await expect(page.getByTestId('btn-open-export')).toBeVisible();
  await page.getByTestId('btn-file-menu').click();
  await expect(page.getByTestId('menu-new-project')).toBeVisible();
  await expect(page.getByTestId('menu-download-file')).toBeVisible();
  await page.getByTestId('btn-file-menu').click();

  // Create point A and give it a bare \theta label via Context Menu -> must render KaTeX (not raw \theta!)
  const cmdInput = page.getByTestId('command-input');
  await cmdInput.fill('A = Point(0, 0)');
  await cmdInput.press('Enter');
  await cmdInput.fill('B = Point(3, 0)');
  await cmdInput.press('Enter');

  const firstRow = page.locator('[data-testid^="explorer-item-"]').first();
  await firstRow.click({ button: 'right' });
  await page.getByTestId('ctx-edit-label').click();
  await page.getByTestId('ctx-label-input').fill('\\theta');
  await page.getByTestId('ctx-label-confirm').click();
  await expect(page.getByTestId('draggable-labels-overlay').locator('.katex').first()).toBeVisible();
  await expect(page.getByTestId('draggable-labels-overlay')).not.toContainText('\\theta');

  // 2. Switch to Lesson Deck Studio: Global Export button HIDDEN, File Menu shows Deck-only commands!
  await page.getByTestId('workspace-tab-deck').click();
  await expect(page.getByTestId('btn-open-export')).toHaveCount(0);
  await page.getByTestId('deck-empty-create').click();
  await expect(page.getByTestId('deck-slide-rail')).toBeVisible();

  // No redundant Save Deck button in Filmstrip!
  await expect(page.getByTestId('btn-save-deck')).toHaveCount(0);

  // Contextual Deck File Menu: has New Deck / Open Deck Library / Save Deck / Close Deck, NO New Project!
  await page.getByTestId('btn-file-menu').click();
  await expect(page.getByTestId('menu-new-deck')).toBeVisible();
  await expect(page.getByTestId('menu-open-deck-library')).toBeVisible();
  await expect(page.getByTestId('menu-close-deck')).toBeVisible();
  await expect(page.getByTestId('menu-new-project')).toHaveCount(0);
  await expect(page.getByTestId('menu-download-file')).toHaveCount(0);
  await page.getByTestId('btn-file-menu').click();

  // 3. Edit Slide 2 with off-origin geometry (25, 25) -> thumbnail SVG must render visible content!
  await page.getByTestId('btn-add-blank-slide').click();
  await cmdInput.fill('P = Point(25, 25)');
  await cmdInput.press('Enter');
  await cmdInput.fill('Q = Point(30, 28)');
  await cmdInput.press('Enter');
  await cmdInput.fill('c = Circle(P, Q)');
  await cmdInput.press('Enter');

  // Consolidated Save (Header Save): first save opens Unified Save Dialog (choose Local Library),
  // second save after editing Slide 1 saves silently WITHOUT reopening Dialog!
  await page.getByTestId('btn-quick-save').click();
  await expect(page.getByTestId('unified-save-modal')).toBeVisible();
  await page.getByTestId('unified-save-to-file').uncheck();
  await page.getByTestId('unified-save-confirm').click();
  await page.getByTestId('unified-save-cancel').click();
  await expect(page.getByTestId('unified-save-modal')).toHaveCount(0);

  // Switch back to Slide 1 -> Slide 2 thumbnail must contain an <svg> with <circle>
  await page.getByTestId('deck-slide-item-0').click();
  await expect(page.getByTestId('deck-slide-item-1').locator('svg circle').first()).toBeVisible();

  // Edit Slide 1 and press Header Save -> must NOT reopen Unified Save Dialog!
  await cmdInput.fill('C = Point(0, 3)');
  await cmdInput.press('Enter');
  await page.getByTestId('btn-quick-save').click();
  await page.waitForTimeout(200);
  await expect(page.getByTestId('unified-save-modal')).toHaveCount(0);
  await expect(page.getByTestId('save-status-badge')).toContainText(/บันทึกแล้ว|Saved/);

  // 4. Consolidated Deck Export Menu: separates Entire Deck vs Current Slide, and Slide Export Preview shows full figure!
  await page.getByTestId('btn-deck-export-menu').click();
  await expect(page.getByTestId('deck-export-dropdown')).toBeVisible();
  await expect(page.getByTestId('menu-export-deck-pdf')).toBeVisible();
  await expect(page.getByTestId('menu-export-deck-file')).toBeVisible();
  await expect(page.getByTestId('menu-export-slide-figure')).toBeVisible();
  await expect(page.getByTestId('menu-export-slide-thaigeo')).toBeVisible();

  // Open Current Slide Academic Figure Export -> verify live SVG preview renders non-empty figure
  await page.getByTestId('menu-export-slide-figure').click();
  await expect(page.getByTestId('export-figure-modal')).toBeVisible();
  await expect(page.getByTestId('export-svg-preview').locator('svg')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('export-figure-modal')).toHaveCount(0);

  // 5. Presentation Mode: Floating Canvas Toolbar HIDDEN, and Zoom In / Zoom Out / Fit View actually work!
  await page.getByTestId('btn-present-deck').click();
  await expect(page.getByTestId('deck-presentation-bar')).toBeVisible();
  await expect(page.getByTestId('floating-canvas-toolbar')).toHaveCount(0);

  // Measure screen distance between Point A and Point B labels on the live Presentation canvas
  const labels = page.locator('[data-testid^="object-label-"]');
  await expect(labels.nth(1)).toBeVisible();
  await page.waitForTimeout(200);
  const measureLabelDist = async () => {
    const b0 = await labels.nth(0).boundingBox();
    const b1 = await labels.nth(1).boundingBox();
    if (!b0 || !b1) return 0;
    return Math.hypot(b1.x - b0.x, b1.y - b0.y);
  };
  const distBefore = await measureLabelDist();
  expect(distBefore).toBeGreaterThan(10);

  await page.getByTestId('pres-btn-zoom-in').click();
  await page.waitForTimeout(120);
  const distAfterIn = await measureLabelDist();
  expect(distAfterIn).toBeGreaterThan(distBefore * 1.1);

  await page.getByTestId('pres-btn-zoom-out').click();
  await page.waitForTimeout(120);
  const distAfterOut = await measureLabelDist();
  expect(distAfterOut).toBeLessThan(distAfterIn * 0.92);

  await page.getByTestId('pres-btn-fit-view').click();
  await page.waitForTimeout(120);
  const distAfterFit = await measureLabelDist();
  expect(Math.abs(distAfterFit - distBefore)).toBeLessThan(12);

  await page.getByTestId('btn-present-exit').click();
  await expect(page.getByTestId('floating-canvas-toolbar')).toBeVisible();

  expect(errors).toEqual([]);
});
