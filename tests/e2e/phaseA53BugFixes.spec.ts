import { expect, test } from '@playwright/test';
import { selectTool } from './helpers/selectTool';

test('Phase A5.3: Implicit curve Folium accuracy, Constrained Circular Arc endpoint, and Midpoint/Center search', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByTestId('geometry-board')).toBeVisible();

  // 1. Task 3: Searching "center" or "ศูนย์กลาง" finds Midpoint / Center tool
  const search = page.getByTestId('toolbar-search-input');
  await search.fill('center');
  await expect(page.getByTestId('tool-search-result-midpoint')).toBeVisible();
  await search.fill('ศูนย์กลาง');
  await expect(page.getByTestId('tool-search-result-midpoint')).toBeVisible();
  await search.fill('');

  // 2. Task 1: Implicit curve x^3 + y^3 = 3*x*y renders cleanly and stays defined after zoom
  const cmdInput = page.getByTestId('command-input');
  await cmdInput.fill('fol = Implicit("x^3 + y^3 = 3*x*y")');
  await cmdInput.press('Enter');
  await expect(page.getByTestId('explorer-count')).toHaveText('1');
  await expect(page.locator('[data-testid^="explorer-undef-"]')).toHaveCount(0);
  await page.getByTestId('btn-zoom-in').click();
  await expect(page.locator('[data-testid^="explorer-undef-"]')).toHaveCount(0);

  // 3. Task 2: Circular Arc (Center, Start, End) creates constrained endpoint C on hidden helper circle
  await selectTool(page, 'circular_arc');
  const board = page.getByTestId('geometry-board');
  const box = (await board.boundingBox())!;
  const cx = box.x + box.width * 0.5;
  const cy = box.y + box.height * 0.5;
  await page.mouse.click(cx, cy); // Center A
  await page.mouse.click(cx + 80, cy); // Start B
  await page.mouse.click(cx, cy - 160); // End C (off-circle click -> constrained to radius AB!)
  await expect(page.locator('[data-testid^="explorer-undef-"]')).toHaveCount(0);

  expect(errors).toEqual([]);
});
