import { expect, test } from '@playwright/test';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx]!;
}

test.describe('Phase 8 QA: Real Browser Frame-Time Benchmark & Accessibility Audit', () => {
  test('8A-A3: measures real browser requestAnimationFrame intervals during live pointer dragging and slider interaction', async ({
    page,
    browserName,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // Load Dynamic Quadratic Demo (sliders + parabola + vertex + derivative)
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-p4-quadratic').click();
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    // Start collecting real requestAnimationFrame deltas inside the live browser
    await page.evaluate(() => {
      const w = window as unknown as {
        __rafDeltas: number[];
        __rafRunning: boolean;
        __rafLast: number;
      };
      w.__rafDeltas = [];
      w.__rafRunning = true;
      w.__rafLast = performance.now();
      const tick = (now: number) => {
        if (!w.__rafRunning) return;
        w.__rafDeltas.push(now - w.__rafLast);
        w.__rafLast = now;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    // Perform 15 real pointer drag steps across the geometry board
    const board = page.getByTestId('geometry-board');
    const box = (await board.boundingBox())!;
    const startX = box.x + box.width * 0.45;
    const startY = box.y + box.height * 0.5;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    for (let i = 1; i <= 15; i++) {
      await page.mouse.move(startX + i * 8, startY - i * 4, { steps: 1 });
      await page.waitForTimeout(16);
    }
    await page.mouse.up();

    // Also interact with a live slider if visible in explorer
    const slider = page.locator('input[type="range"]').first();
    if (await slider.isVisible()) {
      for (const val of ['1.5', '2.0', '2.5', '1.0']) {
        await slider.fill(val);
        await page.waitForTimeout(20);
      }
    }

    const deltas = await page.evaluate(() => {
      const w = window as unknown as { __rafDeltas: number[]; __rafRunning: boolean };
      w.__rafRunning = false;
      return w.__rafDeltas.slice(1); // skip first warmup frame
    });

    expect(deltas.length).toBeGreaterThan(5);
    const sorted = [...deltas].sort((a, b) => a - b);
    const medianMs = Number(percentile(sorted, 50).toFixed(2));
    const p95Ms = Number(percentile(sorted, 95).toFixed(2));
    const p99Ms = Number(percentile(sorted, 99).toFixed(2));
    const droppedOver50Ms = deltas.filter((d) => d > 50).length;

    console.log(
      `[Phase 8 Browser Perf] engine=${browserName} viewport=1440x900 frames=${deltas.length} medianMs=${medianMs} p95Ms=${p95Ms} p99Ms=${p99Ms} droppedOver50ms=${droppedOver50Ms}`
    );

    // Sanity check: browser did not freeze
    expect(medianMs).toBeLessThan(120);
  });

  test('8A-A6: verifies accessibility across workspace, modals, Escape dismissal, and reduced-motion preference', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Check main landmarks and accessible names across header & toolbar
    const unnamedControls = await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll('header button, [role="toolbar"] button'));
      return els
        .filter((el) => {
          const st = window.getComputedStyle(el);
          if (st.display === 'none' || st.visibility === 'hidden') return false;
          const name = (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim();
          return name.length === 0;
        })
        .map((el) => el.outerHTML);
    });
    expect(unnamedControls).toEqual([]);

    // 2. Keyboard Tab moves focus to an interactive element
    await page.keyboard.press('Tab');
    const activeTag = await page.evaluate(() => document.activeElement?.tagName ?? '');
    expect(['BUTTON', 'INPUT', 'SELECT', 'A']).toContain(activeTag);

    // 3. Open Project Library modal & verify dialog semantics + close
    await page.getByTestId('btn-file-menu').click();
    await page.getByTestId('menu-open-library').click();
    const libModal = page.getByTestId('project-library-modal');
    await expect(libModal).toBeVisible();
    await expect(libModal).toHaveAttribute('role', 'dialog');
    await page.getByTestId('btn-close-library').click();
    await expect(libModal).toBeHidden();

    // 4. Open Quick Help modal & close with Escape
    await page.getByTestId('btn-help').click();
    await expect(page.getByTestId('quick-help-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('quick-help-modal')).toBeHidden();

    // 5. Enter & exit Presentation Mode cleanly
    await page.getByTestId('btn-presentation-mode').click();
    await expect(page.getByTestId('presentation-bar')).toBeVisible();
    await page.getByTestId('btn-exit-presentation').click();
    await expect(page.getByTestId('presentation-bar')).toBeHidden();
  });
});
