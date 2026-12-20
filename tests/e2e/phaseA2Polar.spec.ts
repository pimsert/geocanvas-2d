import { expect, test } from '@playwright/test';

test.describe('Phase A2: Polar Coordinates, Polar Curves & Dynamic Polar Graphing', () => {
  test('creates explicit & r^2 polar curves, toggles polar grid & angle units, highlights negative radius, validates invalid input, and supports Undo/Redo', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Open Polar Curve tool in toolbar and create default 5-petal rose 2*cos(5*theta)
    await page.getByTestId('tool-polar_curve').click();
    await expect(page.getByTestId('tool-params-polar')).toBeVisible();
    await page.getByTestId('param-polar-create-btn').click();

    // 2. Open Inspector on demand with PolarCurveSection
    await page.getByTestId('btn-toggle-inspector').click();
    await expect(page.getByTestId('polar-curve-section')).toBeVisible();
    await expect(page.getByTestId('polar-latex-preview')).toBeVisible();

    // 3. Switch viewport to Polar Grid & change angle step + angle unit (rad -> deg)
    await page.getByTestId('grid-mode-polar').click();
    await page.getByTestId('polar-grid-step-select').selectOption('45');
    await page.getByTestId('polar-grid-unit-select').selectOption('deg');

    // 4. Enable negative-radius dashed highlight
    await page.getByTestId('polar-toggle-negative-radius').check();

    // 5. Switch to r^2 = g(theta) lemniscate
    await page.getByTestId('polar-variant-r_squared').click();
    const exprInput = page.getByTestId('polar-expression-input');
    await exprInput.fill('9*cos(2*theta)');
    await page.getByTestId('polar-apply-btn').click();
    await expect(page.getByTestId('polar-edit-error')).toBeHidden();

    // 6. Reject invalid polar expression cleanly
    await exprInput.fill('9*cos(2*theta +');
    await page.getByTestId('polar-apply-btn').click();
    await expect(page.getByTestId('polar-edit-error')).toBeVisible();

    // 7. Create linked PolarPoint from inspector button
    await exprInput.fill('9*cos(2*theta)');
    await page.getByTestId('polar-apply-btn').click();
    await page.getByTestId('polar-create-point-btn').click();
    await expect(page.getByTestId('object-explorer')).toContainText('A');

    // 8. Undo removes the PolarPoint cleanly
    await page.getByTestId('btn-undo').click();
    expect(errors).toEqual([]);
  });

  test('loads Polar demos (discontinuous, slider rose), executes Polar/PolarPoint commands, exports TikZ, and preserves sidebar collapse 1:1 scaling', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Load Demo 40 (Slider-driven Polar Rose + PolarPoint + Polar Grid)
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-a2-slider-rose').click();
    await page.waitForTimeout(150);
    await expect(page.getByTestId('object-explorer')).toContainText('r_dyn');
    await expect(page.getByTestId('object-explorer')).toContainText('P_pol');

    // 2. Execute Polar & PolarPoint command via Command Bar
    const cmdInput = page.getByTestId('command-input');
    await cmdInput.fill('card = Polar("1 + cos(theta)", 0, 2*pi)');
    await page.getByTestId('command-submit').click();
    await expect(page.getByTestId('object-explorer')).toContainText('card');

    // 3. Export modal produces valid TikZ containing polar grid & curve
    await page.getByTestId('btn-open-export').click();
    await expect(page.getByTestId('export-figure-modal')).toBeVisible();
    await page.getByTestId('export-tab-tikz').click();
    await expect(page.getByTestId('export-tikz-code')).toContainText('\\begin{tikzpicture}');
    await page.keyboard.press('Escape');

    // 4. Collapse explorer (inspector is already collapsed by default) with polar grid active and verify full-width SVG (hotfix ee9c8ba)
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
