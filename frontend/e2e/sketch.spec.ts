import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { devices, expect, test } from '@playwright/test';

const WCAG_A_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function violations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_A_AA).analyze();
  return results.violations.map((v) => ({
    rule: v.id,
    targets: v.nodes.map((node) => node.target.join(' ')),
  }));
}

/** Opens the sketch screen with an empty sketchbook and waits for the server. */
async function openSketches(page: Page) {
  await page.goto('/');
  await expect(page.locator('.app-header [role="status"]')).toBeEmpty();
}

/** The palette, once the answer for the latest sketch is in. */
async function palette(page: Page) {
  const region = page.getByRole('region', { name: /つぎのコード|を替える$/ });
  await expect(region).toHaveAttribute('aria-busy', 'false');
  return region;
}

/** The tiles of the chord row; the chosen tile's × is a button beside it, not a tile. */
const tiles = (page: Page) =>
  page
    .getByRole('group', { name: 'コードの並び' })
    .getByRole('button')
    .and(page.locator('.sk-tile'));

/** The ＋ after the last chord, named by the place it adds at (#341). */
const addBox = (page: Page, at: number) =>
  page
    .getByRole('group', { name: 'コードの並び' })
    .getByRole('button', { name: `${at} 番目に足す` });

/** The way of the keys, shown while a tile is chosen to an input that can hover (#343). */
const keysHint = (page: Page) =>
  page.getByText('Esc で＋を選ぶと、末尾に足すに戻ります。Delete で消します。');

const startHint = (page: Page) =>
  page.getByText('タイルを押して選ぶと、パレットでそのコードを替えられます。');

test('a sketch starts from a pattern, reads its chords and takes more from the palette', async ({
  page,
}) => {
  await openSketches(page);
  await expect(page.getByRole('heading', { name: '新しいスケッチ' })).toBeVisible();
  expect(await violations(page)).toEqual([]);

  await page.getByRole('button', { name: 'この型で始める （C G Am F）' }).click();
  await expect(tiles(page)).toHaveCount(4);
  await expect(tiles(page).nth(1)).toContainText('V');
  await expect(tiles(page).nth(1)).toContainText('緊張を作る');
  await expect(page.getByLabel('進行の読み')).toContainText('T D T S');
  await expect(page.getByRole('button', { name: '■ 止める' })).toBeVisible();
  await page.getByRole('button', { name: '■ 止める' }).click();
  // Just started, the screen points at changing a chord (#322).
  await expect(startHint(page)).toBeVisible();

  // Trying a pad plays it and explains it, and changes nothing.
  const pads = await palette(page);
  // Adding, the chords the engine chose for a function carry their mark (#332).
  await expect(pads.getByText(/^[TSD] の代表$/).first()).toBeVisible();
  await pads.getByRole('button', { name: /^G V .*を聴く$/ }).click();
  await expect(page.getByRole('region', { name: 'しくみ' })).toContainText('ドミナント');
  await expect(tiles(page)).toHaveCount(4);

  // The digit 5 takes the fifth chord of the key while the focus is in the editing area.
  await page.keyboard.press('5');
  await expect(tiles(page)).toHaveCount(5);
  await expect(tiles(page).nth(4)).toContainText('G');
  await expect(startHint(page)).toBeHidden();
  expect(await violations(page)).toEqual([]);
});

