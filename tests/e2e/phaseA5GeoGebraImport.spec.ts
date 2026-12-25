import { expect, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';

function buildSyntheticA5Ggb(): Buffer {
  const xml = `<geogebra><construction>
    <command name="Intersect"><input a0="xAxis" a1="yAxis"/><output a0="O"/></command>
    <element type="point" label="O"><coords x="0" y="0" z="1"/><show object="true" label="true"/></element>
    <command name="Point"><input a0="xAxis"/><output a0="A"/></command>
    <element type="point" label="A"><coords x="2" y="0" z="1"/><show object="true" label="true"/></element>
    <command name="Polygon"><input a0="O" a1="A" a2="4"/><output a0="sq" a1="s1" a2="s2" a3="s3" a4="s4" a5="B" a6="C"/></command>
    <element type="polygon" label="sq"><show object="true" label="false"/></element>
    <element type="segment" label="s1"><coords x="0" y="2" z="0"/><show object="true" label="false"/></element>
    <element type="segment" label="s2"><coords x="-2" y="0" z="4"/><show object="true" label="false"/></element>
    <element type="segment" label="s3"><coords x="0" y="-2" z="4"/><show object="true" label="false"/></element>
    <element type="segment" label="s4"><coords x="2" y="0" z="0"/><show object="true" label="false"/></element>
    <element type="point" label="B"><coords x="2" y="2" z="1"/><show object="true" label="true"/></element>
    <element type="point" label="C"><coords x="0" y="2" z="1"/><show object="true" label="true"/></element>
    <command name="Rotate"><input a0="A" a1="45°" a2="O"/><output a0="R"/></command>
    <element type="point" label="R"><coords x="1.41421356" y="1.41421356" z="1"/><show object="true" label="true"/></element>
    <command name="Circle"><input a0="O" a1="s1"/><output a0="c1"/></command>
    <element type="conic" label="c1"><show object="true" label="false"/></element>
    <expression label="t1" exp="&quot;$A_1$&quot;"/>
    <element type="text" label="t1"><show object="true" label="true"/><isLaTeX val="true"/><startPoint x="1" y="1" z="1"/></element>
  </construction></geogebra>`;
  return Buffer.from(zipSync({ 'geogebra.xml': strToU8(xml) }));
}

test('Phase A5: Batch import synthetic .ggb with axes, regular polygon, rotate, circle(segment), and text into Lesson Deck', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByTestId('geometry-board')).toBeVisible();

  // Switch to Lesson Deck Studio and launch Batch Import from empty state
  await page.getByTestId('workspace-tab-deck').click();
  await page.getByTestId('deck-empty-batch-import').click();
  await expect(page.getByTestId('batch-import-modal')).toBeVisible();

  const ggbBuffer = buildSyntheticA5Ggb();
  await page.getByTestId('batch-import-input').setInputFiles({
    name: 'a5-synthetic.ggb',
    mimeType: 'application/octet-stream',
    buffer: ggbBuffer,
  });

  // Should show Full Success (12/12 imported, 0 omitted)
  await expect(page.getByTestId('batch-import-modal')).toContainText('12/12');

  // Create Lesson Deck from imported file
  await page.getByTestId('batch-action-new-deck').click();
  await expect(page.getByTestId('deck-slide-rail')).toBeVisible();

  // Verify thumbnail has rendered geometry (circle + polygon)
  const slide0Thumb = page.getByTestId('deck-slide-item-0');
  await expect(slide0Thumb.locator('svg circle').first()).toBeVisible();

  // Verify Current Slide Export Preview works with unique clipPath IDs
  await page.getByTestId('btn-deck-export-menu').click();
  await page.getByTestId('menu-export-slide-figure').click();
  await expect(page.getByTestId('export-figure-modal')).toBeVisible();

  const clipIds = await page.evaluate(() => {
    const thumbClip = document
      .querySelector('[data-testid="deck-slide-item-0"] svg clipPath')
      ?.getAttribute('id');
    const previewClip = document
      .querySelector('[data-testid="export-svg-preview"] svg clipPath')
      ?.getAttribute('id');
    return { thumbClip, previewClip };
  });
  expect(clipIds.thumbClip).toBeTruthy();
  expect(clipIds.previewClip).toBeTruthy();
  expect(clipIds.thumbClip).not.toBe(clipIds.previewClip);

  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});
