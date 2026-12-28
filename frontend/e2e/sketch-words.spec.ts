import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

/** Opens the sketch screen with an empty sketchbook and waits for the server. */
async function openSketches(page: Page) {
  await page.goto('/');
  await expect(page.locator('.app-header [role="status"]')).toBeEmpty();
}

// The words of the sketch screen, after #375: the theory's own words, and words
// that say what is there.
test('the sketch screen says what each part holds, and what its marks mean', async ({ page }) => {
  await openSketches(page);
  await expect(page.getByRole('heading', { name: '例から始める' })).toBeVisible();
  await page.getByRole('button', { name: 'この例で始める （C G Am F）' }).click();
  await page.getByRole('button', { name: '■ 止める' }).click();
  await expect(page.getByRole('region', { name: '解説' })).toContainText(
    'コードを押すと、ここにそのコードの解説が出ます。',
  );

  const pads = page.getByRole('region', { name: /つぎのコード/ });
  await expect(pads).toHaveAttribute('aria-busy', 'false');
  await expect(pads.getByRole('heading', { name: 'ダイアトニック', exact: true })).toBeVisible();
  await expect(pads.getByRole('heading', { name: 'ダイアトニックでない' })).toBeVisible();

  // The mark of a chord the engine chose keeps its word, and says what it means on hover.
  const rep = pads.locator('.sk-pad-rep').first();
  await expect(rep).toHaveText(/^[TSD] の代表$/);
  await expect(rep).toHaveAttribute(
    'title',
    /^エンジンが(トニック|サブドミナント|ドミナント)の中から選んだ 1 つ$/,
  );
  // A reader hears what the mark means, in the pad's name.
  await expect(
    pads
      .getByRole('button', { name: /[TSD] の代表 ?（エンジンが.+の中から選んだ 1 つ） ?を聴く$/ })
      .first(),
  ).toBeVisible();
  // The basis marks say what they mean on hover.
  await expect(pads.locator('.sk-basis').first()).toHaveAttribute('title', /^根拠: .+（.+）$/);

  await pads.getByRole('button', { name: /^G V .*を聴く$/ }).click();
  const detail = page.getByRole('region', { name: '解説' });
  await expect(detail.getByRole('heading', { level: 2 })).toHaveText(/の解説$/);
  await expect(detail.locator('.sk-basis').first()).toHaveAttribute('title', /^根拠: .+（.+）$/);
  // A chosen chord's variations are headed by what changes in them.
  await page.getByRole('group', { name: 'コードの並び' }).locator('.sk-tile').first().click();
  await expect(page.getByRole('heading', { name: 'コードタイプを変える' })).toBeVisible();
});
