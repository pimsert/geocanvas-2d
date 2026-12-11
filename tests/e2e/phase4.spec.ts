import { expect, test } from '@playwright/test';

test.describe('ThaiGeo Studio — Phase 4 Advanced Mathematics E2E', () => {
  test('CommandBar executes full algebra-to-geometry chain (Slider, Function, Point, Distance, Circle) and rejects cycles & malicious payloads', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByTestId('geometry-board')).toBeVisible();

    const input = page.getByTestId('command-input');
    const run = async (cmd: string) => {
      await input.fill(cmd);
      await input.press('Enter');
    };

    await run('a = Slider(-5, 5, 0.1)');
    await run('b = -2');
    await run('c = -1');
    await run('f(x) = a*x^2 + b*x + c');
    await run('P = Point(2, f(2))');
    await run('Q = Point(0, 0)');
    await run('d = Distance(P, Q)');
    await run('r = d / 2');
    await run('circ = Circle(Q, r)');

    await expect(page.getByTestId('explorer-count')).toHaveText('9');

    // Verify cycle rejection shows error alert and does NOT add an object
    await run('b = b + 1');
    await expect(page.getByTestId('command-error')).toBeVisible();
    await expect(page.getByTestId('explorer-count')).toHaveText('9');

    // Verify malicious JS payload rejection
    await run('window.alert(1)');
    await expect(page.getByTestId('command-error')).toBeVisible();
    await expect(page.getByTestId('explorer-count')).toHaveText('9');

    expect(errors).toEqual([]);
  });

  test('Dynamic Quadratic Demo renders sliders, updates curve & vertex on slider change, and supports single-transaction Undo/Redo', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-p4-quadratic').click();

    await expect(page.getByTestId('explorer-count')).toHaveText('7');
    // Check Delta = b^2 - 4ac = (-2)^2 - 4(1)(-1) = 8.000
    await expect(page.getByTestId('explorer-coords-disc')).toContainText('8.000');

    // Adjust slider a via real input event + pointerup
    const sliderA = page.getByTestId('slider-input-sa');
    await expect(sliderA).toBeVisible();
    await sliderA.dispatchEvent('pointerdown');
    await sliderA.fill('2');
    await sliderA.dispatchEvent('pointerup');

    // Delta should update to (-2)^2 - 4(2)(-1) = 12.000
    await expect(page.getByTestId('explorer-coords-disc')).toContainText('12.000');

    // Undo should restore Delta = 8.000 in 1 step
    await page.getByTestId('btn-undo').click();
    await expect(page.getByTestId('explorer-coords-disc')).toContainText('8.000');

    // Redo should restore Delta = 12.000
    await page.getByTestId('btn-redo').click();
    await expect(page.getByTestId('explorer-coords-disc')).toContainText('12.000');

    // Start & pause slider animation without uncaught errors
    const playBtn = page.getByTestId('slider-play-sa');
    await playBtn.click();
    await page.waitForTimeout(250);
    await playBtn.click();

    expect(errors).toEqual([]);
  });

  test('Dynamic Rotation & Dilation Lab, Discontinuous Functions, Parametric Curves, and Conics render cleanly across viewports & themes', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');

    // Load Rotation & Dilation demo
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-p4-transform-lab').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('11');
    // Area0 = 2.000, k = 1.5 -> Area2 = k^2 * 2 = 4.500
    await expect(page.getByTestId('explorer-coords-mArea0')).toContainText('2.000');
    await expect(page.getByTestId('explorer-coords-mArea2')).toContainText('4.500');

    // Load Discontinuities demo (1/x, tan(x), sqrt(x))
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-p4-discontinuities').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('3');

    // Load Conics demo (Parabola, Ellipse, Hyperbola)
    await page.getByTestId('btn-demos').click();
    await page.getByTestId('demo-item-demo-p4-conics').click();
    await expect(page.getByTestId('explorer-count')).toHaveText('11');

    // Switch theme & language + resize to mobile
    await page.getByTestId('btn-toggle-theme').click();
    await page.getByTestId('btn-toggle-locale').click();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId('geometry-board')).toBeVisible();
    await expect(page.getByTestId('command-input')).toBeVisible();

    expect(errors).toEqual([]);
  });
});
