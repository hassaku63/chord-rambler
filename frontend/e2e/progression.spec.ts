import { expect, test } from '@playwright/test';
import { branch, branches, openScreen, pickBranch, strip } from './screen';

// No stand-in for the AudioContext: headless Chromium makes one without a
// sound device, so the screen plays as it does for a user. The first test
// checks that, so that a browser without it fails here, plainly, and not in
// the middle of the scenario.
test('headless Chromium can make and resume an AudioContext', async ({ page }) => {
  await openScreen(page);
  const state = await page.evaluate(async () => {
    const context = new AudioContext();
    await context.resume();
    const resumed = context.state;
    await context.close();
    return resumed;
  });
  expect(state).toBe('running');
});

test('a progression built from branches plays slot by slot', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  await openScreen(page);
  const slots = strip(page).getByRole('listitem');

  // From the start point: focus alone picks nothing; Enter puts the branch in, and the focus
  // goes to the new first branch.
  const c = await branch(page, 'C I');
  await c.focus();
  await expect(c).toHaveAttribute('aria-pressed', 'false');
  await c.press('Enter');
  await expect(slots).toHaveCount(1);
  await expect(slots.nth(0)).toContainText('C');
  await expect((await branches(page)).getByRole('button').first()).toBeFocused();

  // Pressing a branch picks it; the context panel puts it in. The branch shows its brief, and
  // the panel the sentences of its mechanism, each with the mark of its basis.
  await pickBranch(page, 'Dm ii');
  await expect(page.getByRole('complementary').getByRole('heading', { level: 2 })).toHaveText(
    'Dm（2 番目の枝）',
  );
  const dm = await branch(page, 'Dm ii');
  await expect(dm).toHaveAccessibleName('Dm ii 動き出す（サブドミナント） 〔流儀〕');
  await expect(dm.getByText('動き出す（サブドミナント）')).toBeVisible();
  const reasons = page.getByRole('region', { name: 'Dm（ii） の解説', exact: true });
  await expect(
    reasons.getByText('ダイアトニックの和音で、サブドミナントとして働き、動き出す。'),
  ).toHaveText('ダイアトニックの和音で、サブドミナントとして働き、動き出す。 〔流儀〕');
  await expect(reasons.getByText('前の和音から、根音が長 2 度上へ動く。')).toBeVisible();
  await page
    .getByRole('region', { name: /の解説$/ })
    .getByRole('button', { name: 'Dm を足す', exact: true })
    .click();
  await expect(slots).toHaveCount(2);
  await expect(slots.nth(1)).toContainText('ii');

  // A branch of the footprint takes the place of Dm, by a double click.
  const footprint = page.getByRole('toolbar', { name: '探索の足跡', exact: true });
  await footprint.getByRole('button', { name: 'Em iii', exact: true }).dblclick();
  await expect(slots).toHaveCount(2);
  await expect(slots.nth(1)).toContainText('Em');
  await expect(slots.nth(1)).toContainText('iii');
  await expect(footprint.getByRole('button', { name: 'Dm ii', exact: true })).toBeVisible();

  // Tab from a chosen node passes the branches without letting the slot go.
  const node = page.getByRole('button', { name: /^2 Em iii/ });
  await node.click();
  await node.press('Tab');
  await expect(footprint.getByRole('button').first()).toBeFocused();
  await expect(node).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('聴いている')).toHaveCount(0);

  await page.getByRole('button', { name: '進行を鳴らす', exact: true }).click();
  await expect(slots.nth(0)).toHaveAttribute('aria-current', 'true');
  await expect(slots.nth(0)).toContainText('鳴っています');
  // At 90 BPM a slot of 4 beats lasts about 2.7 seconds; the mark then moves on.
  await expect(slots.nth(1)).toHaveAttribute('aria-current', 'true');
  await expect(slots.nth(1)).toContainText('鳴っています');
  await expect(slots.nth(0)).not.toHaveAttribute('aria-current');

  expect(errors).toEqual([]);
});
