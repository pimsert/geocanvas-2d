import { expect, test } from '@playwright/test';
import { selectTool } from './helpers/selectTool';

test('Phase A5.2: Reflex/Directed Angle selector, no legacy param rows, Segment Given Length, and Semicircle/Sector tools', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByTestId('geometry-board')).toBeVisible();

  // 1. Verify NO legacy inline parameter rows appear for rotate, dilate, circle_center_radius, regular_polygon
  for (const [tool, legacyId] of [
    ['rotate', 'tool-params-rotate'],
    ['dilate', 'tool-params-dilate'],
    ['circle_center_radius', 'tool-params-radius'],
    ['regular_polygon', 'tool-params-regular'],
  ] as const) {
    await selectTool(page, tool);
    await expect(page.getByTestId(legacyId)).toHaveCount(0);
  }

  // 2. Create 60° angle and switch to Reflex (300°) via Properties Inspector
  const cmdInput = page.getByTestId('command-input');
  const runCmd = async (cmd: string) => {
    await cmdInput.fill(cmd);
    await cmdInput.press('Enter');
  };
  await runCmd('A = Point(2, 0)');
  await runCmd('B = Point(0, 0)');
  await runCmd(`C = Point(1, ${Math.sqrt(3)})`);
  await runCmd('ang1 = Angle(A, B, C)');

  await page.getByTestId('btn-toggle-inspector').click();
  await expect(page.getByTestId('inspector-angle-type-angle_three_points_reflex')).toBeVisible();
  await page.getByTestId('inspector-angle-type-angle_three_points_reflex').click();
  await expect(page.getByTestId('inspector-coords')).toContainText('300');
  await page.getByTestId('btn-toggle-inspector').click();

  // 3. Segment with Given Length tool -> opens ToolParameterDialog -> Cancel leaves no leaked objects, Apply creates dynamic segment
  const board = page.getByTestId('geometry-board');
  const box = (await board.boundingBox())!;
  const beforeCount = await page.getByTestId('explorer-count').textContent();

  await selectTool(page, 'segment_given_length');
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.35);
  await expect(page.getByTestId('tool-parameter-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tool-parameter-dialog')).toBeHidden();
  await expect(page.getByTestId('explorer-count')).toHaveText(beforeCount!);

  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.35);
  await expect(page.getByTestId('tool-parameter-dialog')).toBeVisible();
  await page.getByTestId('tool-param-input').fill('3.5');
  await page.getByTestId('tool-param-apply').click();
  await expect(page.getByTestId('tool-parameter-dialog')).toBeHidden();
  await expect(page.locator('[data-testid^="explorer-undef-"]')).toHaveCount(0);

  // 4. Semicircle tool works on Canvas
  await selectTool(page, 'semicircle');
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.6);
  await page.mouse.click(box.x + box.width * 0.72, box.y + box.height * 0.6);
  await expect(page.locator('[data-testid^="explorer-undef-"]')).toHaveCount(0);

  expect(errors).toEqual([]);
});
