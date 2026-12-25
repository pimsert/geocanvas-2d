import { expect, test } from '@playwright/test';
import { selectTool } from './helpers/selectTool';

test.describe('Phase A5.4 — Right-Click to Select/Move & Measurement Verification', () => {
  test('Right-click switches construction tools to Select/Move, cancels in-progress steps, allows immediate drag, and preserves Context Menu & Bulk Selection', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    const board = page.getByTestId('geometry-board');
    const box = (await board.boundingBox())!;
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;

    // 1. Create a Free Point, then right-click -> switches to Select/Move, no context menu, no extra point
    await selectTool(page, 'point');
    await page.mouse.click(cx, cy);
    await expect(page.getByTestId('explorer-count')).toHaveText('1');

    // Right-click on the point while Point tool is active -> must switch to Select/Move & NOT open context menu
    await page.mouse.click(cx, cy, { button: 'right' });
    await expect(page.getByTestId('tool-select')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('object-context-menu')).toHaveCount(0);
    await expect(page.getByTestId('explorer-count')).toHaveText('1');

    // Immediately drag the point without creating any extra object
    const beforeCoords = await page.getByTestId('object-explorer').textContent();
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 60, cy - 40, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByTestId('explorer-count')).toHaveText('1');
    const afterCoords = await page.getByTestId('object-explorer').textContent();
    expect(afterCoords).not.toBe(beforeCoords);

    // 2. Mid-Segment right-click cancels unfinished construction without adding stray points
    await selectTool(page, 'segment');
    await page.mouse.click(cx - 100, cy - 40); // first point staged
    await page.mouse.click(cx - 20, cy + 40, { button: 'right' }); // cancel mid-segment
    await expect(page.getByTestId('tool-select')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('explorer-count')).toHaveText('1');

    // 3. Mid-Polygon right-click cancels unfinished polygon cleanly
    await selectTool(page, 'polygon');
    await page.mouse.click(cx + 20, cy + 20);
    await page.mouse.click(cx + 90, cy + 20);
    await page.mouse.click(cx + 60, cy + 80, { button: 'right' });
    await expect(page.getByTestId('tool-select')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('explorer-count')).toHaveText('1');

    // 4. Circle tool: finish circle, then right-click on empty canvas switches to Select/Move
    await selectTool(page, 'circle_center_point');
    await page.mouse.click(cx - 120, cy);
    await page.mouse.click(cx - 60, cy);
    await expect(page.getByTestId('explorer-count')).toHaveText('4'); // A + B + C + circle
    await page.mouse.click(cx - 180, cy - 120, { button: 'right' });
    await expect(page.getByTestId('tool-select')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('explorer-count')).toHaveText('4');

    // 5. Next right-click on an object (now in Select/Move) opens Object Context Menu
    await page.mouse.click(cx - 120, cy, { button: 'right' });
    await expect(page.getByTestId('object-context-menu')).toBeVisible();
    // Escape closes context menu first
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('object-context-menu')).toHaveCount(0);

    // 6. Rotate tool + ToolParameterDialog: Escape closes dialog without leaking objects, then Escape switches to Select/Move
    await selectTool(page, 'rotate');
    await page.mouse.click(cx - 60, cy); // select C
    await page.mouse.click(cx - 120, cy); // select center B -> opens ToolParameterDialog
    await expect(page.getByTestId('tool-parameter-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('tool-parameter-dialog')).toHaveCount(0);
    await expect(page.getByTestId('explorer-count')).toHaveText('4');
    // Second Escape cancels Rotate tool and switches to Select/Move
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('tool-select')).toHaveAttribute('aria-pressed', 'true');

    // 7. Escape inside Command Bar input does NOT interfere with typing
    await selectTool(page, 'point');
    const cmdInput = page.getByTestId('command-input');
    await cmdInput.click();
    await cmdInput.fill('D = Point(0, 2)');
    await cmdInput.press('Escape');
    // Point tool should still be active because Escape was in input
    await expect(page.getByTestId('tool-select')).toHaveAttribute('aria-pressed', 'false');
    await cmdInput.blur();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('tool-select')).toHaveAttribute('aria-pressed', 'true');

    // 8. Bulk Selection + Bulk Context Menu still works in Select/Move
    await page.keyboard.press('Control+a');
    await page.mouse.click(cx - 120, cy, { button: 'right' });
    await expect(page.getByTestId('object-context-menu')).toBeVisible();
    await expect(page.getByTestId('object-context-menu')).toHaveAttribute('data-menu-mode', 'bulk');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('object-context-menu')).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('Right-click works in Lesson Deck Studio Edit Mode and Arc Length / Sector Area tools are discoverable and accurate', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    // Verify toolbar search discovers Perimeter / Arc Length & Area
    const search = page.getByTestId('toolbar-search-input');
    await search.fill('arc length');
    await expect(page.getByTestId('tool-search-result-perimeter')).toBeVisible();
    await search.fill('ความยาวส่วนโค้ง');
    await expect(page.getByTestId('tool-search-result-perimeter')).toBeVisible();
    await search.fill('');

    // Verify Arc Length & Sector Area/Perimeter via Command Bar (r=2, 270° reflex)
    const cmdInput = page.getByTestId('command-input');
    for (const cmd of [
      'O = Point(0, 0)',
      'A = Point(2, 0)',
      'B = Point(0, -2)',
      'arc1 = CircularArc(O, A, B)',
      'sec1 = CircularSector(O, A, B)',
      'L1 = ArcLength(arc1)',
      'A1 = Area(sec1)',
      'P1 = Perimeter(sec1)',
    ]) {
      await cmdInput.fill(cmd);
      await cmdInput.press('Enter');
    }
    await expect(page.locator('[data-testid^="explorer-undef-"]')).toHaveCount(0);
    // 3π ≈ 9.42, 4 + 3π ≈ 13.42
    await expect(page.getByTestId('object-explorer')).toContainText('9.42');
    await expect(page.getByTestId('object-explorer')).toContainText('13.42');

    // Switch to Lesson Deck Studio, create a new deck, and verify right-click cancels tool in Deck Edit Mode
    await page.getByTestId('workspace-tab-deck').click();
    await page.getByTestId('deck-empty-create').click();
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    await selectTool(page, 'point');
    const board = page.getByTestId('geometry-board');
    const box = (await board.boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5, { button: 'right' });
    await expect(page.getByTestId('tool-select')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('object-context-menu')).toHaveCount(0);

    expect(errors).toEqual([]);
  });
});
