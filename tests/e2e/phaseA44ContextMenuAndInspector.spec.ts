import { expect, test } from '@playwright/test';

test('Phase A4.4: Object Context Menu (Canvas & Explorer) & On-Demand Properties Inspector', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const board = page.getByTestId('geometry-board');
  await expect(board).toBeVisible();

  // 1. Properties Inspector starts collapsed; creating & selecting objects must NOT auto-open it or shift the Canvas!
  await expect(page.getByTestId('properties-inspector')).toHaveCount(0);
  const boxBefore = await board.boundingBox();
  expect(boxBefore).not.toBeNull();

  const cmdInput = page.getByTestId('command-input');
  await cmdInput.fill('A = Point(0, 0)');
  await cmdInput.press('Enter');
  await cmdInput.fill('B = Point(3, 0)');
  await cmdInput.press('Enter');
  await cmdInput.fill('s = Segment(A, B)');
  await cmdInput.press('Enter');
  await cmdInput.fill('c = Circle(A, B)');
  await cmdInput.press('Enter');

  // Inspector must still be collapsed and canvas dimensions unchanged (zero canvas jump!)
  await expect(page.getByTestId('properties-inspector')).toHaveCount(0);
  const boxAfter = await board.boundingBox();
  expect(boxAfter).not.toBeNull();
  expect(Math.abs(boxAfter!.width - boxBefore!.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(boxAfter!.x - boxBefore!.x)).toBeLessThanOrEqual(1);

  // Clicking an object in Object Explorer selects it without auto-opening Inspector
  const items = page.locator('[data-testid^="explorer-item-"]');
  await expect(items).toHaveCount(4);
  await items.nth(0).click();
  await expect(page.getByTestId('properties-inspector')).toHaveCount(0);

  // 2. Right-click on Canvas center (Point A at (0, 0)) opens Object Context Menu
  const centerX = boxAfter!.x + boxAfter!.width / 2;
  const centerY = boxAfter!.y + boxAfter!.height / 2;
  await page.mouse.click(centerX, centerY, { button: 'right' });
  const ctxMenu = page.getByTestId('object-context-menu');
  await expect(ctxMenu).toBeVisible();
  await expect(ctxMenu).toContainText('A');

  // Escape closes context menu cleanly
  await page.keyboard.press('Escape');
  await expect(ctxMenu).toHaveCount(0);

  // 3. Right-click Point A again -> Edit Label / LaTeX via compact popover (keeps Reference Name A!), then Undo/Redo
  await page.mouse.click(centerX, centerY, { button: 'right' });
  await expect(ctxMenu).toBeVisible();
  await page.getByTestId('ctx-edit-label').click();
  await page.getByTestId('ctx-label-input').fill('$O_1$');
  await page.getByTestId('ctx-label-confirm').click();
  await expect(ctxMenu).toHaveCount(0);
  await expect(items.nth(0)).toContainText('A');
  await expect(page.getByTestId('draggable-labels-overlay').locator('.katex').first()).toBeVisible();

  // Undo restores original label, Redo restores KaTeX label
  await page.getByTestId('btn-undo').click();
  await expect(page.getByTestId('draggable-labels-overlay').locator('.katex')).toHaveCount(0);
  await page.getByTestId('btn-redo').click();
  await expect(page.getByTestId('draggable-labels-overlay').locator('.katex').first()).toBeVisible();

  // 4. Right-click Circle row in Explorer -> Hide Object -> then re-open Context Menu on hidden row -> Show Object
  const circleRow = items.nth(3);
  await circleRow.click({ button: 'right' });
  await expect(ctxMenu).toBeVisible();
  await page.getByTestId('ctx-toggle-visible').click();
  await expect(ctxMenu).toHaveCount(0);
  await expect(circleRow).toHaveClass(/opacity-55/);

  // Re-show hidden circle using the touch-friendly More Actions (⋯) button in Explorer
  await circleRow.locator('[data-testid^="explorer-menu-"]').click();
  await expect(ctxMenu).toBeVisible();
  await page.getByTestId('ctx-toggle-visible').click();
  await expect(circleRow).not.toHaveClass(/opacity-55/);

  // 5. Context Menu -> Toggle Label on Segment row
  const segRow = items.nth(2);
  await segRow.click({ button: 'right' });
  await expect(page.getByTestId('ctx-toggle-label')).toBeVisible();
  await page.getByTestId('ctx-toggle-label').click();
  await expect(ctxMenu).toHaveCount(0);

  // 6. Context Menu -> Object Properties opens Properties Inspector on demand
  await segRow.click({ button: 'right' });
  await page.getByTestId('ctx-properties').click();
  await expect(page.getByTestId('properties-inspector')).toBeVisible();
  await expect(page.getByTestId('inspector-reference-name')).toHaveText('s');

  // While Inspector is open, selecting another object updates Inspector to show it
  await items.nth(1).click();
  await expect(page.getByTestId('inspector-reference-name')).toHaveText('B');

  // Collapse Inspector back
  await page.getByTestId('btn-toggle-inspector').click();
  await expect(page.getByTestId('properties-inspector')).toHaveCount(0);

  // 7. Delete Circle via Context Menu + Undo restores it
  await circleRow.click({ button: 'right' });
  await page.getByTestId('ctx-delete').click();
  await expect(items).toHaveCount(3);
  await page.getByTestId('btn-undo').click();
  await expect(items).toHaveCount(4);

  // 8. Lesson Deck Studio & Presentation Mode: On-Demand Inspector & blocked Context Menu in Presentation Mode
  await page.getByTestId('workspace-tab-deck').click();
  await page.getByTestId('deck-empty-create').click();
  await expect(page.getByTestId('deck-slide-rail')).toBeVisible();
  await expect(page.getByTestId('properties-inspector')).toHaveCount(0);

  await page.getByTestId('btn-present-deck').click();
  await expect(page.getByTestId('deck-presentation-bar')).toBeVisible();
  const presBoardBox = await board.boundingBox();
  expect(presBoardBox).not.toBeNull();
  await page.mouse.click(
    presBoardBox!.x + presBoardBox!.width / 2,
    presBoardBox!.y + presBoardBox!.height / 2,
    { button: 'right' }
  );
  await expect(page.getByTestId('object-context-menu')).toHaveCount(0);
  await expect(page.getByTestId('properties-inspector')).toHaveCount(0);

  await page.getByTestId('btn-present-exit').click();
  expect(errors).toEqual([]);
});
