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
  const detail = page.getByRole('region', { name: '解説' });
  const variations = page.getByRole('region', { name: 'コードタイプを変える' });
  const pads = page.locator('.sk-palette');

  // Heard, a variation is explained where it would go, with the notes the tile before sounds.
  await tiles.nth(1).click();
  await variations.getByRole('button', { name: 'G6 を聴く' }).click();
  await expect(detail.getByRole('heading', { level: 2 })).toHaveText(
    'G6（2 番目に替えるなら） の解説',
  );
  await expect(detail.locator('.sk-sentences').first()).toContainText('ドミナントとして働き');
  await expect(detail).toContainText('G（共通音）');

  // Put in place, C7(9) is no candidate: the sentences of its reading say its note outside the key.
  await tiles.first().click();
  await expect(pads).toHaveAttribute('aria-busy', 'false');
  await variations.getByRole('button', { name: /^C7\(9\) に ?替える$/ }).click();
  await expect(pads).toHaveAttribute('aria-busy', 'false');
  // The tile stays chosen.
  await expect(detail.getByRole('heading', { level: 2 })).toHaveText('C7(9)（1 番目） の解説');
  await expect(detail).toContainText('B♭ はダイアトニックでない音。');
  await expect(detail.locator('.sk-rows-list')).toHaveCount(0);
});

// The impression of a cadence shows apart, with its source; a chord in the middle has none (#390).
test('a chord that ends the phrase with an authentic cadence shows its impression and its source', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('.app-header [role="status"]')).toBeEmpty();
  await page.getByRole('button', { name: 'この例で始める （C G Am F）' }).click();
  await page.getByRole('button', { name: '■ 止める' }).click();

  const tiles = page.getByRole('group', { name: 'コードの並び' }).locator('.sk-tile');
  const detail = page.getByRole('region', { name: '解説' });
  const pads = page.locator('.sk-palette');
  const felt = detail.getByRole('list', { name: '響きの印象' });
  const authentic = 'クラシックでは、正格終止は、終わったと感じられやすい。';

  // G in the middle makes no cadence.
  await tiles.nth(1).click();
  await expect(detail.getByRole('heading', { level: 2 })).toHaveText('G（2 番目） の解説');
  await expect(detail.locator('.sk-sentences').first()).toContainText('ドミナントとして働き');
  await expect(detail.getByRole('heading', { name: '響きの印象' })).toHaveCount(0);

  // With G third, C heard in place of the last chord ends the phrase with an authentic cadence.
  await tiles.nth(2).click();
  await expect(pads).toHaveAttribute('aria-busy', 'false');
  await pads.getByRole('button', { name: /^G を ?替える$/ }).click();
  await tiles.nth(3).click();
  await expect(pads).toHaveAttribute('aria-busy', 'false');
  await pads.getByRole('button', { name: /^C I .*を聴く$/ }).click();
  await expect(detail.getByRole('heading', { level: 2 })).toHaveText(
    'C（4 番目に替えるなら） の解説',
  );
  await expect(felt).toContainText(authentic);
  await expect(felt.getByText('連想', { exact: true })).toBeVisible();
  const source = felt.getByRole('link', { name: /Open Music Theory/ });
  await expect(source).toHaveAttribute('target', '_blank');
  await expect(source).toHaveAttribute('href', /^https:\/\/viva\.pressbooks\.pub\//);

  // Put in place, the chord chosen says the same.
  await pads.getByRole('button', { name: /^C を ?替える$/ }).click();
  await expect(pads).toHaveAttribute('aria-busy', 'false');
  await expect(detail.getByRole('heading', { level: 2 })).toHaveText('C（4 番目） の解説');
  await expect(felt).toContainText(authentic);
});

// The stock progression a sketch matches is named under the chord row, with its source (#405).
test('a sketch started from the Pachelbel pattern names it under the chord row', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('.app-header [role="status"]')).toBeEmpty();
  await page.getByRole('button', { name: 'この例で始める （C G Am Em F C F G）' }).click();
  await page.getByRole('button', { name: '■ 止める' }).click();

  const stocks = page.getByRole('list', { name: '定番の進行' });
  await expect(stocks.getByRole('listitem')).toHaveCount(1);
  await expect(stocks).toContainText('Pachelbel（1〜8 番目）');
  await expect(
    stocks.getByRole('link', { name: /^Open Music Theory, The Pachelbel progression/ }),
  ).toHaveAttribute('href', 'https://openmusictheory.github.io/popRockHarmony-pachelbel.html');

  // Without its last chord, the run is the first four only, the version the source starts a phrase with.
  const tiles = page.getByRole('group', { name: 'コードの並び' }).locator('.sk-tile');
  await tiles.nth(7).click();
  await page.keyboard.press('Delete');
  await expect(tiles).toHaveCount(7);
  await expect(stocks).toContainText('Pachelbel（1〜4 番目）');
});
