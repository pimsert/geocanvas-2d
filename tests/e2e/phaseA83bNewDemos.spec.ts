import { expect, test, type Page } from '@playwright/test';

async function findPointCenterNearLabel(
  page: Page,
  label: string
): Promise<{ x: number; y: number }> {
  const result = await page.evaluate((targetLabel) => {
    const board = document.querySelector('[data-testid="geometry-board"]');
    if (!board || !board.parentElement) return null;
    const br = board.getBoundingClientRect();

    const labelNodes = Array.from(board.parentElement.querySelectorAll('*')).filter((el) => {
      if (el.children.length > 0) return false;
      if ((el.textContent ?? '').trim() !== targetLabel) return false;
      const r = el.getBoundingClientRect();
      return (
        r.width > 0 &&
        r.height > 0 &&
        r.left >= br.left &&
        r.right <= br.right &&
        r.top >= br.top &&
        r.bottom <= br.bottom
      );
    });

    const ellipses = Array.from(board.querySelectorAll('svg ellipse, svg circle')).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width >= 4 && r.width <= 24 && r.height >= 4 && r.height <= 24;
    });

    if (labelNodes.length === 0 || ellipses.length === 0) return null;

    let best: { x: number; y: number; dist: number } | null = null;
    for (const lbl of labelNodes) {
      const lr = lbl.getBoundingClientRect();
      const lx = lr.left + lr.width / 2;
      const ly = lr.top + lr.height / 2;
      for (const el of ellipses) {
        const er = el.getBoundingClientRect();
        const ex = er.left + er.width / 2;
        const ey = er.top + er.height / 2;
        const dist = Math.hypot(ex - lx, ey - ly);
        if (!best || dist < best.dist) {
          best = { x: ex, y: ey, dist };
        }
      }
    }
    return best ? { x: best.x, y: best.y } : null;
  }, label);

  if (!result) {
    throw new Error(`Could not locate rendered point marker near label "${label}"`);
  }
  return result;
}

async function dragPointByLabel(
  page: Page,
  label: string,
  dx: number,
  dy: number
): Promise<void> {
  const pt = await findPointCenterNearLabel(page, label);
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  await page.mouse.move(pt.x + dx, pt.y + dy, { steps: 10 });
  await page.mouse.up();
}

function parseNumberFromText(text: string | null, pattern: RegExp, label: string): number {
  const match = (text ?? '').match(pattern);
  if (!match || !match[1]) {
    throw new Error(`Could not parse ${label} from "${text ?? ''}"`);
  }
  const value = Number(match[1]);
  if (!Number.isFinite(value)) {
    throw new Error(`Non-finite ${label}: "${match[1]}"`);
  }
  return value;
}

function parseCoordsFromText(text: string | null, label: string): [number, number] {
  const match = (text ?? '').match(/\(\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)\s*\)/);
  if (!match || !match[1] || !match[2]) {
    throw new Error(`Could not parse coordinates for ${label} from "${text ?? ''}"`);
  }
  return [Number(match[1]), Number(match[2])];
}

async function setAndCommitSlider(page: Page, testId: string, value: string): Promise<void> {
  const slider = page.getByTestId(testId);
  await expect(slider).toBeVisible();
  await slider.dispatchEvent('pointerdown');
  await slider.fill(value);
  await slider.dispatchEvent('pointerup');
}

