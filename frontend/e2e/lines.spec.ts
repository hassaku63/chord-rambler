import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { addByName, branches, openScreen, pickBranch, tailCandidates } from './screen';

/**
 * The elements (and their ::before and ::after) drawn with a dashed line or
 * outline, as "tag.class" strings. The dashed line marks only what sounds and
 * what is on trial (#252), so with neither there should be none.
 */
async function dashed(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const sides = ['Top', 'Right', 'Bottom', 'Left'] as const;
    const found: string[] = [];
    for (const el of document.body.querySelectorAll('*')) {
      for (const pseudo of [null, '::before', '::after']) {
        const style = getComputedStyle(el, pseudo);
        const lines = [
          ...sides.map((side) => style.getPropertyValue(`border-${side.toLowerCase()}-style`)),
          style.outlineStyle,
        ];
        if (lines.includes('dashed')) {
          found.push(`${el.tagName.toLowerCase()}.${el.className}${pseudo ?? ''}`);
        }
      }
    }
    return found;
  });
}

test('draws no dashed line while nothing sounds and nothing is on trial', async ({ page }) => {
  await openScreen(page);
  await tailCandidates(page);
  await branches(page);
  // The start point and its twigs.
  expect(await dashed(page)).toEqual([]);

  for (const chord of ['C', 'Am']) {
    await addByName(page, chord);
  }
  await pickBranch(page, 'Dm ii');
  await page
    .getByRole('region', { name: /の解説$/ })
    .getByRole('button', { name: 'Dm を足す', exact: true })
    .click();
  await expect(page.getByRole('toolbar', { name: '探索の足跡' })).toBeVisible();
  // The twigs from the last node, and the footprint.
  expect(await dashed(page)).toEqual([]);
});
