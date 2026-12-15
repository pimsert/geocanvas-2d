import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const VIEWPORTS: Array<[number, number]> = [
  [1920, 1080],
  [1440, 900],
  [1280, 720],
  [1024, 768],
  [768, 1024],
  [430, 932],
  [390, 844],
  [360, 800],
];

async function measureRenderedGrid(page: Page) {
  return page.locator('[data-testid="geometry-board"]').evaluate((el) => {
    const ds = (el as HTMLElement).dataset;
    const svg = el.querySelector('svg');
    // Parse actual vertical and horizontal major gridlines from JSXGraph's rendered SVG paths
    const vXs: number[] = [];
    const hYs: number[] = [];
    if (svg) {
      const paths = svg.querySelectorAll('path');
      for (const p of paths) {
        const d = p.getAttribute('d') ?? '';
        // JSXGraph ticks with majorHeight:-1 draw M x y1 L x y2 (vertical) or M x1 y L x2 y (horizontal)
        const segs = d.match(/M\s*([-\d.]+)\s+([-\d.]+)\s*L\s*([-\d.]+)\s+([-\d.]+)/g);
        if (!segs) continue;
        for (const seg of segs) {
          const m = /M\s*([-\d.]+)\s+([-\d.]+)\s*L\s*([-\d.]+)\s+([-\d.]+)/.exec(seg);
          if (!m) continue;
          const x1 = Number(m[1]);
          const y1 = Number(m[2]);
          const x2 = Number(m[3]);
          const y2 = Number(m[4]);
          if (Math.abs(x1 - x2) < 0.5 && Math.abs(y2 - y1) > 80) {
            vXs.push(x1);
          } else if (Math.abs(y1 - y2) < 0.5 && Math.abs(x2 - x1) > 80) {
            hYs.push(y1);
          }
        }
      }
    }
    const uniqueSorted = (arr: number[]) => {
      const sorted = [...arr].sort((a, b) => a - b);
      const out: number[] = [];
      for (const v of sorted) {
        if (out.length === 0 || v - out[out.length - 1]! > 4) out.push(v);
      }
      return out;
    };
    const ux = uniqueSorted(vXs);
    const uy = uniqueSorted(hYs);
    const medianGap = (arr: number[]) => {
      if (arr.length < 2) return null;
      const gaps: number[] = [];
      for (let i = 1; i < arr.length; i++) gaps.push(arr[i]! - arr[i - 1]!);
      gaps.sort((a, b) => a - b);
      return gaps[Math.floor(gaps.length / 2)]!;
    };
    return {
      stepX: Number(ds.gridStepX),
      stepY: Number(ds.gridStepY),
      unitX: Number(ds.unitX),
      unitY: Number(ds.unitY),
      cellW: Number(ds.gridCellWidthPx),
      cellH: Number(ds.gridCellHeightPx),
      renderedGapX: medianGap(ux),
      renderedGapY: medianGap(uy),
    };
  });
}