test.describe('Phase A8.3b — Three New v1.3 Native Interactive Demos (#80–#82)', () => {
  test('interactively verifies mathematical relationships in Demo #80 (drag B), Demo #81 (drag C), and Demo #82 (committed sliders + drag compass source B)', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    const screenshotDir = process.env.A83B_SCREENSHOT_DIR;
    const explorer = page.getByTestId('object-explorer');

    // ─── 1. Demo #80 — Native Arcs, Sectors & Directed/Reflex Angles ───
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-v13-arc-sector-angles').click();
    await expect(page.getByTestId('save-status-badge')).toContainText(/ตัวอย่าง|Example/);
    await expect(explorer).toContainText('arc1');
    await expect(explorer).toContainText('sec1');
    await expect(page.getByTestId('explorer-item-ang_ccw')).toContainText('90.00°');
    await expect(page.getByTestId('explorer-item-L_arc')).toContainText('4.712');
    await expect(page.getByTestId('explorer-item-A_sec')).toContainText('7.069');
    if (screenshotDir) {
      await page.screenshot({ path: `${screenshotDir}/a83b-demo80-arc-sector.png` });
    }

    // Drag B leftward/downward to increase CCW sweep angle > 90° and verify L = r*theta, A = 0.5*r^2*theta (r = 3)
    await dragPointByLabel(page, 'B', -150, 90);
    await expect(page.getByTestId('explorer-item-ang_ccw')).not.toContainText('90.00°');

    const degAfter = parseNumberFromText(
      await page.getByTestId('explorer-item-ang_ccw').textContent(),
      /(\d+(?:\.\d+)?)°/,
      'ang_ccw'
    );
    const arcLenAfter = parseNumberFromText(
      await page.getByTestId('explorer-item-L_arc').textContent(),
      /L_arc[^\d]*(\d+(?:\.\d+)?)/,
      'L_arc'
    );
    const secAreaAfter = parseNumberFromText(
      await page.getByTestId('explorer-item-A_sec').textContent(),
      /A_sec[^\d]*(\d+(?:\.\d+)?)/,
      'A_sec'
    );
    const thetaRad = (degAfter * Math.PI) / 180;
    expect(degAfter).toBeGreaterThan(100);
    expect(degAfter).toBeLessThan(260);
    expect(Math.abs(arcLenAfter - 3 * thetaRad)).toBeLessThan(0.05);
    expect(Math.abs(secAreaAfter - 0.5 * 9 * thetaRad)).toBeLessThan(0.05);

    // ─── 2. Demo #81 — Polygon Edge Constructions & Boundary Intersections ───
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-v13-polygon-edge-ops').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();
    await page.getByTestId('unsaved-guard-discard').click();

    await expect(explorer).toContainText('poly1');
    await expect(page.getByTestId('explorer-item-proj_h')).toContainText('(2.00, -2.00)');
    await expect(page.getByTestId('explorer-item-area_poly')).toContainText('27.00');
    if (screenshotDir) {
      await page.screenshot({ path: `${screenshotDir}/a83b-demo81-polygon-edges.png` });
    }

    // Drag C rightward and verify:
    // - projection H moves rightward while staying on the supporting line y = -2 of edge AB
    // - boundary intersection I2 stays strictly on line FG (y = 2x - 2)
    await dragPointByLabel(page, 'C', 140, 0);
    await expect(page.getByTestId('explorer-item-proj_h')).not.toContainText('(2.00, -2.00)');

    const [hx, hy] = parseCoordsFromText(
      await page.getByTestId('explorer-item-proj_h').textContent(),
      'proj_h'
    );
    const [i2x, i2y] = parseCoordsFromText(
      await page.getByTestId('explorer-item-ix_fg_1').textContent(),
      'ix_fg_1'
    );
    expect(hx).toBeGreaterThan(2.5);
    expect(Math.abs(hy - -2)).toBeLessThan(0.05);
    // Line FG passes through (-1, -4) and (3, 4) -> y = 2x - 2
    expect(Math.abs(i2y - (2 * i2x - 2))).toBeLessThan(0.05);

    // ─── 3. Demo #82 — Parameter Constructions, Compass & Angle with Given Size ───
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-v13-parameter-constructions').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();
    await page.getByTestId('unsaved-guard-discard').click();

    await expect(explorer).toContainText('PQ');
    await expect(explorer).toContainText('compassC');
    await expect(page.getByTestId('explorer-item-angAlpha')).toContainText('90.00°');

    // Commit sliders using object-specific test IDs (slider-input-sl_L, slider-input-sl_alpha)
    await setAndCommitSlider(page, 'slider-input-sl_L', '5');
    await setAndCommitSlider(page, 'slider-input-sl_alpha', '135');

    await expect(page.getByTestId('explorer-item-lenPQ')).toContainText('5.00');
    await expect(page.getByTestId('explorer-item-angAlpha')).toContainText('135.00°');

    // Drag Compass source point B rightward and verify compassC radius matches live |AB|
    // AND verify committed slider alpha = 135.00° persists across the drag
    await dragPointByLabel(page, 'B', 90, 0);
    await expect(page.getByTestId('explorer-item-compassC')).not.toContainText('r = 3.00');

    const abLenAfter = parseNumberFromText(
      await page.getByTestId('explorer-item-segAB').textContent(),
      /L\s*=\s*(\d+(?:\.\d+)?)/,
      'segAB'
    );
    const compassRadiusAfter = parseNumberFromText(
      await page.getByTestId('explorer-item-compassC').textContent(),
      /r\s*=\s*(\d+(?:\.\d+)?)/,
      'compassC'
    );
    expect(abLenAfter).toBeGreaterThan(3.5);
    expect(compassRadiusAfter).toBeGreaterThan(3.5);
    expect(Math.abs(compassRadiusAfter - abLenAfter)).toBeLessThan(0.05);
    await expect(page.getByTestId('explorer-item-angAlpha')).toContainText('135.00°');
    await expect(page.getByTestId('explorer-item-lenPQ')).toContainText('5.00');

    if (screenshotDir) {
      await page.screenshot({ path: `${screenshotDir}/a83b-demo82-parameters.png` });
    }

    expect(errors).toEqual([]);
  });
});
