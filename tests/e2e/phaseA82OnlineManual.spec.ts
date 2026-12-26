import { expect, test } from '@playwright/test';

test.describe('Phase A8.2 — Integrated Online Manual UI', () => {
  test('desktop: V01/V02 deferred & positive lazy loading, 13-section navigation, TH/EN switch, search, KaTeX math, keyboard & Escape', async ({
    page,
  }) => {
    const initialAssetUrls: string[] = [];
    const postOpenAssetUrls: string[] = [];
    const postSwitchEnAssetUrls: string[] = [];
    let phase: 'initial' | 'open' | 'switch-en' = 'initial';

    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/assets/') && url.endsWith('.js')) {
        if (phase === 'initial') initialAssetUrls.push(url);
        else if (phase === 'open') postOpenAssetUrls.push(url);
        else postSwitchEnAssetUrls.push(url);
      }
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.waitForSelector('[data-testid="btn-help"]');

    // V01 — Verify NO manual modal or prose chunks are eagerly requested on initial page load
    expect(
      initialAssetUrls.some(
        (u) =>
          u.includes('QuickHelpModal') ||
          u.includes('OnlineManualModal') ||
          u.includes('USER_MANUAL_TH') ||
          u.includes('USER_MANUAL_EN')
      )
    ).toBe(false);

    // Open Online Manual via Help button
    phase = 'open';
    await page.getByTestId('btn-help').click();
    const dialog = page.getByTestId('quick-help-modal');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('role', 'dialog');
    await expect(dialog).toHaveAttribute('aria-modal', 'true');

    // Wait for canonical section 1 to load
    await expect(page.getByTestId('manual-section-sec-getting-started')).toBeVisible();

    // V02 — Positive network loading assertions when running against built production assets
    if (initialAssetUrls.length > 0) {
      expect(postOpenAssetUrls.some((u) => u.includes('QuickHelpModal'))).toBe(true);
      expect(postOpenAssetUrls.some((u) => u.includes('USER_MANUAL_TH'))).toBe(true);
      expect(postOpenAssetUrls.some((u) => u.includes('USER_MANUAL_EN'))).toBe(false);
    }

    // Navigate to Section 4 (Advanced Native Geometry Tools with KaTeX math)
    await page.getByTestId('manual-toc-sec-advanced-tools').click();
    await expect(page.getByTestId('manual-section-sec-advanced-tools')).toBeVisible();
    await expect(page.locator('[data-testid="manual-math-inline"] .katex').first()).toBeVisible();

    // Switch manual language to English -> preserves sec-advanced-tools without altering global Thai UI
    phase = 'switch-en';
    await page.getByTestId('btn-manual-lang-en').click();
    await expect(page.getByTestId('manual-section-sec-advanced-tools')).toContainText(
      'Advanced Native Geometry Tools'
    );
    await expect(page.locator('html')).toHaveAttribute('lang', 'th');

    // V02 — Positive network assertion for deferred English manual chunk
    if (initialAssetUrls.length > 0) {
      expect(postSwitchEnAssetUrls.some((u) => u.includes('USER_MANUAL_EN'))).toBe(true);
    }

    // Search in English & navigate to matching section
    const searchInput = page.getByTestId('manual-search-input');
    await searchInput.fill('GeoGebra');
    await expect(page.getByTestId('manual-search-result-sec-geogebra-import')).toBeVisible();
    await page.getByTestId('manual-search-result-sec-geogebra-import').click();
    await expect(page.getByTestId('manual-section-sec-geogebra-import')).toBeVisible();
    await page.getByTestId('btn-manual-clear-search').click();

    // Quick Help & Shortcuts tab remains accessible with About section
    await page.getByTestId('tab-quick-help').click();
    await expect(page.getByTestId('about-section')).toBeVisible();

    // Keyboard Escape closes modal and restores focus to Help button
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    const focusedTestId = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'));
    expect(focusedTestId).toBe('btn-help');
  });

  test('mobile (390x844): collapsible TOC, readable content, zero horizontal overflow, clean close', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByTestId('btn-help').click();
    await expect(page.getByTestId('manual-section-sec-getting-started')).toBeVisible();

    // Toggle mobile TOC open, navigate to Section 10 (Save & Recovery)
    await page.getByTestId('btn-mobile-toc-toggle').click();
    await page.getByTestId('manual-toc-sec-save-recovery').click();
    await expect(page.getByTestId('manual-section-sec-save-recovery')).toBeVisible();

    // Verify no page-level horizontal overflow
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(hasOverflow).toBe(false);

    await page.getByTestId('btn-close-help').click();
    await expect(page.getByTestId('quick-help-modal')).toBeHidden();
  });

  test('V03/V04/V05: preserves geometry workspace (viewport/undo/redo), unsaved Lesson Deck edits, and excludes Presentation Mode', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    // V03 — Create unsaved geometry in Geometry Studio and record state
    const cmdInput = page.getByTestId('command-input');
    await cmdInput.fill('A = Point(2, 3)');
    await cmdInput.press('Enter');
    await expect(page.getByTestId('status-objects')).toContainText('1');
    const historyBefore = await page.getByTestId('status-history').textContent();
    const zoomBefore = await page.getByTestId('status-zoom').textContent();

    // Open manual, navigate, switch language, search, and close
    await page.getByTestId('btn-help').click();
    await expect(page.getByTestId('manual-section-sec-getting-started')).toBeVisible();
    await page.getByTestId('btn-manual-next').click();
    await expect(page.getByTestId('manual-section-sec-workspaces')).toBeVisible();
    await page.getByTestId('btn-manual-lang-en').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('quick-help-modal')).toBeHidden();

    // Verify GeometryDocument, Undo history, and Zoom are preserved and Undo/Redo still operate
    await expect(page.getByTestId('status-objects')).toContainText('1');
    expect(await page.getByTestId('status-history').textContent()).toBe(historyBefore);
    expect(await page.getByTestId('status-zoom').textContent()).toBe(zoomBefore);
    await page.keyboard.press('Control+z');
    await expect(page.getByTestId('status-objects')).toContainText('0');
    await page.keyboard.press('Control+y');
    await expect(page.getByTestId('status-objects')).toContainText('1');

    // V04 — Switch to Lesson Deck Studio, create a 2-slide deck with unsaved geometry on Slide 2
    await page.getByTestId('workspace-tab-deck').click();
    await expect(page.getByTestId('deck-workspace-empty')).toBeVisible();
    await page.getByTestId('deck-empty-open-manager').click();
    await page.getByTestId('new-deck-title-input').fill('UAT Deck A8.2');
    await page.getByTestId('btn-create-deck').click();
    await expect(page.getByTestId('deck-slide-item-0')).toBeVisible();

    await page.getByTestId('btn-add-blank-slide').click();
    await expect(page.getByTestId('deck-slide-item-1')).toBeVisible();
    await cmdInput.fill('B = Point(4, 1)');
    await cmdInput.press('Enter');
    await expect(page.getByTestId('status-objects')).toContainText('1');

    // Open manual in Lesson Deck Studio, browse, switch language, close -> deck & active slide intact
    await page.getByTestId('btn-help').click();
    await expect(page.getByTestId('manual-section-sec-getting-started')).toBeVisible();
    await page.getByTestId('btn-manual-lang-en').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('quick-help-modal')).toBeHidden();
    await expect(page.getByTestId('deck-slide-item-0')).toBeVisible();
    await expect(page.getByTestId('deck-slide-item-1')).toBeVisible();
    await expect(page.getByTestId('status-objects')).toContainText('1');

    // V05 — Presentation Mode exclusion & no unexpected reopen on exit
    await page.getByTestId('workspace-tab-geometry').click();
    await page.getByTestId('btn-presentation-mode').click();
    await expect(page.getByTestId('presentation-bar')).toBeVisible();
    await expect(page.getByTestId('quick-help-modal')).toHaveCount(0);
    await page.getByTestId('btn-exit-presentation').click();
    await expect(page.getByTestId('presentation-bar')).toBeHidden();
    await expect(page.getByTestId('quick-help-modal')).toHaveCount(0);
  });
});
