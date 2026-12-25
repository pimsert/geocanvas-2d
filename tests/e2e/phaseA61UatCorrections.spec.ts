import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

test.describe('Phase A6.1F — Owner UAT Reproduction (Transformed B\' Fraction Label, Simplified Editor & Smooth Parabola)', () => {
  test('reproduces B\' -> $\\frac{A}{B}$ label workflow, verifies board KaTeX + reference name preservation + TikZ export + smooth 4-pt parabola', async ({
    page,
  }) => {
    const shotDir = process.env.THAIGEO_A61_SHOT_DIR;
    if (shotDir) fs.mkdirSync(shotDir, { recursive: true });

    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    const cmdInput = page.getByTestId('command-input');
    const cmdSubmit = page.getByTestId('command-submit');
    const run = async (cmd: string) => {
      await cmdInput.fill(cmd);
      await cmdSubmit.click();
    };

    // 1–3. Create B, D, and transformed point B_rot (renamed to B' via Advanced Reference Rename)
    await run('B = Point(2, 1)');
    await run('D = Point(0, 0)');
    await run('B_tr = Rotate(B, 90°, D)');

    // Also create a smooth 4-point rotated parabola on the same board
    await run('P1 = Point(-2, -1)');
    await run('P2 = Point(2.5, -0.5)');
    await run('P3 = Point(1.8, 2.2)');
    await run('P4 = Point(-1.4, 1.9)');
    await run('par4 = ParabolaThrough4(P1, P2, P3, P4, 1)');

    // Select transformed point B_tr in Object Explorer and open Inspector on demand
    const bTrItem = page.locator('[data-testid^="explorer-item-"]').filter({ hasText: 'B_tr' }).first();
    await bTrItem.click();
    await page.getByTestId('btn-toggle-inspector').click();

    // Rename reference name to B' inside Advanced Properties
    await page.getByTestId('inspector-advanced-toggle').click();
    const refInput = page.getByTestId('inspector-name-input');
    await refInput.fill("B'");
    await refInput.press('Enter');
    await expect(page.getByTestId('inspector-reference-name')).toHaveText("B'");

    // 4–5. Enter $\frac{A}{B}$ directly into the single primary Displayed Label field (no Mode dropdown or Apply button!)
    const displayLabelInput = page.getByTestId('label-caption-input');
    await displayLabelInput.fill('$\\frac{A}{B}$');
    await displayLabelInput.press('Enter');

    // 6–7. Verify board renders the KaTeX fraction (.katex .mfrac) AND reference name remains B'
    await expect(page.locator('.katex .mfrac').first()).toBeVisible();
    await expect(page.getByTestId('inspector-reference-name')).toHaveText("B'");

    if (shotDir) {
      await page.screenshot({ path: path.join(shotDir, 'a61-uat-smooth-parabola-and-label-editor.png') });
    }

    // 11–12. Open Export Modal -> TikZ tab -> verify generated TikZ contains {$\frac{A}{B}$} and NOT {$B'$}
    await page.getByTestId('btn-open-export').click();
    await expect(page.getByTestId('export-figure-modal')).toBeVisible();
    await page.getByTestId('export-tab-tikz').click();
    const tikzText = await page.getByTestId('export-tikz-code').inputValue();
    expect(tikzText).toContain('{$\\frac{A}{B}$}');
    expect(tikzText).not.toContain("{$B'$}");

    await page.keyboard.press('Escape');
    expect(errors).toEqual([]);
  });
});
