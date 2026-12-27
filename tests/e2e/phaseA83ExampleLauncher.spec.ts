import { expect, test } from '@playwright/test';

async function createPointViaCommandBar(page: import('@playwright/test').Page, cmd: string) {
  const input = page.getByTestId('command-input');
  await input.fill(cmd);
  await input.press('Enter');
}

test.describe('Phase A8.3a — Safe Example Launch Foundation', () => {
  test('Clean example launch shows Example badge (S04), protects dirty edits with Save/Cancel/Escape, and guards delete-all-objects (S01)', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    // 1. Clean launch from Header shows "Example / ตัวอย่าง" badge rather than claiming persisted "Saved"
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-euler-line').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toHaveCount(0);
    await expect(page.getByTestId('save-status-badge')).toContainText(/ตัวอย่าง|Example/);

    // 2. Edit canvas -> dirty -> launch another demo triggers Unsaved Changes Guard
    await createPointViaCommandBar(page, 'P = Point(3, 4)');
    await expect(page.getByTestId('save-status-badge')).toContainText(/ยังไม่บันทึก|Unsaved/);

    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-triangle-circumcircle').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();

    // Cancel preserves unsaved work
    await page.getByTestId('unsaved-guard-cancel').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toHaveCount(0);
    await expect(page.getByTestId('save-status-badge')).toContainText(/ยังไม่บันทึก|Unsaved/);

    // 3. Save -> Escape on UnifiedSaveModal aborts launch cleanly
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-triangle-circumcircle').click();
    await page.getByTestId('unsaved-guard-save').click();
    await expect(page.getByTestId('unified-save-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('unified-save-modal')).toHaveCount(0);
    await expect(page.getByTestId('save-status-badge')).toContainText(/ยังไม่บันทึก|Unsaved/);

    // 4. Save -> Verified Local Library save automatically continues and loads example
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-triangle-circumcircle').click();
    await page.getByTestId('unsaved-guard-save').click();
    await expect(page.getByTestId('unified-save-modal')).toBeVisible();
    await page.getByTestId('unified-save-filename').fill('A83a-Saved-Before-Demo');
    await page.getByTestId('unified-save-to-file').uncheck();
    await page.getByTestId('unified-save-confirm').click();

    await expect(page.getByTestId('unified-save-modal')).toHaveCount(0);
    await expect(page.getByTestId('save-status-badge')).toContainText(/ตัวอย่าง|Example/);
    // F03: Verified Save-and-Continue leaves focus on a logical visible connected control (not BODY)
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document.activeElement !== null &&
            document.activeElement !== document.body &&
            document.activeElement.isConnected
        )
      )
      .toBe(true);
  });

  test('S01: Deleting all objects in a saved project still triggers Unsaved Changes Guard on example launch', async ({
    page,
  }) => {
    await page.goto('/');
    await createPointViaCommandBar(page, 'A = Point(1, 2)');

    // Save to Local Library
    await page.getByTestId('btn-quick-save').click();
    await expect(page.getByTestId('unified-save-modal')).toBeVisible();
    await page.getByTestId('unified-save-filename').fill('A83a-Delete-All-Test');
    await page.getByTestId('unified-save-to-file').uncheck();
    await page.getByTestId('unified-save-confirm').click();
    await expect(page.getByTestId('unified-save-library-status')).toHaveAttribute('data-status', 'saved');
    await page.getByTestId('unified-save-cancel').click();

    // Select all and delete all objects (blur command input first so Ctrl+A selects canvas objects)
    await page.getByTestId('geometry-board').click({ position: { x: 20, y: 20 } });
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Delete');
    await expect(page.getByTestId('save-status-badge')).toContainText(/ยังไม่บันทึก|Unsaved/);

    // Opening a demo MUST trigger guard even though objectCount === 0
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-euler-line').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();
    await page.getByTestId('unsaved-guard-cancel').click();
  });

  test('FR04: Lesson Deck Studio guards dirty inactive Geometry snapshot without losing active slide', async ({
    page,
  }) => {
    await page.goto('/');

    // Create unsaved work in Geometry Studio
    await createPointViaCommandBar(page, 'G = Point(2, 1)');
    await expect(page.getByTestId('save-status-badge')).toContainText(/ยังไม่บันทึก|Unsaved/);

    // Switch to Lesson Deck Studio and create a blank deck with an unsaved point on Slide 1
    await page.getByTestId('workspace-tab-deck').click();
    await expect(page.getByTestId('deck-workspace-empty')).toBeVisible();
    await page.getByTestId('deck-empty-create-blank').click();
    await expect(page.getByTestId('geometry-board')).toBeVisible();
    await createPointViaCommandBar(page, 'S = Point(-2, 2)');

    // Trigger demo launch while in Lesson Deck Studio -> guard must appear for geometry_snapshot while staying in Deck Studio
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-euler-line').click();
    const guard = page.getByTestId('unsaved-guard-modal');
    await expect(guard).toBeVisible();
    await expect(guard).toHaveAttribute('data-target-scope', 'geometry_snapshot');

    // Cancel keeps user in Lesson Deck Studio
    await page.getByTestId('unsaved-guard-cancel').click();
    await expect(page.getByTestId('workspace-tab-deck')).toHaveAttribute('aria-selected', 'true');

    // Retry and Save inactive Geometry snapshot via target-specific UnifiedSaveModal
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-euler-line').click();
    await page.getByTestId('unsaved-guard-save').click();
    const saveModal = page.getByTestId('unified-save-modal');
    await expect(saveModal).toBeVisible();
    await expect(saveModal).toHaveAttribute('data-target-scope', 'geometry_snapshot');

    await page.getByTestId('unified-save-filename').fill('A83a-Paused-Geometry');
    await page.getByTestId('unified-save-to-file').uncheck();
    await page.getByTestId('unified-save-confirm').click();

    // After verified save, switches to Geometry Studio and loads example
    await expect(saveModal).toHaveCount(0);
    await expect(page.getByTestId('workspace-tab-geometry')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('save-status-badge')).toContainText(/ตัวอย่าง|Example/);

    // Switch back to Lesson Deck Studio -> deck and Slide 1 remain intact
    await page.getByTestId('workspace-tab-deck').click();
    await expect(page.getByTestId('workspace-tab-deck')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('deck-workspace-empty')).toHaveCount(0);
  });

  test('S02: Download-only fallback requires explicit user confirmation before loading example', async ({
    page,
  }) => {
    // Force browser download fallback (simulating browsers without File System Access API)
    await page.addInitScript(() => {
      Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true });
    });
    await page.goto('/');
    await createPointViaCommandBar(page, 'D = Point(1, 1)');

    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-euler-line').click();
    await page.getByTestId('unsaved-guard-save').click();
    await expect(page.getByTestId('unified-save-modal')).toBeVisible();

    // Uncheck Local Library, keep File checked (triggers browser download fallback in headless Chromium)
    await page.getByTestId('unified-save-to-library').uncheck();
    await page.getByTestId('unified-save-confirm').click();

    // Must NOT auto-load example; explicit confirmation banner must appear
    await expect(page.getByTestId('unified-save-download-confirm-banner')).toBeVisible();
    await page.getByTestId('unified-save-confirm-download-continue').click();
    await expect(page.getByTestId('unified-save-modal')).toHaveCount(0);
    await expect(page.getByTestId('save-status-badge')).toContainText(/ตัวอย่าง|Example/);
    // F03: Download confirmation continuation leaves focus on a logical visible connected control
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document.activeElement !== null &&
            document.activeElement !== document.body &&
            document.activeElement.isConnected
        )
      )
      .toBe(true);
  });

  test('FR01/FR10: Project Library Template launcher guards dirty edits and preserves Library on Cancel', async ({
    page,
  }) => {
    await page.goto('/');
    await createPointViaCommandBar(page, 'L = Point(2, 2)');
    await expect(page.getByTestId('save-status-badge')).toContainText(/ยังไม่บันทึก|Unsaved/);

    await page.getByTestId('btn-file-menu').click();
    await page.getByTestId('menu-open-library').click();
    await expect(page.getByTestId('project-library-modal')).toBeVisible();
    await page.getByTestId('library-tab-templates').click();
    await page.getByTestId('template-item-demo-euler-line').click();

    // Guard appears over Project Library; Cancel keeps Library & dirty edits intact
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();
    await page.getByTestId('unsaved-guard-cancel').click();
    await expect(page.getByTestId('project-library-modal')).toBeVisible();
    await expect(page.getByTestId('save-status-badge')).toContainText(/ยังไม่บันทึก|Unsaved/);

    // Retry -> Discard closes Library and loads example cleanly
    await page.getByTestId('template-item-demo-euler-line').click();
    await page.getByTestId('unsaved-guard-discard').click();
    await expect(page.getByTestId('project-library-modal')).toHaveCount(0);
    await expect(page.getByTestId('save-status-badge')).toContainText(/ตัวอย่าง|Example/);
  });

  test('H06/H07: Legacy guard callers preserve behavior, modal Escape/focus safety works, and lazy chunks stay deferred', async ({
    page,
  }) => {
    const requestedUrls: string[] = [];
    page.on('request', (req) => requestedUrls.push(req.url()));

    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    // H07: Verify UnifiedSaveModal, ProjectLibraryModal, and Online Manual chunks are not eagerly fetched
    const eagerForbidden = requestedUrls.filter((u) =>
      /UnifiedSaveModal|ProjectLibraryModal|QuickHelpModal|USER_MANUAL_/i.test(u)
    );
    expect(eagerForbidden).toEqual([]);

    // H06: Legacy New Canvas guard -> Cancel keeps work; Save opens UnifiedSaveModal without unintended Discard
    await createPointViaCommandBar(page, 'K = Point(1, 3)');
    await page.getByTestId('btn-new-canvas').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();

    // H07: Escape dismisses guard and preserves unsaved work
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('unsaved-guard-modal')).toHaveCount(0);
    await expect(page.getByTestId('save-status-badge')).toContainText(/ยังไม่บันทึก|Unsaved/);

    // Legacy Menu New Project -> Save opens UnifiedSaveModal (legacy Save policy)
    await page.getByTestId('btn-file-menu').click();
    await page.getByTestId('menu-new-project').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();
    await page.getByTestId('unsaved-guard-save').click();
    await expect(page.getByTestId('unified-save-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('unified-save-modal')).toHaveCount(0);
    await expect(page.getByTestId('save-status-badge')).toContainText(/ยังไม่บันทึก|Unsaved/);
  });

  test('UAT-R01: Autosave suspends while Guard is open (>1800ms), Discard preserves original persisted objects, and Cancel resumes Autosave', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    // 1. Load Euler Line demo (8 objects) and save to Local Library -> persisted at revision 1
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-euler-line').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('8');

    await page.getByTestId('btn-quick-save').click();
    await expect(page.getByTestId('unified-save-modal')).toBeVisible();
    await page.getByTestId('unified-save-filename').fill('UAT-R01-Saved-8Objs');
    await page.getByTestId('unified-save-to-file').uncheck();
    await page.getByTestId('unified-save-confirm').click();
    await expect(page.getByTestId('unified-save-library-status')).toHaveAttribute('data-status', 'saved');
    await page.getByTestId('unified-save-cancel').click();
    await expect(page.getByTestId('save-status-badge')).toContainText(/บันทึกแล้ว|Saved/);

    // 2. Delete all objects -> 0 objects, Unsaved status
    await page.getByTestId('geometry-board').click({ position: { x: 20, y: 20 } });
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Delete');
    await expect(page.getByTestId('explorer-count')).toHaveText('0');
    await expect(page.getByTestId('save-status-badge')).toContainText(/ยังไม่บันทึก|Unsaved/);

    // 3. Immediately open another Demo -> Guard opens; press Ctrl+S & Ctrl+Shift+S (V-R01) and wait > 2200ms
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-triangle-circumcircle').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();

    // V-R01: Global Ctrl+S and Ctrl+Shift+S MUST NOT bypass Guard or open an unrelated Save dialog
    await page.keyboard.press('Control+s');
    await page.keyboard.press('Control+Shift+s');
    await expect(page.getByTestId('unified-save-modal')).toHaveCount(0);
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();

    await page.waitForTimeout(2300);

    // Autosave and Ctrl+S MUST NOT have marked the project Saved while Guard was open
    await expect(page.getByTestId('save-status-badge')).toContainText(/ยังไม่บันทึก|Unsaved/);

    // 4. Choose Discard -> Demo loads cleanly; original saved project in Library still has all 8 objects!
    await page.getByTestId('unsaved-guard-discard').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toHaveCount(0);
    await expect(page.getByTestId('save-status-badge')).toContainText(/ตัวอย่าง|Example/);

    await page.getByTestId('btn-file-menu').click();
    await page.getByTestId('menu-open-library').click();
    await expect(page.getByTestId('project-library-modal')).toBeVisible();
    const savedRow = page.locator('[data-testid^="project-row-"]', { hasText: 'UAT-R01-Saved-8Objs' }).first();
    await expect(savedRow).toBeVisible();
    await savedRow.locator('[data-testid^="open-project-"]').click();
    await expect(page.getByTestId('project-library-modal')).toHaveCount(0);
    await expect(page.getByTestId('explorer-count')).toHaveText('8');

    // 5. Verify Cancel releases Autosave suspension and normal Autosave resumes
    await createPointViaCommandBar(page, 'Z = Point(4, 4)');
    await expect(page.getByTestId('save-status-badge')).toContainText(/ยังไม่บันทึก|Unsaved/);
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-triangle-circumcircle').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();
    await page.waitForTimeout(2100);
    await expect(page.getByTestId('save-status-badge')).toContainText(/ยังไม่บันทึก|Unsaved/);
    await page.getByTestId('unsaved-guard-cancel').click();
    // Normal Autosave resumes and persists after ~1800ms
    await expect(page.getByTestId('save-status-badge')).toContainText(/บันทึกแล้ว|Saved/, { timeout: 5000 });
  });

  test('UAT-R02: Restores logical keyboard focus on Cancel/Escape (Header & Library) and across Guard -> UnifiedSaveModal', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();
    await createPointViaCommandBar(page, 'F = Point(2, 2)');
    // V-R04: Explicitly select point F before opening Guard so background Delete protection is genuinely exercised
    await page.locator('[data-testid^="explorer-item-"]').first().click();

    // M: Header Demo Guard Cancel returns focus to btn-demos (never BODY)
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-euler-line').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();

    // P & Q: Tab / Shift+Tab stay trapped inside Guard and Delete does not delete selected background point F
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Delete');
    const inGuard = await page.evaluate(() =>
      Boolean(document.activeElement?.closest('[data-testid="unsaved-guard-modal"]'))
    );
    expect(inGuard).toBe(true);
    await expect(page.getByTestId('explorer-count')).toHaveText('1');

    await page.getByTestId('unsaved-guard-cancel').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid')))
      .toBe('btn-demos');

    // N: Header Demo Guard Escape returns focus to btn-demos
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-euler-line').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('unsaved-guard-modal')).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid')))
      .toBe('btn-demos');

    // R & S: Guard -> Save transfers focus into UnifiedSaveModal, Ctrl+Shift+S cannot hijack it (V-R01),
    // and Escape restores focus to btn-demos
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-euler-line').click();
    await page.getByTestId('unsaved-guard-save').click();
    await expect(page.getByTestId('unified-save-modal')).toBeVisible();
    await expect(page.getByTestId('unified-save-modal')).toHaveAttribute('data-mode', 'save');
    await page.keyboard.press('Control+Shift+s');
    await expect(page.getByTestId('unified-save-modal')).toHaveAttribute('data-mode', 'save');
    await expect
      .poll(() =>
        page.evaluate(() => Boolean(document.activeElement?.closest('[data-testid="unified-save-modal"]')))
      )
      .toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('unified-save-modal')).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid')))
      .toBe('btn-demos');

    // O & V-R04: Project Library Template Guard Cancel keeps Library open & restores focus inside Library;
    // nested Save Modal Escape closes ONLY UnifiedSaveModal (not Library) & restores focus inside Library
    await page.getByTestId('btn-file-menu').click();
    await page.getByTestId('menu-open-library').click();
    await expect(page.getByTestId('project-library-modal')).toBeVisible();
    await page.getByTestId('library-tab-templates').click();
    await page.getByTestId('template-item-demo-euler-line').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toBeVisible();
    await page.getByTestId('unsaved-guard-cancel').click();
    await expect(page.getByTestId('unsaved-guard-modal')).toHaveCount(0);
    await expect(page.getByTestId('project-library-modal')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => Boolean(document.activeElement?.closest('[data-testid="project-library-modal"]')))
      )
      .toBe(true);

    // Nested Save Modal opened from Library Template -> Escape closes ONLY Save Modal, Library stays open
    await page.getByTestId('template-item-demo-euler-line').click();
    await page.getByTestId('unsaved-guard-save').click();
    await expect(page.getByTestId('unified-save-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('unified-save-modal')).toHaveCount(0);
    await expect(page.getByTestId('project-library-modal')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => Boolean(document.activeElement?.closest('[data-testid="project-library-modal"]')))
      )
      .toBe(true);

    // V-R04 / F03: Library Template Guard -> Save -> verified Local Library continuation closes both modals
    // and leaves focus on a logical visible connected control (not BODY / not unmounted Library item)
    await page.getByTestId('template-item-demo-euler-line').click();
    await page.getByTestId('unsaved-guard-save').click();
    await expect(page.getByTestId('unified-save-modal')).toBeVisible();
    await page.getByTestId('unified-save-filename').fill('F03-Lib-Template-Save');
    await page.getByTestId('unified-save-to-file').uncheck();
    await page.getByTestId('unified-save-confirm').click();
    await expect(page.getByTestId('unified-save-modal')).toHaveCount(0);
    await expect(page.getByTestId('project-library-modal')).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document.activeElement !== null &&
            document.activeElement !== document.body &&
            document.activeElement.isConnected
        )
      )
      .toBe(true);
  });
});