test('a chosen chord is put in place, and the sketch copies and comes back after a reload', async ({
  page,
}) => {
  await openSketches(page);
  await page.getByRole('button', { name: 'この型で始める （C G Am F）' }).click();
  await page.getByRole('button', { name: '■ 止める' }).click();
  await expect(startHint(page)).toBeVisible();
  expect(await violations(page)).toEqual([]);
  // The ＋ after the last chord is chosen at first; a tile takes its place, Esc gives it back (#341).
  await expect(addBox(page, 5)).toHaveAttribute('aria-pressed', 'true');
  await tiles(page).nth(2).click();
  await expect(startHint(page)).toBeHidden();
  await expect(addBox(page, 5)).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');
  await expect(addBox(page, 5)).toHaveAttribute('aria-pressed', 'true');
  await expect(startHint(page)).toBeHidden();
  // Pressing the chosen tile again gives the ＋ back too.
  await tiles(page).nth(2).click();
  await tiles(page).nth(2).click();
  await expect(addBox(page, 5)).toHaveAttribute('aria-pressed', 'true');
  await tiles(page).nth(2).click();
  const pads = await palette(page);
  await expect(page.getByRole('heading', { name: '3 番目の Am を替える' })).toBeVisible();
  await expect(pads.getByText(/の代表$/)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'しくみ' })).toContainText('構成音 A C E');
  await pads.getByRole('button', { name: /^Em を ?替える$/ }).click();
  await expect(tiles(page).nth(2)).toContainText('Em');
  expect(await violations(page)).toEqual([]);

  // A chord put in place stays chosen, and the ＋ goes back to adding (#337, #341).
  await expect(page.getByRole('heading', { name: '3 番目の Em を替える' })).toBeVisible();
  await addBox(page, 5).click();
  await expect(page.getByRole('heading', { name: 'つぎのコード（5 番目に足す）' })).toBeVisible();
  await expect(addBox(page, 5)).toHaveAttribute('aria-pressed', 'true');
  // The arrows reach the ＋ as the box after the last chord.
  await page.keyboard.press('ArrowLeft');
  await expect(tiles(page).nth(3)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(addBox(page, 5)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(addBox(page, 5)).toHaveAttribute('aria-pressed', 'true');
  await tiles(page).nth(2).click();

  // The chosen tile's × takes its chord out and goes back to adding; the keys still work,
  // and undo brings it back (#330, #337).
  await expect(page.getByRole('button', { name: /を消す$/ })).toHaveCount(1);
  await page.getByRole('button', { name: '3 番目の Em を消す' }).click();
  await expect(tiles(page)).toHaveCount(3);
  await expect(page.getByRole('heading', { name: 'つぎのコード（4 番目に足す）' })).toBeVisible();
  await expect(page.getByRole('button', { name: /を消す$/ })).toHaveCount(0);
  await expect(addBox(page, 4)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('button', { name: '3 番目の F を消す' })).toBeVisible();
  await page.getByRole('button', { name: '元に戻す' }).click();
  await expect(tiles(page)).toHaveCount(4);
  await expect(tiles(page).nth(2)).toContainText('Em');
  // Delete takes the chosen chord out and chooses the one before, so that it can go on (#330).
  await tiles(page).nth(3).click();
  await page.keyboard.press('Delete');
  await expect(tiles(page)).toHaveCount(3);
  await expect(tiles(page).nth(2)).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '元に戻す' }).click();
  await expect(tiles(page)).toHaveCount(4);

  await page.getByRole('button', { name: 'スケッチの操作' }).click();
  await page.getByRole('menuitem', { name: 'スケッチを複製' }).click();
  const list = page.getByRole('navigation', { name: 'スケッチ' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await page.reload();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(tiles(page).nth(2)).toContainText('Em');

  // The heading renames the sketch: Enter keeps the name, Esc drops it (#326).
  await page.getByRole('button', { name: 'スケッチ 2（名前を変える）' }).click();
  const field = page.getByRole('textbox', { name: 'スケッチの名前' });
  await expect(field).toBeFocused();
  expect(await violations(page)).toEqual([]);
  await field.fill('サビの案');
  await field.press('Enter');
  const renamed = page.getByRole('button', { name: 'サビの案（名前を変える）' });
  await expect(renamed).toBeFocused();
  await expect(list.getByRole('listitem').first()).toContainText('サビの案');
  await renamed.click();
  // Enter that ends a Japanese conversion keeps the field open.
  await field.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  await expect(field).toBeFocused();
  await field.fill('別の名前');
  await field.press('Escape');
  await expect(renamed).toBeFocused();
  await page.reload();
  await expect(list.getByRole('listitem').first()).toContainText('サビの案');
  // Only a sketch just started from a pattern or the dice shows the way to change a chord.
  await expect(startHint(page)).toBeHidden();
  await page.getByRole('button', { name: '＋ 新しいスケッチ' }).click();
  await page.getByRole('button', { name: 'まっさらから始める' }).click();
  await expect(tiles(page)).toHaveCount(0);
  await expect(addBox(page, 1)).toHaveAttribute('aria-pressed', 'true');
  expect(await violations(page)).toEqual([]);
  await expect(startHint(page)).toBeHidden();
});

