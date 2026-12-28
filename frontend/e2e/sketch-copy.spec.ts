import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { devices, expect, test } from '@playwright/test';

/** Copying the sketch's progression as plain text, from the sketch's menu (#361) and the copy keys (#362). */

const WCAG_A_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function violations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_A_AA).analyze();
  return results.violations.map((v) => ({
    rule: v.id,
    targets: v.nodes.map((node) => node.target.join(' ')),
  }));
}

/** Opens the sketch screen and waits for the server. */
async function openSketches(page: Page) {
  await page.goto('/');
  await expect(page.locator('.app-header [role="status"]')).toBeEmpty();
}

const tiles = (page: Page) =>
  page
    .getByRole('group', { name: 'コードの並び' })
    .getByRole('button')
    .and(page.locator('.sk-tile'));

/** A sketch with a rest and an empty slot, opened when the page loads. */
async function seedSketch(page: Page) {
  const slot = (chord: string) => ({ chord, beats: 4 });
  const book = {
    sketches: [
      {
        id: 'seed',
        name: '夜の散歩',
        progression: {
          key: 'C',
          slots: [
            slot('C'),
            slot('G'),
            slot('Am'),
            slot('F'),
            slot('Dm7'),
            slot('G7(9)'),
            { content: 'none', beats: 4 },
            { content: 'unchosen', beats: 4 },
            slot('F♯m7(♭5)'),
          ],
        },
        tempo: 96,
        updatedAt: 1,
      },
    ],
    active: 'seed',
    next: 2,
  };
  await page.addInitScript((value) => {
    localStorage.setItem('chord-rambler.sketches', value);
  }, JSON.stringify(book));
}

const COPIED = [
  '夜の散歩（キー C major、テンポ 96）',
  '| C | G | Am | F |',
  '| Dm7 | G7(9) | N.C. | 空き |',
  '| F♯m7(♭5) |',
].join('\n');

test('the menu copies the progression as text, and shows it to copy by hand when it may not', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await seedSketch(page);
  await openSketches(page);
  const menuButton = page.getByRole('button', { name: 'スケッチの操作' });
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  // The keys of a menu button: ↓ opens on the first item, Esc goes back (#361).
  await menuButton.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'スケッチを複製' })).toBeFocused();
  expect(await violations(page)).toEqual([]);
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'コード進行をコピー' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(menuButton).toBeFocused();
  // Enter and Space open it on the first item too.
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'スケッチを複製' })).toBeFocused();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Space');
  await expect(page.getByRole('menuitem', { name: 'スケッチを複製' })).toBeFocused();
  await page.keyboard.press('Escape');

  await menuButton.click();
  await page.getByRole('menuitem', { name: 'コード進行をコピー' }).click();
  const note = page.locator('.sk-bar [role="status"]');
  await expect(note).toHaveText('コピーしました');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(COPIED);
  expect(await violations(page)).toEqual([]);

  // When the browser refuses, the text shows, chosen, to copy by hand.
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
  });
  await tiles(page).nth(0).click();
  await page.keyboard.press('Delete');
  await expect(note).toBeEmpty();
  await menuButton.click();
  await page.getByRole('menuitem', { name: 'コード進行をコピー' }).click();
  await expect(note).toHaveText(
    '自動でコピーできませんでした。選んである文字を Ctrl+C（タッチの画面では長押し）でコピーしてください',
  );
  const field = page.getByRole('textbox', { name: 'コピーするコード進行' });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(
    [
      '夜の散歩（キー C major、テンポ 96）',
      '| G | Am | F | Dm7 |',
      '| G7(9) | N.C. | 空き | F♯m7(♭5) |',
    ].join('\n'),
  );
  expect(
    await field.evaluate((el: HTMLTextAreaElement) => el.selectionEnd - el.selectionStart),
  ).toBe((await field.inputValue()).length);
  expect(await violations(page)).toEqual([]);

  // Copying from the field by hand puts it away and says so; the focus goes back to the menu (#366).
  const byHand = await field.inputValue();
  await field.press('ControlOrMeta+c');
  await expect(field).toBeHidden();
  await expect(note).toHaveText('コピーしました');
  await expect(menuButton).toBeFocused();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(byHand);
  expect(await violations(page)).toEqual([]);

  // Esc puts it away too, saying nothing.
  await menuButton.click();
  await page.getByRole('menuitem', { name: 'コード進行をコピー' }).click();
  await expect(field).toBeFocused();
  await field.press('Escape');
  await expect(field).toBeHidden();
  await expect(note).toBeEmpty();
  await expect(menuButton).toBeFocused();
  expect(await violations(page)).toEqual([]);
});

