import { expect, test } from '@playwright/test';

test('Phase A4.5: Edit Mathematical Label Popover, Default Match-Object Label Color & Bulk Multi-Selection', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const board = page.getByTestId('geometry-board');
  await expect(board).toBeVisible();

  // 1. Create A(0, 0), B(3, 0), C(0, 3), s = Segment(A, B)
  const cmdInput = page.getByTestId('command-input');
  for (const cmd of [
    'A = Point(0, 0)',
    'B = Point(3, 0)',
    'C = Point(0, 3)',
    's = Segment(A, B)',
  ]) {
    await cmdInput.fill(cmd);
    await cmdInput.press('Enter');
  }
  const items = page.locator('[data-testid^="explorer-item-"]');
  await expect(items).toHaveCount(4);

  // 2. Task 1: Right-click Point A on Canvas -> Edit Label / LaTeX -> enter $A_1$
  // Must NOT open Inspector and must keep Reference Name = A so Midpoint(A, B) still works!
  const box = await board.boundingBox();
  expect(box).not.toBeNull();
  const cx = box!.x + box!.width / 2;
  const cy = box!.y + box!.height / 2;

  await page.mouse.click(cx, cy, { button: 'right' });
  await expect(page.getByTestId('object-context-menu')).toBeVisible();
  await page.getByTestId('ctx-edit-label').click();
  await expect(page.getByTestId('ctx-label-popover')).toBeVisible();

  await page.getByTestId('ctx-label-input').fill('$A_1$');
  await expect(page.getByTestId('ctx-label-preview').locator('.katex')).toBeVisible();
  await page.getByTestId('ctx-label-confirm').click();
  await expect(page.getByTestId('object-context-menu')).toHaveCount(0);
  await expect(page.getByTestId('properties-inspector')).toHaveCount(0);

  // Board renders KaTeX $A_1$ while Explorer Reference Name remains A
  await expect(page.getByTestId('draggable-labels-overlay').locator('.katex').first()).toBeVisible();
  await expect(items.nth(0)).toContainText('A');

  // Midpoint(A, B) still works using Reference Name A!
  await cmdInput.fill('M = Midpoint(A, B)');
  await cmdInput.press('Enter');
  await expect(items).toHaveCount(5);

  // Undo Midpoint(A, B) to keep 4 objects clean
  await page.getByTestId('btn-undo').click();
  await expect(items).toHaveCount(4);

  // 3. Task 3: Ctrl+Click in Explorer / Canvas builds multi-selection without opening Inspector
  await items.nth(0).click();
  await items.nth(1).click({ modifiers: ['Control'] });
  await items.nth(2).click({ modifiers: ['Control'] });
  await expect(page.getByTestId('status-selection-count')).toContainText('3');
  await expect(page.getByTestId('properties-inspector')).toHaveCount(0);

  // Right-clicking an object INSIDE the multi-selection preserves all 3 selected objects & opens Bulk Context Menu!
  await items.nth(1).click({ button: 'right' });
  const ctxMenu = page.getByTestId('object-context-menu');
  await expect(ctxMenu).toBeVisible();
  await expect(ctxMenu).toHaveAttribute('data-menu-mode', 'bulk');

  // Task 2 + 3: Change Color via Bulk Context Menu -> updates object & matched label color in 1 Undo transaction!
  await page.getByTestId('ctx-bulk-color-#e11d48').click();
  await expect(ctxMenu).toHaveCount(0);

  // Verify label color of Point A inherited #e11d48 (rgb(225, 29, 72))
  const labelColor = await page
    .locator('[data-testid^="object-label-"]')
    .first()
    .evaluate((el) => getComputedStyle(el).color);
  expect(labelColor).toBe('rgb(225, 29, 72)');

  // Undo reverts bulk color in a single step
  await page.getByTestId('btn-undo').click();

  // Right-clicking an UNSELECTED object (s = items.nth(3)) switches to single-object Context Menu
  await items.nth(3).click({ button: 'right' });
  await expect(ctxMenu).toBeVisible();
  await expect(ctxMenu).not.toHaveAttribute('data-menu-mode', 'bulk');
  await page.keyboard.press('Escape');
  await expect(ctxMenu).toHaveCount(0);

  // 4. Ctrl+A selects all visible objects when Canvas/app has focus (not in input)
  await page.mouse.click(box!.x + 20, box!.y + 20);
  await page.keyboard.press('Control+a');
  await expect(page.getByTestId('status-selection-count')).toContainText('4');

  // Escape clears selection
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('status-selection-count')).toHaveCount(0);

  // 5. Shift + Drag Marquee Selection on empty canvas selects Point A at center
  await page.keyboard.down('Shift');
  await page.mouse.move(cx - 45, cy - 45);
  await page.mouse.down();
  await page.mouse.move(cx + 45, cy + 45, { steps: 6 });
  await expect(page.getByTestId('marquee-selection-box')).toBeVisible();
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.getByTestId('status-selection-count')).toBeVisible();

  // 6. Bulk Delete with Cascade Warning (selecting A and B while Segment s depends on them!)
  await items.nth(0).click();
  await items.nth(1).click({ modifiers: ['Control'] });
  await items.nth(0).click({ button: 'right' });
  await page.getByTestId('ctx-bulk-delete').click();
  await expect(page.getByTestId('cascade-delete-dialog')).toBeVisible();
  await expect(page.getByTestId('cascade-delete-count')).toHaveText('3');
  await page.getByTestId('cascade-delete-confirm').click();
  await expect(items).toHaveCount(1);

  // 1 Undo restores all 3 deleted objects
  await page.getByTestId('btn-undo').click();
  await expect(items).toHaveCount(4);

  expect(errors).toEqual([]);
});
