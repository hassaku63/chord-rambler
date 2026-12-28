import { expect, test } from '@playwright/test';

// Every chord is explained in sentences, a variation heard too (#382).
test('a chord that is no candidate, and a variation heard, are explained in sentences', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('.app-header [role="status"]')).toBeEmpty();
  await page.getByRole('button', { name: 'この例で始める （C G Am F）' }).click();
  await page.getByRole('button', { name: '■ 止める' }).click();

  const tiles = page.getByRole('group', { name: 'コードの並び' }).locator('.sk-tile');
  await tiles.first().click();
  const detail = page.getByRole('region', { name: '解説' });
  const variations = page.getByRole('region', { name: 'コードタイプを変える' });

  // Heard, a variation is explained where it would go.
  await variations.getByRole('button', { name: 'C6 を聴く' }).click();
  await expect(detail.getByRole('heading', { level: 2 })).toHaveText(
    'C6（1 番目に替えるなら） の解説',
  );
  await expect(detail.locator('.sk-sentences').first()).toContainText('トニックとして働き');

  // Put in place, C6 is no candidate, and its reading's sentences stand for the rows.
  await variations.getByRole('button', { name: /^C6 に ?替える$/ }).click();
  // The tile stays chosen.
  await expect(detail.getByRole('heading', { level: 2 })).toHaveText('C6（1 番目） の解説');
  await expect(detail.locator('.sk-sentences').first()).toContainText('トニックとして働き');
  await expect(detail.locator('.sk-rows-list')).toHaveCount(0);
});
