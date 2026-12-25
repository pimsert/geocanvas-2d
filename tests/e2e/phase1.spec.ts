import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'Desktop', width: 1440, height: 900 },
  { name: 'Laptop', width: 1280, height: 720 },
  { name: 'Tablet', width: 768, height: 1024 },
  { name: 'Mobile', width: 390, height: 844 },
] as const;

test.describe('ThaiGeo Studio — Phase 1 E2E Verification', () => {
  test('creates free point, drags in single transaction, undoes/redoes, renames, toggles viewport/theme/locale with zero errors', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const board = page.getByTestId('geometry-board');
    await expect(board).toBeVisible();

    // Verify no duplicate SVG boards
    await expect(board.locator('svg')).toHaveCount(1);

    // Angle tool was promoted from disabled placeholder (Phase 1–3) to active in Phase 4
    await expect(page.getByTestId('tool-angle')).toBeEnabled();

    // Verify equal mathematical axis scaling (1.00)
    await expect(page.getByTestId('status-scale')).toContainText('1.00');

    // 1. Open Properties Inspector before measuring static board box (collapsed by default since Phase A4.3), then activate Free Point tool
    await page.getByTestId('btn-toggle-inspector').click();
    await page.waitForTimeout(150);
    await page.getByTestId('tool-point').click();
    const box = await board.boundingBox();
    expect(box).not.toBeNull();

    const clickX = box!.x + box!.width * 0.45;
    const clickY = box!.y + box!.height * 0.45;
    await page.mouse.click(clickX, clickY);

    await expect(page.getByTestId('explorer-count')).toHaveText('1');
    await expect(page.getByTestId('status-history')).toContainText('1');

    const stableId = (await page.getByTestId('inspector-stable-id').textContent())?.trim() ?? '';
    expect(stableId.length).toBeGreaterThan(3);

    const initialCoordsText = (await page.getByTestId('inspector-coords').textContent())?.trim() ?? '';
    expect(initialCoordsText).toMatch(/^\(-?\d+\.\d+,\s*-?\d+\.\d+\)$/);

    // 2. Switch to Select/Move and perform a real multi-step mouse drag on Point A
    await page.getByTestId('tool-select').click();
    const dragEndX = box!.x + box!.width * 0.62;
    const dragEndY = box!.y + box!.height * 0.32;

    await page.mouse.move(clickX, clickY);
    await page.mouse.down();
    await page.mouse.move((clickX + dragEndX) / 2, (clickY + dragEndY) / 2, { steps: 6 });
    await page.mouse.move(dragEndX, dragEndY, { steps: 6 });
    await page.mouse.up();

    // Drag must update coordinates AND create exactly ONE history transaction (1 -> 2)
    const movedCoordsText = (await page.getByTestId('inspector-coords').textContent())?.trim() ?? '';
    expect(movedCoordsText).not.toBe(initialCoordsText);
    await expect(page.getByTestId('status-history')).toContainText('2');

    // 3. Undo restores original coordinates; Redo reapplies moved coordinates
    await page.getByTestId('btn-undo').click();
    await expect(page.getByTestId('inspector-coords')).toHaveText(initialCoordsText);

    await page.getByTestId('btn-redo').click();
    await expect(page.getByTestId('inspector-coords')).toHaveText(movedCoordsText);

    // 4. Rename point and verify Stable ID does not change
    await page.getByTestId('inspector-advanced-toggle').click();
    const nameInput = page.getByTestId('inspector-name-input');
    await nameInput.fill('P_1');
    await nameInput.press('Enter');
    await expect(page.getByTestId(`explorer-name-${stableId}`)).toHaveText('P_1');
    await expect(page.getByTestId('inspector-stable-id')).toHaveText(stableId);

    // 5. Viewport zoom & reset preserve mathematical coordinates of P_1
    await page.getByTestId('btn-zoom-in').click();
    await expect(page.getByTestId('status-zoom')).not.toHaveText('100%');
    await expect(page.getByTestId('inspector-coords')).toHaveText(movedCoordsText);

    await page.getByTestId('btn-reset-viewport').click();
    await expect(page.getByTestId('status-zoom')).toHaveText('100%');
    await expect(page.getByTestId('inspector-coords')).toHaveText(movedCoordsText);

    // 6. Toggle axes, grid, dark theme, and English locale
    await page.getByTestId('btn-toggle-axes').click();
    await page.getByTestId('btn-toggle-grid').click();
    await page.getByTestId('btn-toggle-theme').click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    await page.getByTestId('btn-toggle-locale').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId('tool-point')).toContainText('Free Point');

    // Still exactly 1 SVG board after all UI & theme changes
    await expect(board.locator('svg')).toHaveCount(1);

    expect(errors).toEqual([]);
  });

  for (const vp of VIEWPORTS) {
    test(`renders cleanly and keeps board usable at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(err.message));

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');

      const board = page.getByTestId('geometry-board');
      await expect(board).toBeVisible();
      const box = await board.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThan(280);
      expect(box!.height).toBeGreaterThan(300);

      // Creating a point works at this viewport size
      await page.getByTestId('tool-point').click();
      await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
      await expect(page.getByTestId('status-objects')).toContainText('1');

      expect(errors).toEqual([]);
    });
  }
});
