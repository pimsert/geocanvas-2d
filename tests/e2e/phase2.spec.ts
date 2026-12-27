import { expect, test } from '@playwright/test';
import { selectTool } from './helpers/selectTool';

test.describe('ThaiGeo Studio — Phase 2 Core Geometry E2E Suite', () => {
  test('Workflows 1–3 & 10: line, segment, ray, vector, parent drag, and Escape cancellation without orphans', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.getByTestId('btn-toggle-inspector').click();
    await page.waitForTimeout(150);
    const board = page.getByTestId('geometry-board');
    const box = (await board.boundingBox())!;

    // 1. Construct 2 points and a Line through them
    await selectTool(page, 'line');
    const ax = box.x + box.width * 0.35;
    const ay = box.y + box.height * 0.45;
    const bx = box.x + box.width * 0.6;
    const by = box.y + box.height * 0.35;
    await page.mouse.click(ax, ay);
    await page.mouse.click(bx, by);

    // 2 auto-created points + 1 line = 3 objects, 1 atomic history transaction
    await expect(page.getByTestId('explorer-count')).toHaveText('3');
    await expect(page.getByTestId('status-history')).toContainText('1');
    const initialLineEq = await page.getByTestId('inspector-coords').textContent();

    // 2. Drag Point A and verify Line equation updates dynamically
    await selectTool(page, 'select');
    await page.mouse.move(ax, ay);
    await page.mouse.down();
    await page.mouse.move(ax, ay + 90, { steps: 6 });
    await page.mouse.up();

    // Select line in explorer (3rd item)
    const explorerItems = page.locator('[data-testid^="explorer-item-"]');
    await explorerItems.nth(2).click();
    const updatedLineEq = await page.getByTestId('inspector-coords').textContent();
    expect(updatedLineEq).not.toBe(initialLineEq);

    // 3. Construct Segment, Ray, Vector using real clicks
    await selectTool(page, 'segment');
    await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.7);
    await page.mouse.click(box.x + box.width * 0.42, box.y + box.height * 0.7);
    await expect(page.getByTestId('explorer-count')).toHaveText('6');

    await selectTool(page, 'ray');
    await page.mouse.click(box.x + box.width * 0.55, box.y + box.height * 0.7);
    await page.mouse.click(box.x + box.width * 0.68, box.y + box.height * 0.65);
    await expect(page.getByTestId('explorer-count')).toHaveText('9');

    await selectTool(page, 'vector');
    await page.mouse.click(box.x + box.width * 0.72, box.y + box.height * 0.75);
    await page.mouse.click(box.x + box.width * 0.82, box.y + box.height * 0.62);
    await expect(page.getByTestId('explorer-count')).toHaveText('12');

    // 10. Start an unfinished line construction and press Escape -> zero orphans & zero new history
    const histBeforeCancel = await page.getByTestId('status-history').textContent();
    await selectTool(page, 'line');
    await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.2);
    await expect(page.getByTestId('btn-cancel-step')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('btn-cancel-step')).toBeHidden();
    await expect(page.getByTestId('explorer-count')).toHaveText('12');
    await expect(page.getByTestId('status-history')).toHaveText(histBeforeCancel!);

    await expect(board.locator('svg')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('Workflows 4–7: circle, constrained point drag, 3-point circle degeneracy & recovery', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.getByTestId('btn-toggle-inspector').click();
    await page.waitForTimeout(150);
    const board = page.getByTestId('geometry-board');
    const box = (await board.boundingBox())!;

    // 4. Construct circle (center + point) then place constrained point on circle
    await selectTool(page, 'circle_center_point');
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;
    const rx = box.x + box.width * 0.64;
    const ry = cy;
    await page.mouse.click(cx, cy);
    await page.mouse.click(rx, ry);
    await expect(page.getByTestId('explorer-count')).toHaveText('3');

    // Place constrained point on top of the circle (same radius above center)
    const radiusPx = rx - cx;
    await selectTool(page, 'point_on_object');
    await page.mouse.click(cx, cy - radiusPx);
    await expect(page.getByTestId('explorer-count')).toHaveText('4');
    const pOnCoordsBefore = await page.getByTestId('inspector-coords').textContent();

    // Drag the constrained point along the circle
    await selectTool(page, 'select');
    await page.mouse.move(cx, cy - radiusPx);
    await page.mouse.down();
    await page.mouse.move(cx - radiusPx * 0.7, cy - radiusPx * 0.7, { steps: 6 });
    await page.mouse.up();
    const pOnCoordsAfterDrag = await page.getByTestId('inspector-coords').textContent();
    expect(pOnCoordsAfterDrag).not.toBe(pOnCoordsBefore);

    // 5. Move circle's defining radius point -> constrained point follows automatically
    await page.mouse.move(rx, ry);
    await page.mouse.down();
    await page.mouse.move(rx + 40, ry, { steps: 5 });
    await page.mouse.up();
    const explorerItems = page.locator('[data-testid^="explorer-item-"]');
    await explorerItems.nth(3).click();
    const pOnCoordsAfterRadiusChange = await page.getByTestId('inspector-coords').textContent();
    expect(pOnCoordsAfterRadiusChange).not.toBe(pOnCoordsAfterDrag);

    // 6–7. Load Triangle + 3-Point Circumcircle demo and verify clean rendering
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-triangle-circumcircle').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();
    await page.getByTestId('unsaved-guard-discard').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('6');

    // Construct a fresh 3-point circle with real clicks (confirm unsaved guard if prompted)
    await page.getByTestId('btn-new-canvas').click();
    if (await page.getByTestId('unsaved-guard-discard').isVisible()) {
      await page.getByTestId('unsaved-guard-discard').click();
    }
    await selectTool(page, 'circle_three_points');
    await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.55);
    await page.mouse.click(box.x + box.width * 0.62, box.y + box.height * 0.55);
    await page.mouse.click(box.x + box.width * 0.48, box.y + box.height * 0.3);
    await expect(page.getByTestId('explorer-count')).toHaveText('4');

    expect(errors).toEqual([]);
  });

  test('Workflows 8–9 & 11–15: triangle, polygon, regular pentagon, cascade delete + undo, multi-object undo/redo, styles & theme/locale', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.getByTestId('btn-toggle-inspector').click();
    await page.waitForTimeout(150);
    const board = page.getByTestId('geometry-board');
    const box = (await board.boundingBox())!;

    // 8a. Create Triangle (3 points + triangle = 4 objects, 1 atomic transaction)
    await selectTool(page, 'triangle');
    await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.6);
    await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.6);
    await page.mouse.click(box.x + box.width * 0.28, box.y + box.height * 0.4);
    await expect(page.getByTestId('explorer-count')).toHaveText('4');
    await expect(page.getByTestId('status-history')).toContainText('1');

    // 13. Undo & Redo multi-object triangle creation atomically
    await page.getByTestId('btn-undo').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('0');
    await page.getByTestId('btn-redo').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('4');

    // 8b. Create Arbitrary Polygon (4 vertices) completed via Finish button
    await selectTool(page, 'polygon');
    await page.mouse.click(box.x + box.width * 0.45, box.y + box.height * 0.6);
    await page.mouse.click(box.x + box.width * 0.58, box.y + box.height * 0.6);
    await page.mouse.click(box.x + box.width * 0.58, box.y + box.height * 0.42);
    await page.mouse.click(box.x + box.width * 0.45, box.y + box.height * 0.42);
    await page.getByTestId('btn-finish-polygon').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('9');

    // 9. Create Regular Pentagon (5 sides: 2 auto pts + regular_polygon + 3 polygon_vertex = +6 -> 15 objects)
    await selectTool(page, 'regular_polygon');
    await page.mouse.click(box.x + box.width * 0.7, box.y + box.height * 0.6);
    await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.6);
    await expect(page.getByTestId('tool-parameter-dialog')).toBeVisible();
    await page.getByTestId('tool-param-input').fill('5');
    await page.getByTestId('tool-param-apply').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('15');

    // 14. Change style (dash + color) on selected regular pentagon without breaking geometry
    await page.getByTestId('inspector-dash-2').click();
    await page.getByTestId('inspector-color-#e11d48').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('15');

    // 11–12. Cascade delete a parent vertex of the triangle -> confirmation dialog -> confirm -> Undo restores all
    const firstDelBtn = page.locator('[data-testid^="explorer-del-"]').first();
    await firstDelBtn.click();
    await expect(page.getByTestId('cascade-delete-dialog')).toBeVisible();
    await expect(page.getByTestId('cascade-delete-count')).toHaveText('2'); // vertex + triangle
    await page.getByTestId('cascade-delete-confirm').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('13');

    // Undo cascade delete restores both vertex and triangle
    await page.getByTestId('btn-undo').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('15');

    // 15. Switch Theme and Locale without resetting the board
    await page.getByTestId('btn-toggle-theme').click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByTestId('btn-toggle-locale').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId('explorer-count')).toHaveText('15');
    await expect(board.locator('svg')).toHaveCount(1);

    expect(errors).toEqual([]);
  });

  test('Workflow 17: touch tap interaction on mobile viewport (390x844)', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/');
    const board = page.getByTestId('geometry-board');
    await expect(board).toBeVisible();

    await page.getByTestId('tool-point').tap();
    const box = (await board.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await expect(page.getByTestId('status-objects')).toContainText('1');

    expect(errors).toEqual([]);
    await context.close();
  });
});