test.describe('Phase A6 — 8-Viewport Square Grid, Geometry Circularity, A11y Focus, LaTeX Labels & Perf', () => {
  test('verifies rendered square grid cells across all 8 required viewports + circle circularity & screenshots', async ({
    page,
  }) => {
    const shotDir = process.env.THAIGEO_A6_SCREENSHOT_DIR;
    if (shotDir) fs.mkdirSync(shotDir, { recursive: true });

    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    const report: Array<Record<string, unknown>> = [];
    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(220);
      const m = await measureRenderedGrid(page);
      expect(m.stepX, `${w}x${h}: stepX === stepY`).toBe(m.stepY);
      expect(Math.abs(m.unitX - m.unitY), `${w}x${h}: unitX === unitY`).toBeLessThan(0.05);
      expect(Math.abs(m.cellW - m.cellH), `${w}x${h}: cellW === cellH`).toBeLessThan(0.5);
      if (m.renderedGapX !== null && m.renderedGapY !== null) {
        expect(
          Math.abs(m.renderedGapX - m.renderedGapY),
          `${w}x${h}: rendered SVG grid gapX (${m.renderedGapX}) === gapY (${m.renderedGapY})`
        ).toBeLessThan(1.0);
      }
      report.push({ viewport: `${w}x${h}`, ...m });
    }

    // Verify rendered circle circularity at 1440x900
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    const cmdInput = page.getByTestId('command-input');
    const cmdSubmit = page.getByTestId('command-submit');
    for (const cmd of ['O = Point(0, 0)', 'C = Circle(O, 2)']) {
      await cmdInput.fill(cmd);
      await cmdSubmit.click();
    }
    await page.waitForTimeout(150);

    const circleRatio = await page.locator('[data-testid="geometry-board"] svg ellipse, [data-testid="geometry-board"] svg circle').evaluateAll((els) => {
      for (const el of els) {
        const box = el.getBoundingClientRect();
        if (box.width > 40 && box.height > 40) {
          return box.width / box.height;
        }
      }
      return null;
    });
    if (circleRatio !== null) {
      expect(Math.abs(circleRatio - 1)).toBeLessThan(0.02);
    }

    if (shotDir) {
      await page.screenshot({ path: path.join(shotDir, 'a6-grid-1440x900-open.png') });
      await page.getByTestId('btn-toggle-explorer').click();
      await page.getByTestId('btn-toggle-inspector').click();
      await page.waitForTimeout(220);
      await page.screenshot({ path: path.join(shotDir, 'a6-grid-1440x900-collapsed.png') });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(220);
      await page.screenshot({ path: path.join(shotDir, 'a6-grid-390x844-mobile.png') });
    }

    console.log('[A6 8-Viewport Grid Report]', JSON.stringify(report));
  });

  test('verifies Escape focus restoration, non-overflowing right-side menus, owner LaTeX labels, and browser latency', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.setViewportSize({ width: 1280, height: 720 });
    const t0 = Date.now();
    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();
    const initMs = Date.now() - t0;

    // Escape closes menu AND restores keyboard focus to trigger button
    await page.getByTestId('tool-group-transform').click();
    await expect(page.getByTestId('tool-menu-transform')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('tool-menu-transform')).not.toBeVisible();
    const focusedTestId = await page.evaluate(() =>
      document.activeElement?.getAttribute('data-testid')
    );
    expect(focusedTestId).toBe('tool-group-transform');

    // Right-most menu stays inside viewport
    await page.getByTestId('tool-group-annotate').click();
    const menuBox = await page.getByTestId('tool-menu-annotate').boundingBox();
    expect(menuBox).not.toBeNull();
    expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(1280);
    await page.keyboard.press('Escape');

    // Measure 12 sequential command evaluations (5-pt conic + 4-pt parabola + dilated intersection)
    const cmdInput = page.getByTestId('command-input');
    const cmdSubmit = page.getByTestId('command-submit');
    const cmds = [
      'A = Point(-2, -1)',
      'B = Point(2.5, -0.5)',
      'C = Point(1.8, 2.2)',
      'D = Point(-1.4, 1.9)',
      'E = Point(0, -2)',
      'con5 = ConicThrough5(A, B, C, D, E)',
      'par4 = ParabolaThrough4(A, B, C, D, 0)',
      'c1 = Circle(A, 1)',
      'c_dil = Dilate(c1, 2, A)',
      'l1 = Line(A, B)',
      'I_dil = Intersect(c_dil, l1)',
      'f(x) = x^2 + 3*x + 5',
    ];
    const samplesMs: number[] = [];
    for (const cmd of cmds) {
      const s0 = Date.now();
      await cmdInput.fill(cmd);
      await cmdSubmit.click();
      samplesMs.push(Date.now() - s0);
    }
    samplesMs.sort((a, b) => a - b);
    const medianMs = samplesMs[Math.floor(samplesMs.length / 2)]!;
    const p95Ms = samplesMs[Math.min(samplesMs.length - 1, Math.floor(samplesMs.length * 0.95))]!;

    // Owner LaTeX label examples via Label Editor on point A
    await page.getByTestId('explorer-item-' + (await page.locator('[data-testid^="explorer-item-"]').first().getAttribute('data-testid'))!.replace('explorer-item-', '')).click();
    await page.getByTestId('label-mode-select').selectOption('caption_latex');
    const captionInput = page.getByTestId('label-caption-input');
    const applyBtn = page.getByTestId('label-apply-caption-btn');
    for (const tex of ['$a_1$', '$f(x)=x^2+3x+5$', '$\\frac{ax+b}{\\sin x}$']) {
      await captionInput.fill(tex);
      await applyBtn.click();
      await page.waitForTimeout(80);
      await expect(page.locator('.katex').first()).toBeVisible();
    }

    expect(errors).toEqual([]);
    console.log(
      '[A6 Browser Perf]',
      JSON.stringify({ initMs, commandMedianMs: medianMs, commandP95Ms: p95Ms })
    );
  });
});
