import { expect, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
const fixture = (unsupported = false) => Buffer.from(zipSync({
  'geogebra.xml': strToU8(`<geogebra><construction>
    <element type="point" label="A"><coords x="0" y="0" z="1"/><show object="true" label="true"/></element>
    <element type="point" label="B"><coords x="4" y="0" z="1"/><show object="true" label="true"/></element>
    <command name="${unsupported ? 'Unknown' : 'Midpoint'}"><input a0="A" a1="B"/><output a0="M"/></command>
    <element type="point" label="M"><coords x="2" y="0" z="1"/><show object="true" label="true"/></element>
  </construction></geogebra>`),
  'geogebra_javascript.js':strToU8('alert("must never run")'),
}));

test('review, cancel, import and save dynamic GeoGebra project', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog', async dialog => { errors.push('Unexpected dialog: '+dialog.message()); await dialog.dismiss(); });
  await page.goto('/');
  await expect(page.getByTestId('geometry-board')).toBeVisible();
  const openImport = async () => {
    await page.getByTestId('btn-file-menu').click();
    await page.getByTestId('menu-import-file').click();
    await expect(page.getByTestId('project-library-modal')).toBeVisible();
  };
  await openImport();
  const input=page.getByTestId('library-import-input');
  await input.setInputFiles({name:'partial.ggb',mimeType:'application/vnd.geogebra.file',buffer:fixture(true)});
  await expect(page.getByTestId('ggb-import-count')).toContainText('2/3');
  await expect(page.getByTestId('ggb-import-preview')).toContainText('Unknown');
  await page.getByTestId('ggb-cancel-import').click();
  await expect(page.getByTestId('ggb-import-preview')).toHaveCount(0);
  await input.setInputFiles({name:'corrupt.ggb',mimeType:'application/vnd.geogebra.file',buffer:Buffer.from('not zip')});
  await expect(page.getByTestId('library-feedback')).toBeVisible();
  await input.setInputFiles({name:'dynamic.ggb',mimeType:'application/vnd.geogebra.file',buffer:fixture()});
  await expect(page.getByTestId('ggb-import-count')).toContainText('3/3');
  await page.getByTestId('ggb-confirm-import').click();
  await expect(page.getByTestId('project-library-modal')).toHaveCount(0);
  await expect(page.getByTestId('explorer-item-ggb_3')).toBeVisible();
  await openImport();
  await expect(page.getByTestId('project-library-modal')).toContainText('dynamic');
  expect(errors).toEqual([]);
});
