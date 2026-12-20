import { expect, test } from '@playwright/test';
import { selectTool } from './helpers/selectTool';

test.describe('Phase A4: Draggable LaTeX Labels, Inequalities & Vector Regions', () => {
  test('Workflow A4.1–A4.2: Draggable LaTeX labels preserve parent coords, support single-transaction Undo/Redo, and render KaTeX + Thai', async ({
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

    // Open Demo 66 (Publication Figure with Draggable LaTeX & Mixed Thai Labels)
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-a4-publication-latex-labels').click();

    // Verify draggable labels overlay renders KaTeX & Thai labels
    const labelA1 = page.getByTestId('object-label-p_a1');
    await expect(labelA1).toBeVisible();
    await expect(labelA1.locator('.katex')).toBeVisible();

    const labelO = page.getByTestId('object-label-p_o');
    await expect(labelO).toBeVisible();
    await expect(labelO).toContainText('จุดศูนย์กลาง');

    // Select p_a1 by clicking its label, open Inspector on demand, and verify parent coords are (2.000, 0.000)
    await labelA1.click();
    await page.getByTestId('btn-toggle-inspector').click();
    await expect(page.getByTestId('inspector-coords')).toContainText('(2.000, 0.000)');
    await expect(page.getByTestId('math-label-editor')).toBeVisible();
    await page.getByTestId('label-advanced-toggle').click();
    const oxBefore = Number(await page.getByTestId('label-offset-x').inputValue());
    const oyBefore = Number(await page.getByTestId('label-offset-y').inputValue());

    // Drag the label directly by (+60px, -40px) — parent point MUST NOT move!
    const box = await labelA1.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx + 60, cy - 40, { steps: 6 });
      await page.mouse.up();
    }

    // Label offset changed, parent coordinates UNCHANGED!
    const oxAfter = Number(await page.getByTestId('label-offset-x').inputValue());
    const oyAfter = Number(await page.getByTestId('label-offset-y').inputValue());
    expect(Math.abs(oxAfter - oxBefore)).toBeGreaterThan(30);
    expect(Math.abs(oyAfter - oyBefore)).toBeGreaterThan(20);
    await expect(page.getByTestId('inspector-coords')).toContainText('(2.000, 0.000)');

    // Single-transaction Undo restores exact original label offset
    await page.getByTestId('btn-undo').click();
    expect(Number(await page.getByTestId('label-offset-x').inputValue())).toBe(oxBefore);
    expect(Number(await page.getByTestId('label-offset-y').inputValue())).toBe(oyBefore);

    // Redo re-applies dragged offset
    await page.getByTestId('btn-redo').click();
    expect(Number(await page.getByTestId('label-offset-x').inputValue())).toBe(oxAfter);

    // Lock label & Reset label button
    await page.getByTestId('label-lock-btn').click();
    await expect(page.getByTestId('label-offset-x')).toBeDisabled();
    await page.getByTestId('label-lock-btn').click();
    await page.getByTestId('label-reset-btn').click();
    expect(Number(await page.getByTestId('label-offset-x').inputValue())).toBe(8);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Workflow A4.3–A4.4: Create Inequality Region via Toolbar, switch Vector Hatch Pattern, and verify Sidebar Collapse 1:1 scale', async ({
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

    // Create chained annulus via Inequality toolbar strip
    await selectTool(page, 'inequality_region');
    await expect(page.getByTestId('tool-params-inequality')).toBeVisible();
    await page.getByTestId('param-ineq-input').fill('1 <= x^2 + y^2 <= 4');
    await page.getByTestId('param-ineq-create-btn').click();

    await page.getByTestId('btn-toggle-inspector').click();
    await expect(page.getByTestId('inspector-inequality-region-section')).toBeVisible();
    await expect(page.getByTestId('region-eval-badge')).toBeVisible();

    // Switch vector hatch pattern to crosshatch
    await page.getByTestId('region-hatch-select').selectOption('crosshatch');
    await expect(page.getByTestId('region-hatch-select')).toHaveValue('crosshatch');

    // Collapse both sidebars and confirm board stays full-width with 1:1 axis scale
    await page.getByTestId('btn-toggle-explorer').click();
    await page.getByTestId('btn-toggle-inspector').click();
    await page.waitForTimeout(200);
    await expect(page.getByTestId('status-scale')).toContainText('1:1');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
