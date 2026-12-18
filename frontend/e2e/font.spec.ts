import { expect, test } from '@playwright/test';
import { addByName, branches, openScreen } from './screen';

test('writes chord names in the bundled hand of a lead sheet, and the words in the other faces', async ({
  page,
}) => {
  await openScreen(page);
  await addByName(page, 'B♭');
  await branches(page);
  await page.evaluate(() => document.fonts.ready);

  // Loaded from the bundle, with the flat of B♭ in it.
  expect(await page.evaluate(() => document.fonts.check("1rem 'Petaluma Script'", 'B♭'))).toBe(
    true,
  );
  const family = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => getComputedStyle(el).fontFamily);
  expect(await family('.node-name')).toMatch(/^"?Petaluma Script"?,/);
  expect(await family('.app-header h1')).toMatch(/^"?Petaluma Script"?,/);
  expect(await family('.context-panel h2')).not.toMatch(/Petaluma/);
});
