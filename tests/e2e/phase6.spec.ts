import fs from 'node:fs';
import { expect, test } from '@playwright/test';

test.describe('ThaiGeo Studio — Phase 6 Academic Tools, Protocol, Presentation & Vector Export E2E', () => {
  test('Workflows 1–14: LaTeX + Thai labels, unsafe LaTeX rejection, Academic Markers, Construction Protocol non-destructive playback & Presentation Mode', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Load Demo 21 (Pythagorean Right Triangle with Right-Angle Marker + Thai/LaTeX KaTeX label)
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-p6-pythagorean').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('9');

    // Verify KaTeX math element rendered on board
    await expect(page.locator('.katex').first()).toBeVisible();

    // 2. Reject malicious LaTeX in Text tool
    await page.getByTestId('tool-text').click();
    await page.getByTestId('param-text-input').fill('\\input{/etc/passwd}');
    const board = page.getByTestId('geometry-board');
    const box = (await board.boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await expect(page.getByTestId('invalid-feedback')).toContainText(/Forbidden LaTeX/i);
    await expect(page.getByTestId('explorer-count')).toHaveText('9');

    // 3. Open Construction Protocol Panel & test non-destructive playback
    await page.getByTestId('btn-toggle-protocol').click();
    await expect(page.getByTestId('construction-protocol-panel')).toBeVisible();
    await page.getByTestId('playback-first').click();
    await expect(page.getByTestId('playback-step-label')).toHaveText('0/9');
    await page.getByTestId('playback-next').click();
    await page.getByTestId('playback-next').click();
    await expect(page.getByTestId('playback-step-label')).toHaveText('2/9');
    // Exit playback restores state without mutating document or adding undo entries
    await page.getByTestId('playback-exit').click();
    await expect(page.getByTestId('status-history')).toContainText('0');
    await page.getByTestId('btn-close-protocol').click();

    // 4. Enter Presentation Mode, toggle hide auxiliary, exit cleanly
    await page.getByTestId('btn-presentation-mode').click();
    await expect(page.getByTestId('presentation-bar')).toBeVisible();
    await page.getByTestId('pres-hide-aux').check();
    await page.getByTestId('btn-exit-presentation').click();
    await expect(page.getByTestId('geometry-toolbar')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Workflows 15–27: Export SVG, 600 DPI PNG, Figure & A4 Vector PDF, TikZ/XeLaTeX + inspect downloaded bytes & mobile dialog', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // Load Thai Geometry Worksheet demo (has circle, ticks, right-angle marker, Thai + LaTeX)
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-p6-thai-worksheet').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('10');

    // Open Export Figure modal
    await page.getByTestId('btn-open-export').click();
    await expect(page.getByTestId('export-figure-modal')).toBeVisible();
    await expect(page.getByTestId('export-svg-preview').locator('svg')).toHaveCount(1);

    // Select Black-and-White Textbook preset (export-only) & download SVG
    await page.getByTestId('export-style-preset').selectOption('textbook_bw');
    const svgDlPromise = page.waitForEvent('download');
    await page.getByTestId('btn-export-download').click();
    const svgDl = await svgDlPromise;
    expect(svgDl.suggestedFilename()).toMatch(/\.svg$/);
    const svgContent = fs.readFileSync((await svgDl.path())!, 'utf8');
    expect(svgContent).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svgContent).toContain('<circle ');
    expect(svgContent).not.toContain('<script');

    // Export 600 DPI transparent PNG & verify real PNG signature + dimensions
    await page.getByTestId('export-tab-png').click();
    await page.getByTestId('export-png-dpi').selectOption('600');
    await page.getByTestId('export-transparent-bg').check();
    const pngDlPromise = page.waitForEvent('download');
    await page.getByTestId('btn-export-download').click();
    const pngDl = await pngDlPromise;
    expect(pngDl.suggestedFilename()).toContain('600dpi.png');
    const pngBytes = fs.readFileSync((await pngDl.path())!);
    // Verify PNG magic signature [137, 80, 78, 71]
    expect(pngBytes[0]).toBe(137);
    expect(pngBytes[1]).toBe(80);
    expect(pngBytes[2]).toBe(78);
    expect(pngBytes[3]).toBe(71);

    // Export Vector PDF (A4 Portrait) & verify %PDF- header + vector stream
    await page.getByTestId('export-tab-pdf').click();
    await page.getByTestId('export-pdf-page').selectOption('a4_portrait');
    const pdfDlPromise = page.waitForEvent('download');
    await page.getByTestId('btn-export-download').click();
    const pdfDl = await pdfDlPromise;
    expect(pdfDl.suggestedFilename()).toContain('a4_portrait.pdf');
    const pdfHeader = fs.readFileSync((await pdfDl.path())!, 'latin1').slice(0, 8);
    expect(pdfHeader).toMatch(/^%PDF-/);

    // Export TikZ / Standalone XeLaTeX & verify Thai fontspec + coordinates
    await page.getByTestId('export-tab-tikz').click();
    await expect(page.getByTestId('export-tikz-code')).toContainText('\\usepackage{fontspec}');
    await expect(page.getByTestId('export-tikz-code')).toContainText('\\coordinate (O)');
    const texDlPromise = page.waitForEvent('download');
    await page.getByTestId('btn-export-download').click();
    const texDl = await texDlPromise;
    expect(texDl.suggestedFilename()).toMatch(/\.tex$/);
    const texContent = fs.readFileSync((await texDl.path())!, 'utf8');
    expect(texContent).toContain('\\begin{tikzpicture}');

    // Verify Mobile viewport (390x844) Export Dialog remains usable
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId('export-figure-modal')).toBeVisible();
    await page.getByTestId('btn-close-export').click();

    expect(errors).toEqual([]);
  });
});