test('a sketch with no chords cannot copy its progression', async ({ page }) => {
  await openSketches(page);
  await page.getByRole('button', { name: 'まっさらから始める' }).click();
  await page.getByRole('button', { name: 'スケッチの操作' }).click();
  const copy = page.getByRole('menuitem', { name: 'コード進行をコピー' });
  await expect(copy).toHaveAttribute('aria-disabled', 'true');
  // Playwright does not press what is marked disabled; the keys reach it as a person would.
  await page.keyboard.press('ArrowDown');
  await expect(copy).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(copy).toBeVisible();
  await expect(page.locator('.sk-bar [role="status"]')).toBeEmpty();
});

test('the menu throws the sketch away as the button did, and it comes back', async ({ page }) => {
  await seedSketch(page);
  await openSketches(page);
  await page.getByRole('button', { name: 'スケッチの操作' }).click();
  await page.getByRole('menuitem', { name: 'スケッチを消す' }).click();
  await expect(page.getByText('夜の散歩 を消しました。')).toBeVisible();
  await expect(page.getByRole('button', { name: 'まっさらから始める' })).toBeVisible();
  await page.getByRole('button', { name: '取り消す' }).click();
  await expect(page.getByRole('button', { name: '夜の散歩（名前を変える）' })).toBeVisible();
  await expect(tiles(page)).toHaveCount(9);
});

test('a rest is written N.C. on its tile, as in the copied text, and read out with its plain word', async ({
  page,
}) => {
  await seedSketch(page);
  await openSketches(page);
  const rest = tiles(page).nth(6);
  await expect(rest.locator('.sk-tile-name')).toHaveText('N.C.（休み）');
  await expect(rest).toHaveAccessibleName(/^7 番目 N\.C\. ?（休み）/);
  await expect(rest.locator('.sk-tile-name .sk-sr')).toHaveText('（休み）');
  await rest.click();
  await expect(page.getByRole('button', { name: '7 番目の N.C.（休み） を消す' })).toBeVisible();
});

test('the copy keys copy the progression while nothing is chosen, and copy a field as ever', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await seedSketch(page);
  await openSketches(page);
  // The menu shows the keys beside the item, and says them to assistive tech (#362).
  await page.getByRole('button', { name: 'スケッチの操作' }).click();
  const item = page.getByRole('menuitem', { name: 'コード進行をコピー' });
  await expect(item).toHaveAttribute('aria-keyshortcuts', 'Control+C');
  await expect(item).toContainText('Ctrl+C');
  await page.keyboard.press('Escape');

  const note = page.locator('.sk-bar [role="status"]');
  await tiles(page).nth(1).click();
  await page.keyboard.press('Control+c');
  await expect(note).toHaveText('コピーしました');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(COPIED);
  // With the menu closed, the focus stays where it was.
  await expect(tiles(page).nth(1)).toBeFocused();

  // With the menu open, the keys copy and close it, as choosing the item does (#366).
  const menuButton = page.getByRole('button', { name: 'スケッチの操作' });
  await menuButton.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Control+c');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(menuButton).toBeFocused();
  await expect(note).toHaveText('コピーしました');
  // The second tile is still chosen; the keys of the editing area work from it.
  await expect(tiles(page).nth(1)).toHaveAttribute('aria-pressed', 'true');
  await tiles(page).nth(1).focus();

  // In a field the keys copy what is chosen there, not the progression.
  await page.keyboard.press('Delete');
  await expect(tiles(page)).toHaveCount(8);
  await expect(note).toBeEmpty();
  await page.evaluate(() => navigator.clipboard.writeText('before'));
  await page.getByRole('button', { name: '夜の散歩（名前を変える）' }).click();
  // The browser's own copy key: ⌘C when the tests run on a Mac, though the page is told it is not one.
  await page.getByRole('textbox', { name: 'スケッチの名前' }).press('ControlOrMeta+c');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('夜の散歩');
  await expect(note).toBeEmpty();
});

test.describe('on a touch screen', () => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['Pixel 7'];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

  test('the menu does not show the copy keys', async ({ page }) => {
    await seedSketch(page);
    await openSketches(page);
    await page.getByRole('button', { name: 'スケッチの操作' }).tap();
    const item = page.getByRole('menuitem', { name: 'コード進行をコピー' });
    await expect(item).toBeVisible();
    const keys = item.locator('.sk-menu-key');
    await expect(keys).toHaveCount(1);
    await expect(keys).toBeHidden();
  });
});
