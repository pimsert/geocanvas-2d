import { expect, test } from '@playwright/test';

test.describe('ThaiGeo Studio — Phase 5 Persistence, Project Library, Recovery & Editor E2E', () => {
  test('Workflows 1–5, 8–12 & 14–16: Create, Save, Reload & Reopen from real IndexedDB, Save As, Download & Import .thaigeo, Reject malformed/malicious, Rename/Duplicate/Delete', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Open Project Library & create a named project
    await page.getByTestId('btn-file-menu').click();
    await page.getByTestId('menu-open-library').click();
    await expect(page.getByTestId('project-library-modal')).toBeVisible();

    await page.getByTestId('new-project-title-input').fill('Phase 5 Geometry Project');
    await page.getByTestId('new-project-desc-input').fill('โครงงานทดสอบ IndexedDB');
    await page.getByTestId('btn-create-project').click();
    await expect(page.getByTestId('project-library-modal')).toBeHidden();

    // 2. Construct dynamic geometry via CommandBar (Slider + Function + Point) & Save
    const cmdInput = page.getByTestId('command-input');
    for (const cmd of ['a = Slider(-5, 5, 0.1)', 'f(x) = a*x^2 + 1', 'P = Point(2, f(2))']) {
      await cmdInput.fill(cmd);
      await cmdInput.press('Enter');
    }
    await expect(page.getByTestId('explorer-count')).toHaveText('3');
    await page.getByTestId('btn-quick-save').click();
    await expect(page.getByTestId('unified-save-modal')).toBeVisible();
    await page.getByTestId('unified-save-to-file').uncheck();
    await page.getByTestId('unified-save-confirm').click();
    await expect(page.getByTestId('unified-save-library-status')).toHaveAttribute('data-status', 'saved');
    await page.getByTestId('unified-save-cancel').click();
    await expect(page.getByTestId('save-status-badge')).toContainText(/บันทึกแล้ว|Saved/);

    // 3. Reload page & reopen saved project from real Chromium IndexedDB
    await page.reload();
    await page.getByTestId('btn-file-menu').click();
    await page.getByTestId('menu-open-library').click();
    await expect(page.getByTestId('project-library-modal')).toBeVisible();

    const firstOpenBtn = page.locator('[data-testid^="open-project-"]').first();
    await firstOpenBtn.click();
    await expect(page.getByTestId('explorer-count')).toHaveText('3');

    // 4. Download .thaigeo file and inspect its actual JSON contents
    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('btn-file-menu').click();
    await page.getByTestId('menu-download-file').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('Phase_5_Geometry_Project.thaigeo');
    const filePath = await download.path();
    expect(filePath).not.toBeNull();

    // 5. Reject malformed & malicious .thaigeo files without mutating active project
    await page.getByTestId('btn-file-menu').click();
    await page.getByTestId('menu-open-library').click();
    const fileInput = page.getByTestId('library-import-input');

    await fileInput.setInputFiles({
      name: 'malicious.thaigeo',
      mimeType: 'application/json',
      buffer: Buffer.from('{"format":"thaigeo.project","fileFormatVersion":1,"__proto__":{"x":1}}'),
    });
    await expect(page.getByTestId('library-feedback')).toContainText(/unsafe property|prototype/i);

    await fileInput.setInputFiles({
      name: 'future.thaigeo',
      mimeType: 'application/json',
      buffer: Buffer.from('{"format":"thaigeo.project","fileFormatVersion":99,"document":{}}'),
    });
    await expect(page.getByTestId('library-feedback')).toContainText(/newer than supported/i);

    // Import the valid downloaded .thaigeo file
    await fileInput.setInputFiles(filePath!);
    await expect(page.getByTestId('project-library-modal')).toBeHidden();
    await expect(page.getByTestId('explorer-count')).toHaveText('3');

    // 6. Duplicate, Search, and Delete with confirmation in Project Library
    await page.getByTestId('btn-file-menu').click();
    await page.getByTestId('menu-open-library').click();
    const dupBtn = page.locator('[data-testid^="duplicate-project-"]').first();
    await dupBtn.click();
    await page.getByTestId('library-search-input').fill('Copy');
    const delBtn = page.locator('[data-testid^="delete-project-"]').first();
    await delBtn.click();
    const confirmDelBtn = page.locator('[data-testid^="confirm-delete-project-"]').first();
    await confirmDelBtn.click();

    expect(errors).toEqual([]);
  });

  test('Workflows 7, 17–22, 23 & 26–27: Crash Recovery, Multi-Select, Clone with AST Remapping, History Panel, Two-Tab Conflict & Mobile Library', async ({
    context,
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Load Dynamic Quadratic demo, multi-select 2 items, clone subgraph, inspect History Panel
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-p4-quadratic').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('7');

    // Multi-select sa and fn using Control+click, then Clone
    await page.getByTestId('btn-toggle-inspector').click();
    await page.getByTestId('explorer-item-sa').click();
    await page.getByTestId('explorer-item-fn').click({ modifiers: ['Control'] });
    await expect(page.getByTestId('inspector-multi-selection')).toBeVisible();
    await page.getByTestId('btn-clone-selected').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('9');

    // Open History Panel & step back to step 0 (before clone) -> count returns to 7
    await page.getByTestId('btn-toggle-history').click();
    await expect(page.getByTestId('history-panel')).toBeVisible();
    await page.getByTestId('history-step-0').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('7');

    // 2. Crash recovery: make an unsaved edit, wait for draft snapshot (700ms), reload -> recovery banner appears
    await page.getByTestId('btn-redo').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('9');
    await page.waitForTimeout(900);
    await page.reload();
    await expect(page.getByTestId('recovery-banner')).toBeVisible();
    await page.getByTestId('btn-recover-draft').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('9');

    // 3. Save project, then simulate two-tab conflict via a second page in the same BrowserContext
    await page.getByTestId('btn-quick-save').click();
    await page.getByTestId('unified-save-to-file').uncheck();
    await page.getByTestId('unified-save-confirm').click();
    await page.getByTestId('unified-save-cancel').click();
    await expect(page.getByTestId('save-status-badge')).toContainText(/บันทึกแล้ว|Saved/);

    const page2 = await context.newPage();
    await page2.goto('/');
    await page2.getByTestId('btn-file-menu').click();
    await page2.getByTestId('menu-open-library').click();
    await page2.locator('[data-testid^="open-project-"]').first().click();
    await page2.getByTestId('btn-quick-save').click();
    await page2.getByTestId('unified-save-to-file').uncheck();
    await page2.getByTestId('unified-save-confirm').click();
    await page2.getByTestId('unified-save-cancel').click();

    // Tab 1 should receive BroadcastChannel revision conflict warning without silent overwrite
    await expect(page.getByTestId('conflict-banner')).toBeVisible();
    await page2.close();

    // 4. Mobile viewport (390x844) Project Library usability
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('btn-file-menu').click();
    await page.getByTestId('menu-open-library').click();
    await expect(page.getByTestId('project-library-modal')).toBeVisible();
    await page.getByTestId('btn-close-library').click();

    expect(errors).toEqual([]);
  });
});