test('the panel marks the notes held from the chord before', async ({ page }) => {
  await openSketches(page);
  await page.getByRole('button', { name: 'この型で始める （C G Am F）' }).click();
  await page.getByRole('button', { name: '■ 止める' }).click();
  const panel = page.getByRole('region', { name: 'しくみ' });
  const held = panel.locator('.sk-held');

  // F after Am: A and C sound in both (#348).
  await tiles(page).nth(3).click();
  await expect(panel).toContainText('構成音');
  await expect(held).toHaveText(['A（前と同じ）', 'C（前と同じ）']);
  await expect(panel.getByText('下線は前と同じ')).toBeVisible();
  expect(await violations(page)).toEqual([]);

  // The first chord has none before it.
  await tiles(page).first().click();
  await expect(panel).toContainText('構成音 C E G');
  await expect(held).toHaveCount(0);
  await expect(panel.getByText('下線は前と同じ')).toBeHidden();

  // A pad heard to add follows the last chord: Dm after F holds F and A.
  await page.keyboard.press('Escape');
  const pads = await palette(page);
  await pads.getByRole('button', { name: /^Dm ii .*を聴く$/ }).click();
  await expect(held).toHaveText(['F（前と同じ）', 'A（前と同じ）']);
});

test('a typed chord name goes in as the engine writes it, and one it cannot read stays in the field', async ({
  page,
}) => {
  await openSketches(page);
  await page.getByRole('button', { name: 'この型で始める （C G Am F）' }).click();
  await page.getByRole('button', { name: '■ 止める' }).click();
  const field = page.getByRole('textbox', { name: 'コード名で入れる' });
  const status = page.locator('.sk-typed-note[role="status"]');
  const alert = page.locator('#sk-typed-alert');
  const last = () => tiles(page).last();

  // Dm9 goes in as Dm7(9), read as ii7(9), and the field says so (#357, #351).
  await field.fill('Dm9');
  await field.press('Enter');
  await expect(tiles(page)).toHaveCount(5);
  await expect(last().locator('.sk-tile-name')).toHaveText('Dm7(9)');
  await expect(last().locator('.sk-tile-roman')).toHaveText('ii7(9)');
  await expect(status).toHaveText('Dm9 を Dm7(9) と書きました');
  await expect(field).toHaveValue('');

  // F#m differs only in the way of typing the sign: it goes in as F♯m, and nothing is said.
  await field.fill('F#m');
  await expect(status).toHaveText('');
  await field.press('Enter');
  await expect(tiles(page)).toHaveCount(6);
  await expect(last().locator('.sk-tile-name')).toHaveText('F♯m');
  await expect(status).toHaveText('');

  // G13 leaves out the eleventh: no C among its members.
  await field.fill('G13');
  await field.press('Enter');
  await expect(tiles(page)).toHaveCount(7);
  await expect(last().locator('.sk-tile-name')).toHaveText('G7(9,13)');
  await last().click();
  const members = page.getByRole('region', { name: 'しくみ' }).locator('.sk-members > span');
  await expect
    .poll(async () => (await members.textContent())?.replaceAll('（前と同じ）', ''))
    .toBe('G B D F A E');
  await page.keyboard.press('Escape');

  // Cxyz does not go in: it stays in the field, marked, with a sentence in plain words.
  await field.fill('Cxyz');
  await field.press('Enter');
  await expect(alert).toHaveText('Cxyz は読めません。例: Dm7、Cm7(9)、G13');
  await expect(tiles(page)).toHaveCount(7);
  await expect(field).toHaveValue('Cxyz');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAccessibleDescription('Cxyz は読めません。例: Dm7、Cm7(9)、G13');
  await expect(page.locator('.sk-notice')).toHaveCount(0);
  expect(await violations(page)).toEqual([]);

  // Typing again takes the mark away.
  await field.fill('Cm');
  await expect(alert).toHaveText('');
  await expect(field).not.toHaveAttribute('aria-invalid', 'true');

  // In place of a chosen tile, a typed name goes in as the engine writes it too.
  await tiles(page).nth(1).click();
  await field.fill('G9');
  await field.press('Enter');
  await expect(tiles(page).nth(1).locator('.sk-tile-name')).toHaveText('G7(9)');
  await expect(tiles(page)).toHaveCount(7);
  await expect(status).toHaveText('G9 を G7(9) と書きました');
});

