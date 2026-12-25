import { expect, test } from '@playwright/test';

test('Phase A4.3: Horizontal Filmstrip, Minimal Explorer/Inspector, Single-Row Presentation Bar & Ctrl+S Interception', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByTestId('geometry-board')).toBeVisible();

  // 1. Minimal On-Demand Inspector: collapsed by default on fresh workspace, stays collapsed on object creation, opens only on demand
  await expect(page.getByTestId('properties-inspector')).toHaveCount(0);
  const cmdInput = page.getByTestId('command-input');
  await cmdInput.fill('A = Point(1, 1)');
  await cmdInput.press('Enter');
  await expect(page.getByTestId('properties-inspector')).toHaveCount(0);

  // Explicit toggle opens Inspector, and collapsing keeps it collapsed on subsequent object creations
  await page.getByTestId('btn-toggle-inspector').click();
  await expect(page.getByTestId('properties-inspector')).toBeVisible();
  await page.getByTestId('btn-toggle-inspector').click();
  await expect(page.getByTestId('properties-inspector')).toHaveCount(0);
  await cmdInput.fill('B = Point(3, 2)');
  await cmdInput.press('Enter');
  await expect(page.getByTestId('properties-inspector')).toHaveCount(0);

  // 2. Ctrl+S interception while focus is INSIDE command-input (<input>) -> opens Unified Save Dialog without browser Save Webpage!
  await cmdInput.focus();
  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('unified-save-modal')).toBeVisible();
  await expect(page.getByTestId('unified-save-modal')).toHaveAttribute('data-mode', 'save');
  await page.getByTestId('unified-save-cancel').click();
  await expect(page.getByTestId('unified-save-modal')).toHaveCount(0);

  // Ctrl+Shift+S opens Save As mode
  await cmdInput.focus();
  await page.keyboard.press('Control+Shift+S');
  await expect(page.getByTestId('unified-save-modal')).toBeVisible();
  await expect(page.getByTestId('unified-save-modal')).toHaveAttribute('data-mode', 'save_as');
  await page.getByTestId('unified-save-cancel').click();

  // 3. Layout preference persists across reload
  await page.reload();
  await expect(page.getByTestId('geometry-board')).toBeVisible();
  await expect(page.getByTestId('properties-inspector')).toHaveCount(0);

  // 4. Horizontal Lesson Deck Filmstrip with 7 slides, auto-scroll, compact collapse, Teaching Notes popover, and File -> Close Deck
  await page.getByTestId('workspace-tab-deck').click();
  await page.getByTestId('deck-empty-create-blank').click();
  await expect(page.getByTestId('deck-slide-rail')).toBeVisible();
  for (let i = 2; i <= 7; i++) {
    await page.getByTestId('btn-add-blank-slide').click();
  }
  await expect(page.getByTestId('deck-slide-rail')).toContainText('7 / 7');

  // Navigate to Slide 4 of 7 and verify horizontal filmstrip stays horizontal & visible
  await page.getByTestId('deck-slide-item-3').click();
  await expect(page.getByTestId('deck-slide-rail')).toContainText('4 / 7');

  // Toggle Teaching Notes popover and test Ctrl+S inside <textarea>
  await page.getByTestId('btn-toggle-slide-notes').click();
  await expect(page.getByTestId('slide-notes-popover')).toBeVisible();
  const notesInput = page.getByTestId('active-slide-notes-input');
  await notesInput.fill('Teaching note for slide 4');
  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('unified-save-modal')).toBeVisible();
  await page.getByTestId('unified-save-cancel').click();
  await page.getByTestId('btn-toggle-slide-notes').click();

  // Collapse Filmstrip to Compact Bar & expand back without closing Deck
  await page.getByTestId('btn-toggle-filmstrip').click();
  await expect(page.getByTestId('deck-filmstrip-compact')).toBeVisible();
  await page.getByTestId('btn-toggle-filmstrip').click();
  await expect(page.getByTestId('deck-filmstrip-scroll')).toBeVisible();

  // 5. Single-Row Presentation Toolbar on Desktop: Save State, Pin, Fullscreen, Exit stay on the same single row
  await page.getByTestId('btn-present-deck').click();
  await expect(page.getByTestId('deck-presentation-bar')).toBeVisible();
  const saveBox = await page.getByTestId('btn-present-save-slide').boundingBox();
  const fsBox = await page.getByTestId('btn-present-fullscreen').boundingBox();
  const exitBox = await page.getByTestId('btn-present-exit').boundingBox();
  expect(saveBox && fsBox && exitBox).toBeTruthy();
  if (saveBox && fsBox && exitBox) {
    expect(Math.abs(saveBox.y - exitBox.y)).toBeLessThanOrEqual(4);
    expect(Math.abs(fsBox.y - exitBox.y)).toBeLessThanOrEqual(4);
  }
  await page.getByTestId('pres-btn-pin').click();
  await expect(page.getByTestId('pres-btn-pin')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('btn-present-exit').click();

  // 6. Close Deck moved to File Menu with Unsaved Changes Guard
  await page.getByTestId('btn-file-menu').click();
  await page.getByTestId('menu-close-deck').click();
  await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();
  await page.getByTestId('unsaved-guard-discard').click();
  await expect(page.getByTestId('deck-workspace-empty')).toBeVisible();

  expect(errors).toEqual([]);
});
