import { expect, test } from '@playwright/test';

test.describe('Phase 7 QA: Hybrid PDF Modes, Accessibility, Quick Help & Multi-Viewport Stability', () => {
  test('verifies Hybrid PDF mode, Pure Vector ASCII warning on Thai/LaTeX demo, and Escape dismissal', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // Load Thai Pythagorean demo (contains Thai text + LaTeX + dynamic {{c}} label)
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-p6-pythagorean').click();

    // Open lazy-loaded Export Figure modal
    await page.getByTestId('btn-open-export').click();
    await expect(page.getByTestId('export-figure-modal')).toBeVisible();

    // Switch to PDF tab and check typography modes
    await page.getByTestId('export-tab-pdf').click();
    const modeSelect = page.getByTestId('export-pdf-typography-mode');
    await expect(modeSelect).toBeVisible();
    await expect(modeSelect).toHaveValue('hybrid_labels');

    // Switching to vector_ascii on a Thai/LaTeX figure must display an actionable warning alert
    await modeSelect.selectOption('vector_ascii');
    await expect(page.getByTestId('export-pdf-warning')).toBeVisible();

    // Pressing Escape dismisses the modal cleanly
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('export-figure-modal')).toBeHidden();
  });

  test('verifies Quick Help modal, keyboard Escape, and accessible names on header controls', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // Open Quick Help
    await page.getByTestId('btn-help').click();
    const helpDialog = page.getByTestId('quick-help-modal');
    await expect(helpDialog).toBeVisible();
    await expect(helpDialog).toHaveAttribute('role', 'dialog');
    await expect(helpDialog).toHaveAttribute('aria-modal', 'true');

    // Escape closes Quick Help
    await page.keyboard.press('Escape');
    await expect(helpDialog).toBeHidden();

    // Every visible button in <header> must have an accessible name (textContent or aria-label)
    const unnamedButtons = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('header button'));
      return btns
        .filter((b) => {
          const style = window.getComputedStyle(b);
          if (style.display === 'none' || style.visibility === 'hidden') return false;
          const label = (b.getAttribute('aria-label') || b.textContent || '').trim();
          return label.length === 0;
        })
        .map((b) => b.outerHTML);
    });
    expect(unnamedButtons).toEqual([]);
  });

  test('verifies zero horizontal overflow and usable geometry board across Desktop, Laptop, Tablet & Mobile viewports', async ({ page }) => {
    const viewports = [
      { name: 'Desktop', width: 1440, height: 900 },
      { name: 'Laptop', width: 1280, height: 720 },
      { name: 'Tablet', width: 768, height: 1024 },
      { name: 'Mobile-390', width: 390, height: 844 },
      { name: 'Mobile-360', width: 360, height: 800 },
    ];

    await page.goto('/');

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(150);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow, `Horizontal overflow on ${vp.name} (${vp.width}x${vp.height})`).toBeLessThanOrEqual(2);

      const boardBox = await page.getByTestId('geometry-board').boundingBox();
      expect(boardBox, `Missing board on ${vp.name}`).not.toBeNull();
      expect(boardBox!.width).toBeGreaterThan(200);
      expect(boardBox!.height).toBeGreaterThan(200);
    }
  });

  test('expands SVG canvas full-width and keeps origin centered when left and right sidebars are collapsed', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.waitForTimeout(200);

    // Collapse left Object Explorer (right Properties Inspector starts collapsed by default in Phase A4.3)
    await page.getByTestId('btn-toggle-explorer').click();
    if (await page.getByTestId('properties-inspector').isVisible()) {
      await page.getByTestId('btn-toggle-inspector').click();
    }
    await page.waitForTimeout(250);

    const dimsCollapsed = await page.evaluate(() => {
      const main = document.querySelector('main');
      const svg = document.querySelector('#thaigeo-board-canvas svg');
      const mainRect = main?.getBoundingClientRect();
      const svgRect = svg?.getBoundingClientRect();
      return {
        mainW: mainRect?.width ?? 0,
        mainH: mainRect?.height ?? 0,
        svgW: svgRect?.width ?? 0,
        svgH: svgRect?.height ?? 0,
      };
    });

    // Main should expand to full 1440px width and SVG must fill it completely (no white gap on right)
    expect(dimsCollapsed.mainW).toBeGreaterThan(1400);
    expect(Math.abs(dimsCollapsed.svgW - dimsCollapsed.mainW)).toBeLessThanOrEqual(4);
    expect(Math.abs(dimsCollapsed.svgH - dimsCollapsed.mainH)).toBeLessThanOrEqual(4);
    await expect(page.getByTestId('status-scale')).toContainText('1:1');

    // Re-open both sidebars and verify SVG shrinks cleanly back to match <main>
    await page.getByTestId('btn-toggle-explorer').click();
    await page.getByTestId('btn-toggle-inspector').click();
    await page.waitForTimeout(250);

    const dimsRestored = await page.evaluate(() => {
      const main = document.querySelector('main');
      const svg = document.querySelector('#thaigeo-board-canvas svg');
      return {
        mainW: main?.getBoundingClientRect().width ?? 0,
        svgW: svg?.getBoundingClientRect().width ?? 0,
      };
    });
    expect(dimsRestored.mainW).toBeLessThan(1100);
    expect(Math.abs(dimsRestored.svgW - dimsRestored.mainW)).toBeLessThanOrEqual(4);
  });
});
