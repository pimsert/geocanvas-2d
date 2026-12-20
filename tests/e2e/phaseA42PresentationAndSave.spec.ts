import { expect, test } from '@playwright/test';

test('Phase A4.2: Presentation View Consistency, Deck Editing & Desktop Save/Save As Workflow', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByTestId('geometry-board')).toBeVisible();

  // 1. Create geometry in Geometry Studio
  const cmdInput = page.getByTestId('command-input');
  await cmdInput.fill('A = Point(0, 0)');
  await cmdInput.press('Enter');
  await cmdInput.fill('B = Point(1, 1)');
  await cmdInput.press('Enter');
  await expect(page.getByTestId('explorer-count')).toHaveText('2');

  // 2. First Save -> opens Unified Save Dialog (choose Local Library only)
  await page.getByTestId('btn-quick-save').click();
  await expect(page.getByTestId('unified-save-modal')).toBeVisible();
  await expect(page.getByTestId('unified-save-modal')).toHaveAttribute('data-mode', 'save');
  await page.getByTestId('unified-save-filename').fill('Desktop-Save-Test');
  await page.getByTestId('unified-save-to-file').uncheck();
  await page.getByTestId('unified-save-confirm').click();
  await expect(page.getByTestId('unified-save-library-status')).toHaveAttribute('data-status', 'saved');
  await page.getByTestId('unified-save-cancel').click();
  await expect(page.getByTestId('unified-save-modal')).toHaveCount(0);

  // 3. Edit again, then click Save -> saves directly to remembered Local Library WITHOUT reopening dialog!
  await cmdInput.fill('C = Point(2, 0)');
  await cmdInput.press('Enter');
  await expect(page.getByTestId('explorer-count')).toHaveText('3');
  await page.getByTestId('btn-quick-save').click();
  await expect(page.getByTestId('unified-save-modal')).toHaveCount(0);
  await expect(page.getByTestId('save-status-badge')).toContainText(/บันทึกแล้ว|Saved/);

  // 4. Save As (File -> Save as New Project) -> always opens Unified Save Dialog in 'save_as' mode
  await page.getByTestId('btn-file-menu').click();
  await page.getByTestId('menu-save-as').click();
  await expect(page.getByTestId('unified-save-modal')).toBeVisible();
  await expect(page.getByTestId('unified-save-modal')).toHaveAttribute('data-mode', 'save_as');
  await page.getByTestId('unified-save-cancel').click();

  // 5. Unsaved Changes Guard on File -> New Project when dirty
  await cmdInput.fill('D = Point(3, 1)');
  await cmdInput.press('Enter');
  await page.getByTestId('btn-file-menu').click();
  await page.getByTestId('menu-new-project').click();
  await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();
  await page.getByTestId('unsaved-guard-cancel').click();
  await expect(page.getByTestId('explorer-count')).toHaveText('4');

  // 6. Create 2-slide Deck with vastly different scales (tiny vs large) & test Presentation View controls
  await page.getByTestId('workspace-tab-deck').click();
  await page.getByTestId('deck-empty-create').click();
  await expect(page.getByTestId('deck-slide-rail')).toBeVisible();
  await page.getByTestId('btn-add-blank-slide').click();
  await cmdInput.fill('P = Point(0, 0)');
  await cmdInput.press('Enter');
  await cmdInput.fill('Q = Point(120, 80)');
  await cmdInput.press('Enter');

  // Enter Presentation Mode
  await page.getByTestId('btn-present-deck').click();
  await expect(page.getByTestId('deck-presentation-bar')).toBeVisible();
  await expect(page.getByTestId('pres-view-mode')).toHaveValue('auto_fit');
  await page.getByTestId('pres-btn-fit-view').click();
  await page.getByTestId('pres-btn-zoom-in').click();
  await page.getByTestId('pres-btn-save-view').click();
  await expect(page.getByTestId('pres-btn-restore-view')).toBeEnabled();
  await page.getByTestId('pres-btn-zoom-out').click();
  await page.getByTestId('pres-btn-restore-view').click();
  await page.getByTestId('pres-view-mode').selectOption('uniform_scale');
  await page.getByTestId('pres-view-mode').selectOption('saved_view');
  await page.getByTestId('btn-present-prev').click();
  await page.getByTestId('btn-present-exit').click();
  await expect(page.getByTestId('deck-slide-rail')).toBeVisible();

  expect(errors).toEqual([]);
});
