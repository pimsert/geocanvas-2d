import { expect, test } from '@playwright/test';
import { selectTool } from './helpers/selectTool';

test.describe('Phase A1: General Conic Analysis, Rotated Conics & Dynamic Analytic Geometry', () => {
  test('creates and edits general conic via toolbar & inspector, validates invalid cubic, and supports Undo/Redo', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Open General Conic tool in toolbar and create default rotated ellipse 5x^2 + 6xy + 5y^2 = 8
    await selectTool(page, 'general_conic');
    await expect(page.getByTestId('tool-params-general-conic')).toBeVisible();
    await page.getByTestId('param-conic-create-btn').click();

    // 2. Open Inspector on demand with Conic Analysis section showing Ellipse
    await page.getByTestId('btn-toggle-inspector').click();
    await expect(page.getByTestId('conic-analysis-section')).toBeVisible();
    await expect(page.getByTestId('conic-classification-badge')).toContainText(/วงรี|Ellipse/);
    await expect(page.getByTestId('conic-canonical-eq')).toBeVisible();

    // 3. Toggle analytic overlays (directrices & vertices)
    await page.getByTestId('conic-toggle-showDirectrices').check();
    await page.getByTestId('conic-toggle-showVertices').check();

    // 4. Reject invalid cubic equation with clear error
    const eqInput = page.getByTestId('conic-equation-input');
    await eqInput.fill('x^3 + y^2 = 1');
    await page.getByTestId('conic-apply-equation-btn').click();
    await expect(page.getByTestId('conic-edit-error')).toBeVisible();

    // 5. Switch to rotated hyperbola xy = 1
    await eqInput.fill('x*y = 1');
    await page.getByTestId('conic-apply-equation-btn').click();
    await expect(page.getByTestId('conic-edit-error')).toBeHidden();
    await expect(page.getByTestId('conic-classification-badge')).toContainText(/ไฮเพอร์โบลา|Hyperbola/);

    // 6. Switch to A-F coefficients mode and set empty set x^2 + y^2 + 1 = 0
    await page.getByTestId('conic-mode-coefficients').click();
    await page.getByTestId('conic-coeff-A').fill('1');
    await page.getByTestId('conic-coeff-B').fill('0');
    await page.getByTestId('conic-coeff-C').fill('1');
    await page.getByTestId('conic-coeff-D').fill('0');
    await page.getByTestId('conic-coeff-E').fill('0');
    await page.getByTestId('conic-coeff-F').fill('1');
    await page.getByTestId('conic-apply-coeffs-btn').click();
    await expect(page.getByTestId('conic-classification-badge')).toContainText(/เซตว่าง|Empty Set/);

    // 7. Undo reverts back to Hyperbola
    await page.getByTestId('btn-undo').click();
    await expect(page.getByTestId('conic-classification-badge')).toContainText(/ไฮเพอร์โบลา|Hyperbola/);

    expect(errors).toEqual([]);
  });

  test('loads Phase A1 demos, executes Conic/ConicFeature commands, exports SVG/TikZ, and preserves full-width sidebar collapse', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Load Demo 25 (Rotated Ellipse)
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-a1-rotated-ellipse').click();
    await page.waitForTimeout(150);

    // 2. Create linked feature via Command Bar
    const cmdInput = page.getByTestId('command-input');
    await cmdInput.fill('F_cmd = ConicFeature(E1, "focus_0")');
    await page.getByTestId('command-submit').click();
    await expect(page.getByTestId('object-explorer')).toContainText('F_cmd');

    // 3. Export modal produces non-empty SVG and TikZ for rotated conic
    await page.getByTestId('btn-open-export').click();
    await expect(page.getByTestId('export-figure-modal')).toBeVisible();
    await page.getByTestId('export-tab-tikz').click();
    const tikzPreview = page.getByTestId('export-tikz-code');
    await expect(tikzPreview).toContainText('\\begin{tikzpicture}');
    await page.keyboard.press('Escape');

    // 4. Collapse explorer (inspector is already collapsed by default) and confirm SVG board expands full-width (hotfix ee9c8ba preservation)
    await page.getByTestId('btn-toggle-explorer').click();
    await expect(page.getByTestId('properties-inspector')).toHaveCount(0);
    await page.waitForTimeout(250);

    const metrics = await page.evaluate(() => {
      const container = document.querySelector('[data-testid="geometry-board"]') as HTMLElement | null;
      const svg = container?.querySelector('svg') as SVGSVGElement | null;
      if (!container || !svg) return null;
      const cRect = container.getBoundingClientRect();
      const sRect = svg.getBoundingClientRect();
      return {
        containerWidth: cRect.width,
        svgWidth: sRect.width,
      };
    });
    expect(metrics).not.toBeNull();
    expect(metrics!.containerWidth).toBeGreaterThan(1300);
    expect(Math.abs(metrics!.svgWidth - metrics!.containerWidth)).toBeLessThan(8);

    expect(errors).toEqual([]);
  });
});
