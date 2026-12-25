import { expect, test } from '@playwright/test';
import { selectTool } from './helpers/selectTool';

test('Phase A5.1: Automatic right-angle marker, contextual parameter dialog, segment circle, angle given size, and clean cancel', async ({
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

  // 1. Right-angle marker automatically shows square for 90° and can be toggled in Properties Inspector
  await runCmd('A = Point(0, 3)');
  await runCmd('B = Point(0, 0)');
  await runCmd('C = Point(3, 0)');
  await runCmd('s1 = Segment(B, C)');
  await runCmd('ang1 = Angle(A, B, C)');
  await expect(page.getByTestId('explorer-count')).toHaveText('5');

  // Open Inspector -> verify Angle Marker Mode selector is visible for ang1
  await page.getByTestId('btn-toggle-inspector').click();
  await expect(page.getByTestId('inspector-angle-marker-auto')).toBeVisible();
  await page.getByTestId('inspector-angle-marker-arc').click();
  await page.getByTestId('inspector-angle-marker-auto').click();
  await page.getByTestId('btn-toggle-inspector').click();

  // 2. Circle with Radius tool -> opens unified contextual parameter dialog -> Cancel leaves ZERO objects!
  await selectTool(page, 'circle_center_radius');
  const board = page.getByTestId('geometry-board');
  const box = (await board.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.3);
  await expect(page.getByTestId('tool-parameter-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tool-parameter-dialog')).toBeHidden();
  // Count MUST remain 5 (no leaked center point or partial circle!)
  await expect(page.getByTestId('explorer-count')).toHaveText('5');

  // 3. Circle with Radius using segment chip s1 -> creates dynamic circle (center + hidden length helper + circle)
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.3);
  await expect(page.getByTestId('tool-parameter-dialog')).toBeVisible();
  await page.getByTestId('tool-param-chip-s1').click();
  await page.getByTestId('tool-param-apply').click();
  await expect(page.getByTestId('tool-parameter-dialog')).toBeHidden();
  await expect(page.getByTestId('explorer-count')).toHaveText('8');

  // 4. Angle with Given Size tool -> click arm & vertex -> dialog opens -> select ang1 chip -> Apply
  await selectTool(page, 'angle_given_size');
  await page.mouse.click(box.x + box.width * 0.7, box.y + box.height * 0.65);
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.65);
  await expect(page.getByTestId('tool-parameter-dialog')).toBeVisible();
  await page.getByTestId('tool-param-chip-ang1').click();
  await page.getByTestId('tool-param-apply').click();
  await expect(page.getByTestId('tool-parameter-dialog')).toBeHidden();
  // +2 staged pts + rotated point + angle measurement = 12
  await expect(page.getByTestId('explorer-count')).toHaveText('12');
  await expect(page.locator('[data-testid^="explorer-undef-"]')).toHaveCount(0);

  expect(errors).toEqual([]);
});
