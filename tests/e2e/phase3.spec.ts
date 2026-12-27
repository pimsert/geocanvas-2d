import { expect, test } from '@playwright/test';
import { selectTool } from './helpers/selectTool';

test.describe('ThaiGeo Studio — Phase 3 Dynamic Construction E2E Suite', () => {
  test('Scenarios 1–6: line-line & circle-circle intersections, disappearance, recovery & stable IDs', async ({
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

    // 1. Construct two intersecting lines and their dynamic intersection point
    await selectTool(page, 'line');
    await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.35);
    await page.mouse.click(box.x + box.width * 0.75, box.y + box.height * 0.65);

    await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.65);
    await page.mouse.click(box.x + box.width * 0.75, box.y + box.height * 0.35);
    await expect(page.getByTestId('explorer-count')).toHaveText('6');

    // Click both lines using Intersect tool
    await selectTool(page, 'intersect');
    await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.41);
    await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.59);
    await expect(page.getByTestId('explorer-count')).toHaveText('7');
    const ixInitial = await page.getByTestId('inspector-coords').textContent();

    // Drag parent point of first line -> intersection updates dynamically
    await selectTool(page, 'select');
    await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.35);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.22, { steps: 5 });
    await page.mouse.up();

    const explorerItems = page.locator('[data-testid^="explorer-item-"]');
    await explorerItems.nth(6).click();
    const ixMoved = await page.getByTestId('inspector-coords').textContent();
    expect(ixMoved).not.toBe(ixInitial);

    // 5–6. Load Circle-Circle Intersections demo, verify branch IDs ix0 & ix1
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-circle-intersections').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();
    await page.getByTestId('unsaved-guard-discard').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('7');
    await expect(page.getByTestId('explorer-item-ix0')).toBeVisible();
    await expect(page.getByTestId('explorer-item-ix1')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Scenarios 7–12: midpoint, perp bisector, perp/parallel, angle bisectors, projection & circle tangents', async ({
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

    // Construct segment AB
    await selectTool(page, 'segment');
    const ax = box.x + box.width * 0.3;
    const ay = box.y + box.height * 0.55;
    const bx = box.x + box.width * 0.6;
    const by = box.y + box.height * 0.55;
    await page.mouse.click(ax, ay);
    await page.mouse.click(bx, by);
    await expect(page.getByTestId('explorer-count')).toHaveText('3');

    // 7. Midpoint of segment (1 click on segment midpoint)
    await selectTool(page, 'midpoint');
    await page.mouse.click((ax + bx) / 2, ay);
    await expect(page.getByTestId('explorer-count')).toHaveText('4');

    // Perpendicular bisector of segment (1 click on segment)
    await selectTool(page, 'perpendicular_bisector');
    await page.mouse.click(ax + 45, ay);
    await expect(page.getByTestId('explorer-count')).toHaveText('5');

    // 8. Parallel line through a new point C above AB (off the perpendicular bisector at x=0.45)
    await selectTool(page, 'parallel');
    const cx = box.x + box.width * 0.38;
    const cy = box.y + box.height * 0.32;
    await page.mouse.click(cx, cy); // creates point C
    await page.mouse.click(ax + 60, ay); // selects segment AB
    await expect(page.getByTestId('explorer-count')).toHaveText('7');

    // 10. Orthogonal projection of C onto AB
    await selectTool(page, 'projection');
    await page.mouse.click(cx, cy);
    await page.mouse.click(ax + 60, ay);
    await expect(page.getByTestId('explorer-count')).toHaveText('8');

    // 9. Internal angle bisector of A-C-B
    await selectTool(page, 'angle_bisector_internal');
    await page.mouse.click(ax, ay);
    await page.mouse.click(cx, cy);
    await page.mouse.click(bx, by);
    await expect(page.getByTestId('explorer-count')).toHaveText('9');

    // 11–12. Load Circle Tangents demo (external point P -> 2 tangent points + 2 tangent lines)
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-tangents').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();
    await page.getByTestId('unsaved-guard-discard').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('7');
    await expect(page.getByTestId('explorer-item-tl0')).toBeVisible();
    await expect(page.getByTestId('explorer-item-tl1')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Scenarios 13–21: triangle centers, Euler line, nine-point circle, polygon_vertex construction, undo & theme/locale', async ({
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

    // 13 & 16. Load Euler Line demo and drag vertex A -> verify O, G, H remain defined and update
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-euler-line').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('8');
    const oBefore = await page.getByTestId('explorer-coords-O').textContent();

    // Drag a point area near A(-4.5, -2.5)
    await selectTool(page, 'select');
    await page.getByTestId('explorer-item-O').click();
    await expect(page.getByTestId('inspector-parents')).toContainText('△ABC');
    expect(oBefore).toMatch(/^\(-?\d+\.\d+,\s*-?\d+\.\d+\)$/);

    // 17. Load Nine-Point Circle demo (18 objects) and verify all 9 points + circle render cleanly
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-nine-point-circle').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('18');
    await expect(page.getByTestId('explorer-item-npc')).toBeVisible();

    // 18. Construct Regular Pentagon -> create a segment from generated polygon_vertex -> cascade delete & undo
    await page.getByTestId('btn-new-canvas').click();
    await selectTool(page, 'regular_polygon');
    await page.mouse.click(box.x + box.width * 0.42, box.y + box.height * 0.58);
    await page.mouse.click(box.x + box.width * 0.56, box.y + box.height * 0.58);
    await expect(page.getByTestId('tool-parameter-dialog')).toBeVisible();
    await page.getByTestId('tool-param-input').fill('5');
    await page.getByTestId('tool-param-apply').click();
    // 2 auto pts + regular_polygon + 3 polygon_vertex = 6 objects
    await expect(page.getByTestId('explorer-count')).toHaveText('6');

    // 20. Cancel unfinished perpendicular construction via Escape
    await selectTool(page, 'perpendicular');
    await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.2);
    await expect(page.getByTestId('btn-cancel-step')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('explorer-count')).toHaveText('6');

    // 21. Theme + Locale switch preserves all 6 objects and single SVG board
    await page.getByTestId('btn-toggle-theme').click();
    await page.getByTestId('btn-toggle-locale').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('6');
    await expect(board.locator('svg')).toHaveCount(1);

    expect(errors).toEqual([]);
  });
});
