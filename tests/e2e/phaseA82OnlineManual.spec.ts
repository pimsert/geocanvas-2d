import { expect, test } from '@playwright/test';

test.describe('Phase A8.2 — Integrated Online Manual UI', () => {
  test('desktop: deferred loading, 13-section navigation, TH/EN switch, search, KaTeX math, keyboard & Escape', async ({
    page,
  }) => {
    const initialAssetUrls: string[] = [];
    const postOpenAssetUrls: string[] = [];
    let manualOpened = false;

    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/assets/') && url.endsWith('.js')) {
        if (manualOpened) postOpenAssetUrls.push(url);
        else initialAssetUrls.push(url);
      }
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.waitForSelector('[data-testid="btn-help"]');

    // Verify manual chunks are NOT eagerly requested on initial page load
    expect(initialAssetUrls.some((u) => u.includes('USER_MANUAL') || u.includes('OnlineManualModal'))).toBe(false);

    // Open Online Manual via Help button
    manualOpened = true;
    await page.getByTestId('btn-help').click();
    const dialog = page.getByTestId('quick-help-modal');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('role', 'dialog');
    await expect(dialog).toHaveAttribute('aria-modal', 'true');

    // Wait for canonical section 1 to load
    await expect(page.getByTestId('manual-section-sec-getting-started')).toBeVisible();

    // Navigate to Section 4 (Advanced Native Geometry Tools with KaTeX math)
    await page.getByTestId('manual-toc-sec-advanced-tools').click();
    await expect(page.getByTestId('manual-section-sec-advanced-tools')).toBeVisible();
    await expect(page.locator('[data-testid="manual-math-inline"] .katex').first()).toBeVisible();

    // Switch manual language to English -> preserves sec-advanced-tools without altering global Thai UI
    await page.getByTestId('btn-manual-lang-en').click();
    await expect(page.getByTestId('manual-section-sec-advanced-tools')).toContainText('Advanced Native Geometry Tools');
    // Global app header remains Thai (default locale)
    await expect(page.locator('html')).toHaveAttribute('lang', 'th');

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

  test('preserves unsaved geometry and works safely in Lesson Deck Studio without mounting in Presentation Mode', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    // Create a point via Command Bar so workspace has unsaved geometry
    const cmdInput = page.getByTestId('command-input');
    await cmdInput.fill('A = Point(2, 3)');
    await cmdInput.press('Enter');
    await expect(page.getByTestId('status-objects')).toContainText('1');
    const historyBefore = await page.getByTestId('status-history').textContent();

    // Open manual, browse, search, switch language, and close
    await page.getByTestId('btn-help').click();
    await expect(page.getByTestId('manual-section-sec-getting-started')).toBeVisible();
    await page.getByTestId('btn-manual-next').click();
    await expect(page.getByTestId('manual-section-sec-workspaces')).toBeVisible();
    await page.getByTestId('btn-manual-lang-en').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('quick-help-modal')).toBeHidden();

    // Confirm point A and Undo history are completely untouched
    await expect(page.getByTestId('status-objects')).toContainText('1');
    expect(await page.getByTestId('status-history').textContent()).toBe(historyBefore);

    // Switch to Lesson Deck Studio and confirm manual opens/closes safely
    await page.getByTestId('workspace-tab-deck').click();
    await page.getByTestId('btn-help').click();
    await expect(page.getByTestId('manual-section-sec-getting-started')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('quick-help-modal')).toBeHidden();

    // Switch back to Geometry Studio and enter Presentation Mode -> Help modal cannot mount
    await page.getByTestId('workspace-tab-geometry').click();
    await page.getByTestId('btn-presentation-mode').click();
    await expect(page.getByTestId('presentation-bar')).toBeVisible();
    await expect(page.getByTestId('quick-help-modal')).toHaveCount(0);
    await page.getByTestId('btn-exit-presentation').click();
  });
});