test('on a narrow screen the chord row stays at the top as a strip while the palette scrolls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openSketches(page);
  await page.getByRole('button', { name: 'この型で始める （C G Am F）' }).click();
  await page.getByRole('button', { name: '■ 止める' }).click();
  const field = page.getByRole('textbox', { name: 'コード名で入れる' });
  for (const chord of ['Dm', 'Em', 'F', 'G', 'C']) {
    await field.fill(chord);
    await field.press('Enter');
    // The name is read before it goes in; the field empties when it has (#357).
    await expect(field).toHaveValue('');
  }
  await expect(tiles(page)).toHaveCount(9);
  const strip = page.locator('.sk-strip');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(strip).toBeHidden();
  await page.getByText(/^もっと見る/).click();

  /** The chosen box shows in the strip, and the heading below the strip, not under it. */
  const together = async (heading: string, chosen: string) => {
    await expect(strip).toBeVisible();
    const box = strip.locator('[aria-pressed="true"]');
    await expect(box).toHaveText(chosen);
    await expect(box).toBeInViewport({ ratio: 1 });
    const title = page.getByRole('heading', { name: heading });
    await expect(title).toBeInViewport();
    const below = (await strip.boundingBox())?.height ?? 0;
    expect((await title.boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(below - 1);
  };

  // Down the palette, then at its end, the ＋ after nine chords and the heading stay in sight (#342).
  await page.getByRole('heading', { name: 'キーの外' }).scrollIntoViewIfNeeded();
  await together('つぎのコード（10 番目に足す）', '＋');
  await field.scrollIntoViewIfNeeded();
  await together('つぎのコード（10 番目に足す）', '＋');
  expect(await violations(page)).toEqual([]);

  // The strip's chords choose as the tiles do, and the strip scrolls back to the one chosen;
  // a press keeps the focus out of the strip.
  await strip.getByText('C', { exact: true }).first().click();
  await expect(tiles(page).first()).toHaveAttribute('aria-pressed', 'true');
  await together('1 番目の C を替える', 'C');
  expect(
    await page.evaluate(() => document.activeElement?.closest('.sk-strip') ?? null),
  ).toBeNull();
  await strip.getByText('＋').click();
  await expect(addBox(page, 10)).toHaveAttribute('aria-pressed', 'true');

  // Back at the top, the row itself shows and the strip goes.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(strip).toBeHidden();
});

test('on a wide screen the chord row shows no strip', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await openSketches(page);
  await page.getByRole('button', { name: 'この型で始める （C G Am F）' }).click();
  await page.getByRole('button', { name: '■ 止める' }).click();
  await palette(page);
  await page.getByRole('textbox', { name: 'コード名で入れる' }).scrollIntoViewIfNeeded();
  await expect(page.locator('.sk-strip')).toBeHidden();
});

test.describe('on a touch screen', () => {
  // The phone's screen and touch, in the project's browser (a device's browser type forces a worker).
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['Pixel 7'];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

  test('the way of the keys does not show, and a double tap on a pad adds it once', async ({
    page,
  }) => {
    await openSketches(page);
    await page.getByRole('button', { name: 'この型で始める （C G Am F）' }).tap();
    await page.getByRole('button', { name: '■ 止める' }).tap();
    await expect(tiles(page)).toHaveCount(4);

    // A chosen tile: the panel says no word of Esc or Delete (#343).
    await tiles(page).nth(2).tap();
    await expect(page.getByRole('heading', { name: '3 番目の Am を替える' })).toBeVisible();
    await expect(keysHint(page)).toBeHidden();

    // A double tap hears the pad and then takes it, once.
    await addBox(page, 5).tap();
    const pads = await palette(page);
    const pad = pads.getByRole('button', { name: /^Dm ii .*を聴く$/ });
    await pad.scrollIntoViewIfNeeded();
    const box = await pad.boundingBox();
    const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
    const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;
    // One tap only hears it: the panel explains Dm and the sketch keeps four chords.
    await page.touchscreen.tap(x, y);
    await expect(page.getByRole('region', { name: 'しくみ' })).toContainText(
      'Dm（5 番目に足すなら）',
    );
    await expect(tiles(page)).toHaveCount(4);
    await page.waitForTimeout(600);
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
    await expect(tiles(page)).toHaveCount(5);
    await expect(tiles(page).nth(4)).toContainText('Dm');
    await page.waitForTimeout(500);
    await expect(tiles(page)).toHaveCount(5);
  });
});

test('with a mouse the way of the keys shows while a tile is chosen', async ({ page }) => {
  await openSketches(page);
  await page.getByRole('button', { name: 'この型で始める （C G Am F）' }).click();
  await tiles(page).nth(2).click();
  await expect(keysHint(page)).toBeVisible();
});

for (const width of [360, 768, 1280]) {
  test(`at ${width} px the sketch screen does not scroll sideways`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openSketches(page);
    await page.getByRole('button', { name: 'この型で始める （C G Am F）' }).click();
    await palette(page);
    const sideways = await page.evaluate(() => {
      const root = document.documentElement;
      return { scroll: root.scrollWidth, client: root.clientWidth };
    });
    expect(sideways.scroll).toBeLessThanOrEqual(sideways.client);
  });
}
