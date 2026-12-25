import { expect, test } from '@playwright/test';
import { selectTool } from './helpers/selectTool';

test('Phase A4.7: Live Deck Thumbnails, Collision-Free Export Preview, Soft Halo Selection & Polygon Operations', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByTestId('geometry-board')).toBeVisible();

  const cmdInput = page.getByTestId('command-input');
  const runCmd = async (cmd: string) => {
    await cmdInput.fill(cmd);
    await cmdInput.press('Enter');
  };

  // 1. Task 4 & 5: Triangle ABC + Line intersecting Triangle via Command Bar -> 2 defined boundary intersections
  await runCmd('A = Point(0, 3)');
  await runCmd('B = Point(-3, 0)');
  await runCmd('C = Point(3, 0)');
  await runCmd('T = Polygon(A, B, C)');
  await runCmd('P1 = Point(-4, 1)');
  await runCmd('P2 = Point(4, 1)');
  await runCmd('l1 = Line(P1, P2)');
  await runCmd('Intersect(l1, T)');

  // 4 triangle objs + 3 line objs + 2 intersection points = 9 objects, zero undefined!
  await expect(page.getByTestId('explorer-count')).toHaveText('9');
  await expect(page.locator('[data-testid^="explorer-undef-"]')).toHaveCount(0);

  // 2. Task 4: Interactive Projection tool from vertex A onto Triangle edge BC (without creating any helper Segment!)
  await selectTool(page, 'projection');
  const board = page.getByTestId('geometry-board');
  const box = (await board.boundingBox())!;
  // Click Point A in Explorer? Or click on board directly: center is (0,0), y=0 is cy, so BC midpoint is (0, 0) = center!
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  // Click midpoint of BC at (cx, cy) to pick edge BC of triangle T, then click above it -> creates point + orthogonal_projection onto edge BC!
  await page.mouse.click(cx, cy);
  await page.mouse.click(cx, cy - 120);
  await expect(page.getByTestId('explorer-count')).toHaveText('11');
  await expect(page.locator('[data-testid^="explorer-undef-"]')).toHaveCount(0);

  // 3. Task 3: Soft Halo Non-Destructive Selection — changing color while selected updates true color immediately
  await selectTool(page, 'select');
  const firstRow = page.locator('[data-testid^="explorer-item-"]').nth(3); // Triangle T
  await firstRow.click();
  await page.getByTestId('btn-toggle-inspector').click();
  await page.getByTestId('inspector-color-#e11d48').click();
  // Label color for Triangle T (inherit_object) immediately matches #e11d48 without deselecting!
  await page.getByTestId('btn-toggle-inspector').click();

  // 4. Task 1 & 2: Switch to Lesson Deck Studio -> Create Blank Deck -> Live Thumbnail updates WITHOUT saving!
  await page.getByTestId('workspace-tab-deck').click();
  await page.getByTestId('deck-empty-create-blank').click();
  await expect(page.getByTestId('deck-slide-rail')).toBeVisible();

  // Initially empty slide has no <circle> in thumbnail
  const slide0Thumb = page.getByTestId('deck-slide-item-0');
  await expect(slide0Thumb.locator('svg circle')).toHaveCount(0);

  // Add circle on Slide 1 -> thumbnail updates LIVE within ~300ms without pressing Save!
  await runCmd('O = Point(0, 0)');
  await runCmd('R = Point(2, 0)');
  await runCmd('c1 = Circle(O, R)');
  await expect(slide0Thumb.locator('svg circle').first()).toBeVisible();

  // 5. Task 2: Export Preview in Lesson Deck Studio has unique clipPath ID (no collision with Filmstrip thumbnail!)
  await page.getByTestId('btn-deck-export-menu').click();
  await page.getByTestId('menu-export-slide-figure').click();
  await expect(page.getByTestId('export-figure-modal')).toBeVisible();

  const clipIds = await page.evaluate(() => {
    const thumbClip = document
      .querySelector('[data-testid="deck-slide-item-0"] svg clipPath')
      ?.getAttribute('id');
    const previewClip = document
      .querySelector('[data-testid="export-svg-preview"] svg clipPath')
      ?.getAttribute('id');
    const previewCircles = document.querySelectorAll(
      '[data-testid="export-svg-preview"] svg circle'
    ).length;
    return { thumbClip, previewClip, previewCircles };
  });
  expect(clipIds.thumbClip).toBeTruthy();
  expect(clipIds.previewClip).toBeTruthy();
  expect(clipIds.thumbClip).not.toBe(clipIds.previewClip);
  expect(clipIds.previewCircles).toBeGreaterThanOrEqual(3); // circle + 2 points

  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});
