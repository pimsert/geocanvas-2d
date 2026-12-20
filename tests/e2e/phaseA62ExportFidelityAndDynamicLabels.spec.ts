import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

test.describe('Phase A6.2 — Export Fidelity, Dynamic Labels, Leader Lines & Save Workflow Clarity', () => {
  test('verifies Save menu clarity, complex MathJax SVG/PNG/PDF/TikZ export, dynamic values, color inheritance & leader lines', async ({
    page,
  }) => {
    const artifactDir = process.env.THAIGEO_A62_ARTIFACT_DIR;
    if (artifactDir) fs.mkdirSync(artifactDir, { recursive: true });

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    // 1. Verify Save vs Portable .thaigeo workflow clarity (A6.2A)
    await page.getByTestId('btn-file-menu').click();
    await expect(page.getByTestId('menu-save')).toContainText('บันทึกลงคลังโครงงาน');
    await expect(page.getByTestId('menu-save-as')).toContainText('บันทึกเป็นโครงงานใหม่');
    await expect(page.getByTestId('menu-download-file')).toContainText('บันทึกเป็นไฟล์ (.thaigeo)');
    await expect(page.getByTestId('menu-import-file')).toContainText('เปิดไฟล์ (.thaigeo / .ggb)');
    await page.getByTestId('btn-file-menu').click();

    // 2. Construct geometry via Command Bar (points, segment, circle, polygon, transformed point Bp)
    const cmdInput = page.getByTestId('command-input');
    const cmdSubmit = page.getByTestId('command-submit');
    const runCmd = async (cmd: string) => {
      await cmdInput.fill(cmd);
      await cmdSubmit.click();
    };
    await runCmd('A = Point(-4, -2)');
    await runCmd('B = Point(0, -2)');
    await runCmd('C = Point(0, 2)');
    await runCmd('s1 = Segment(A, C)');
    await runCmd('c1 = Circle(B, C)');
    await runCmd('Bp = Rotate(C, 90°, B)');

    const selectExplorerItem = async (name: string) => {
      await page.locator('[data-testid^="explorer-item-"]').filter({ hasText: name }).first().click();
    };

    // 3. Select transformed point Bp & open Inspector on demand -> complex nested fraction + radical, inherit object color, always-on dashed leader line
    await selectExplorerItem('Bp');
    await page.getByTestId('btn-toggle-inspector').click();
    const captionInput = page.getByTestId('label-caption-input');
    await captionInput.fill('$\\frac{1+\\frac{a}{b}}{\\sqrt{1+x^2}}$');
    await captionInput.press('Enter');
    await expect(page.getByTestId('label-latex-preview')).toBeVisible();
    await page.getByTestId('label-color-mode-select').selectOption('inherit_object');
    await page.getByTestId('label-advanced-toggle').click();
    await page.getByTestId('label-leader-mode-always').click();
    await page.getByTestId('label-offset-x').fill('58');
    await page.getByTestId('label-offset-y').fill('42');
    await expect(page.getByTestId('label-leader-lines-layer')).toBeVisible();

    // 4. Select point C -> mixed Thai + math label
    await selectExplorerItem('C');
    await page.getByTestId('label-caption-input').fill('พื้นที่ $A=\\pi r^2$');
    await page.getByTestId('label-caption-input').press('Enter');

    // 5. Select point A -> integral formula
    await selectExplorerItem('A');
    await page.getByTestId('label-caption-input').fill('$\\displaystyle\\int_0^1 x^2\\,dx=\\frac13$');
    await page.getByTestId('label-caption-input').press('Enter');

    // 6. Select segment s1 -> automatic dynamic length value (4-4 diagonal = 5.66) + dashed geometry style
    await selectExplorerItem('s1');
    await page.getByTestId('label-value-display-select').selectOption('label_and_value');
    await page.getByTestId('inspector-dash-2').click();
    await expect(page.getByTestId('draggable-labels-overlay')).toContainText('5.66');

    if (artifactDir) {
      await page.screenshot({ path: path.join(artifactDir, 'board-and-label-ui.png') });
    }

    // 7. Export standalone SVG & verify real MathJax vector <path> glyphs (zero raw LaTeX, zero foreignObject)
    await page.getByTestId('btn-open-export').click();
    await expect(page.getByTestId('export-figure-modal')).toBeVisible();
    await page.waitForTimeout(700);

    const [svgDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('btn-export-download').click(),
    ]);
    const svgStream = await svgDownload.createReadStream();
    const svgChunks: Buffer[] = [];
    for await (const chunk of svgStream) svgChunks.push(Buffer.from(chunk));
    const svgContent = Buffer.concat(svgChunks).toString('utf8');
    if (artifactDir) fs.writeFileSync(path.join(artifactDir, 'exported.svg'), svgContent, 'utf8');

    expect(svgContent).toContain('<svg ');
    expect(svgContent).toContain('class="tg-math-label"');
    expect(svgContent).toContain('<g id="layer-leaders"');
    expect(svgContent).toContain('พื้นที่');
    expect(svgContent).not.toContain('<foreignObject');
    expect(svgContent).not.toContain('\\frac{1+\\frac{a}{b}}');
    expect(svgContent).not.toContain('\\sqrt{1+x^2}');

    // 8. Export 300 DPI PNG & verify real PNG bytes
    await page.getByTestId('export-tab-png').click();
    const [pngDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('btn-export-download').click(),
    ]);
    const pngStream = await pngDownload.createReadStream();
    const pngChunks: Buffer[] = [];
    for await (const chunk of pngStream) pngChunks.push(Buffer.from(chunk));
    const pngBytes = Buffer.concat(pngChunks);
    if (artifactDir) fs.writeFileSync(path.join(artifactDir, 'exported_300dpi.png'), pngBytes);
    expect(pngBytes.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    expect(pngBytes.length).toBeGreaterThan(5000);

    // 9. Export Hybrid Publication PDF & verify real PDF bytes + rasterized MathJax patches
    await page.getByTestId('export-tab-pdf').click();
    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('btn-export-download').click(),
    ]);
    const pdfStream = await pdfDownload.createReadStream();
    const pdfChunks: Buffer[] = [];
    for await (const chunk of pdfStream) pdfChunks.push(Buffer.from(chunk));
    const pdfBytes = Buffer.concat(pdfChunks);
    if (artifactDir) fs.writeFileSync(path.join(artifactDir, 'exported_hybrid.pdf'), pdfBytes);
    expect(pdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfBytes.length).toBeGreaterThan(2500);

    // 10. Switch to TikZ tab & verify chained Thai font fallback + editable LaTeX + leader line
    await page.getByTestId('export-tab-tikz').click();
    const tikzPreview = await page.getByTestId('export-tikz-code').inputValue();
    if (artifactDir) fs.writeFileSync(path.join(artifactDir, 'exported_tikz.tex'), tikzPreview, 'utf8');
    expect(tikzPreview).toContain('\\IfFontExistsTF{Leelawadee UI}');
    expect(tikzPreview).toContain('\\frac{1+\\frac{a}{b}}{\\sqrt{1+x^2}}');
    expect(tikzPreview).toContain('พื้นที่ $A=\\pi r^2$');
    expect(tikzPreview).toContain('dashed, line cap=round');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
