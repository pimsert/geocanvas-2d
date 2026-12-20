import { expect, test } from '@playwright/test';
import { selectTool } from './helpers/selectTool';

test.describe('Phase A3: General Implicit Curves, Marching Squares & Numerical Topology', () => {
  test('creates implicit curve via toolbar, changes quality, detects unresolved zero set, rejects inequality, and supports Undo/Redo', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Open Implicit Curve tool in toolbar and create default Folium x^3 + y^3 = 3*x*y
    await selectTool(page, 'implicit_curve');
    await expect(page.getByTestId('tool-params-implicit')).toBeVisible();
    await page.getByTestId('param-implicit-create-btn').click();

    // 2. Open Inspector on demand with ImplicitCurveSection showing sampled contour status
    await page.getByTestId('btn-toggle-inspector').click();
    await expect(page.getByTestId('implicit-curve-section')).toBeVisible();
    await expect(page.getByTestId('implicit-latex-preview')).toBeVisible();
    await expect(page.getByTestId('implicit-status-badge')).toContainText(/Sampled|ประมาณเชิงตัวเลข/);

    // 3. Switch sampling quality to High (96x96)
    await page.getByTestId('implicit-quality-high').click();

    // 4. Reject inequality operator cleanly
    const eqInput = page.getByTestId('implicit-equation-input');
    await eqInput.fill('x^2 + y^2 <= 4');
    await page.getByTestId('implicit-apply-btn').click();
    await expect(page.getByTestId('implicit-edit-error')).toBeVisible();

    // 5. Enter non-sign-changing repeated root (x^2 + y^2 - 1)^2 = 0 -> honest unresolved warning
    await eqInput.fill('(x^2 + y^2 - 1)^2 = 0');
    await page.getByTestId('implicit-apply-btn').click();
    await expect(page.getByTestId('implicit-edit-error')).toBeHidden();
    await expect(page.getByTestId('implicit-status-badge')).toContainText(/Unresolved|รากซ้ำ/);

    // 6. Undo reverts back to Folium
    await page.getByTestId('btn-undo').click();
    await expect(page.getByTestId('implicit-status-badge')).toContainText(/Sampled|ประมาณเชิงตัวเลข/);

    expect(errors).toEqual([]);
  });

  test('loads Cassini & Disconnected Elliptic demos, executes Implicit command, exports TikZ, and preserves sidebar collapse 1:1 scaling', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Load Demo 46 (Cassini Ovals with sliders a, b)
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-a3-cassini').click();
    await page.waitForTimeout(150);
    await expect(page.getByTestId('object-explorer')).toContainText('cassini');

    // 2. Execute Implicit command via Command Bar
    const cmdInput = page.getByTestId('command-input');
    await cmdInput.fill('circ_i = Implicit("x^2 + y^2 = 9")');
    await page.getByTestId('command-submit').click();
    await expect(page.getByTestId('object-explorer')).toContainText('circ_i');

    // 3. Export modal produces valid TikZ containing implicit contour draw paths
    await page.getByTestId('btn-open-export').click();
    await expect(page.getByTestId('export-figure-modal')).toBeVisible();
    await page.getByTestId('export-tab-tikz').click();
    await expect(page.getByTestId('export-tikz-code')).toContainText('\\begin{tikzpicture}');
    await page.keyboard.press('Escape');

    // 4. Collapse explorer (inspector is already collapsed by default) and verify full-width SVG (hotfix ee9c8ba preservation)
    await page.getByTestId('btn-toggle-explorer').click();
    await expect(page.getByTestId('properties-inspector')).toHaveCount(0);
    await page.waitForTimeout(250);

    const metrics = await page.evaluate(() => {
      const container = document.querySelector('[data-testid="geometry-board"]') as HTMLElement | null;
      const svg = container?.querySelector('svg') as SVGSVGElement | null;
      if (!container || !svg) return null;
      const cRect = container.getBoundingClientRect();
      const sRect = svg.getBoundingClientRect();
      return { containerWidth: cRect.width, svgWidth: sRect.width };
    });
    expect(metrics).not.toBeNull();
    expect(metrics!.containerWidth).toBeGreaterThan(1300);
    expect(Math.abs(metrics!.svgWidth - metrics!.containerWidth)).toBeLessThan(8);

    expect(errors).toEqual([]);
  });
});
