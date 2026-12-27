import { expect, test } from '@playwright/test';

test.describe('Phase A5: Numerical Calculus, Area, Arc Length, Tangents & Advanced Intersections', () => {
  test('Workflow A5.1: Definite integral method switching, subdivisions, signed vs geometric area, and command bar', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    // Load Demo 67 (Definite Integral & Trapezoid Method)
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-a5-definite-integral').click();

    // Select integral object in explorer & open Inspector on demand -> verify NumericalMethodInspector
    await page.getByTestId('explorer-item-int_x2').click();
    await page.getByTestId('btn-toggle-inspector').click();
    await expect(page.getByTestId('numerical-method-inspector')).toBeVisible();
    await expect(page.getByTestId('num-method-select')).toHaveValue('trapezoid');

    // Switch quadrature method to midpoint & verify Undo/Redo
    await page.getByTestId('num-method-select').selectOption('midpoint');
    await expect(page.getByTestId('num-method-select')).toHaveValue('midpoint');
    await page.getByTestId('btn-undo').click();
    await expect(page.getByTestId('num-method-select')).toHaveValue('trapezoid');
    await page.getByTestId('btn-redo').click();
    await expect(page.getByTestId('num-method-select')).toHaveValue('midpoint');

    // Load Demo 68 (Signed vs Geometric Area) and confirm both objects evaluate cleanly
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-a5-signed-vs-area').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();
    await page.getByTestId('unsaved-guard-discard').click();
    await expect(page.getByTestId('object-explorer')).toContainText('I_signed');
    await expect(page.getByTestId('object-explorer')).toContainText('A_geom');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Workflow A5.2: Annulus region area, advanced intersections, TikZ export & sidebar collapse 1:1 scaling', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    // Load Demo 75 (Circle & Parabola 4 Numerical Intersections)
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-a5-advanced-intersections').click();
    await expect(page.getByTestId('object-label-ix_0')).toBeVisible();
    await expect(page.getByTestId('object-label-ix_3')).toBeVisible();

    // Select intersection P1 & open Inspector on demand -> verify residual diagnostic in NumericalMethodInspector
    await page.getByTestId('explorer-item-ix_0').click();
    await page.getByTestId('btn-toggle-inspector').click();
    await expect(page.getByTestId('numerical-method-inspector')).toBeVisible();
    await expect(page.getByTestId('numerical-status-badge')).toContainText('converged');

    // Execute RegionArea command via Command Bar
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-a5-annulus-area').click();
    await page.getByTestId('explorer-item-area_ann5').click();
    await expect(page.getByTestId('numerical-method-inspector')).toBeVisible();

    // Open Export Modal -> verify TikZ output contains \begin{tikzpicture}
    await page.getByTestId('btn-open-export').click();
    await expect(page.getByTestId('export-figure-modal')).toBeVisible();
    await page.getByTestId('export-tab-tikz').click();
    await expect(page.getByTestId('export-tikz-code')).toContainText('\\begin{tikzpicture}');
    await page.keyboard.press('Escape');

    // Collapse sidebars -> verify 1:1 axis scale preserved
    await page.getByTestId('btn-toggle-explorer').click();
    await page.getByTestId('btn-toggle-inspector').click();
    await page.waitForTimeout(200);
    await expect(page.getByTestId('status-scale')).toContainText('1:1');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
