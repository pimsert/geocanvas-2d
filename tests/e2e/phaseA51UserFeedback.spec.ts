import { expect, test, type Page } from '@playwright/test';
import { selectTool } from './helpers/selectTool';

async function readGridMetrics(page: Page) {
  return page.locator('[data-testid="geometry-board"]').evaluate((el) => {
    const ds = (el as HTMLElement).dataset;
    return {
      stepX: Number(ds.gridStepX),
      stepY: Number(ds.gridStepY),
      unitX: Number(ds.unitX),
      unitY: Number(ds.unitY),
      cellW: Number(ds.gridCellWidthPx),
      cellH: Number(ds.gridCellHeightPx),
    };
  });
}

test.describe('Phase A5.1 — Grouped Toolbar, Square Grid, 5-Pt Conic, 4-Pt Parabola & Dilated Intersection', () => {
  test('grouped toolbar categories, last-used memory, Escape close, and Thai/EN tool search work cleanly', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByTestId('geometry-toolbar')).toBeVisible();

    // Compact grouped toolbar should not span an overcrowded multi-row height on desktop
    const toolbarBox = await page.getByTestId('geometry-toolbar').boundingBox();
    expect(toolbarBox).not.toBeNull();
    expect(toolbarBox!.height).toBeLessThan(90);

    // Open Conics dropdown and select 4-point parabola
    await page.getByTestId('tool-group-conics').click();
    await expect(page.getByTestId('tool-menu-conics')).toBeVisible();
    await page.getByTestId('tool-menu-conics').getByTestId('tool-parabola_four_points').click();
    await expect(page.getByTestId('tool-menu-conics')).not.toBeVisible();

    // Last-used tool memory: parabola_four_points is now the primary button for conics group
    await expect(page.getByTestId('tool-parabola_four_points')).toBeVisible();

    // Escape closes an open category menu
    await page.getByTestId('tool-group-transform').click();
    await expect(page.getByTestId('tool-menu-transform')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('tool-menu-transform')).not.toBeVisible();

    // Tool search works in English & Thai
    const search = page.getByTestId('toolbar-search-input');
    await search.fill('dilate');
    await expect(page.getByTestId('tool-search-result-dilate')).toBeVisible();
    await page.getByTestId('tool-search-result-dilate').click();
    await expect(page.getByTestId('tool-dilate')).toHaveAttribute('aria-pressed', 'true');
    // Legacy inline dilate param bar is removed in favor of unified ToolParameterDialog
    await expect(page.getByTestId('tool-params-dilate')).toHaveCount(0);

    await search.fill('ภาคตัดกรวย');
    await expect(page.getByTestId('tool-search-result-conic_five_points')).toBeVisible();
  });

  test('Cartesian grid remains strictly square across initial load, zoom, reset, and sidebar collapse/expand', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 820 });
    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();
    await page.waitForTimeout(250);

    const assertSquare = async (label: string) => {
      const m = await readGridMetrics(page);
      expect(m.stepX, `${label}: stepX > 0`).toBeGreaterThan(0);
      expect(m.stepX, `${label}: stepX === stepY`).toBe(m.stepY);
      expect(Math.abs(m.unitX - m.unitY), `${label}: unitX === unitY`).toBeLessThan(0.05);
      expect(Math.abs(m.cellW - m.cellH), `${label}: cellW === cellH`).toBeLessThan(0.5);
    };

    await assertSquare('initial');

    // Zoom in twice and verify square grid
    await page.getByTestId('btn-zoom-in').click();
    await page.getByTestId('btn-zoom-in').click();
    await page.waitForTimeout(150);
    await assertSquare('after-zoom-in');

    // Collapse both sidebars and verify square grid is preserved
    await page.getByTestId('btn-toggle-explorer').click();
    await page.getByTestId('btn-toggle-inspector').click();
    await page.waitForTimeout(250);
    await assertSquare('sidebars-collapsed');

    // Reset viewport and verify square grid
    await page.getByTestId('btn-reset-viewport').click();
    await page.waitForTimeout(150);
    await assertSquare('after-reset');
  });

  test('executes ConicThrough5, ParabolaThrough4 (with branch switcher), and Intersect on dilated circle via command bar', async ({
    page,
  }) => {
    await page.goto('/');
    const cmdInput = page.getByTestId('command-input');
    const cmdSubmit = page.getByTestId('command-submit');

    const run = async (cmd: string) => {
      await cmdInput.fill(cmd);
      await cmdSubmit.click();
    };

    await run('A = Point(-2, -1)');
    await run('B = Point(2.5, -0.5)');
    await run('C = Point(1.8, 2.2)');
    await run('D = Point(-1.4, 1.9)');
    await run('E = Point(0, -2)');
    await run('con5 = ConicThrough5(A, B, C, D, E)');
    await run('par4 = ParabolaThrough4(A, B, C, D, 0)');

    // Open Inspector on demand and verify 4-point parabola inspector shows 2 solutions and allows switching branches
    await page.getByTestId('btn-toggle-inspector').click();
    await expect(page.getByTestId('inspector-parabola-solutions')).toHaveText('2');
    await page.getByTestId('inspector-parabola-branch-1').click();
    await expect(page.getByTestId('inspector-conic-classification')).toHaveText('parabola');

    // Dilate a circle and intersect it with a line
    await run('c1 = Circle(A, 1)');
    await run('c_dil = Dilate(c1, 2, A)');
    await run('l1 = Line(A, B)');
    await run('I_dil = Intersect(c_dil, l1)');

    // Confirm intersection point exists in explorer and is not undefined
    const explorerText = await page.getByTestId('object-explorer').innerText();
    expect(explorerText).toContain('I_dil');
    expect(explorerText).toContain('con5');
    expect(explorerText).toContain('par4');

    // Also verify selectTool helper works cleanly on a dropdown tool
    await selectTool(page, 'conic_five_points');
    await expect(page.getByTestId('tool-conic_five_points')).toBeVisible();
  });
});
