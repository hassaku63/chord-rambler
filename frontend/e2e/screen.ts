import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';

/** Opens the screen and waits until it has heard from the API server. */
export async function openScreen(page: Page): Promise<void> {
  // The two-tab workbench stays at ?workbench while the sketch screen is the default (#291).
  await page.goto('/?workbench');
  await expect(page.getByRole('heading', { name: 'chord-rambler' })).toBeVisible();
  // The line of the server says nothing once the server answers.
  await expect(page.locator('.app-header [role="status"]')).toBeEmpty();
}

/** The strip of slots. */
export function strip(page: Page): Locator {
  return page.getByRole('list', { name: '進行', exact: true });
}

/** The candidates for the slot after the last, once the answer to the latest progression is in. */
export async function tailCandidates(page: Page): Promise<Locator> {
  const region = page.getByRole('region', { name: /^他の候補/ });
  await expect(region).toHaveAttribute('aria-busy', 'false');
  return region;
}

/** The branches after the last slot, once the answer to the latest progression is in. */
export async function branches(page: Page): Promise<Locator> {
  const toolbar = page.getByRole('toolbar', { name: '枝', exact: true });
  await expect(toolbar).toHaveAttribute('aria-busy', 'false');
  return toolbar;
}

/**
 * The branch after the last slot named by its chord and numeral (Dm ii), once
 * the answer to the latest progression is in. Its brief follows them in its
 * name, so the name is matched from the start.
 */
export async function branch(page: Page, name: string): Promise<Locator> {
  const start = name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  return (await branches(page)).getByRole('button', { name: new RegExp(`^${start}(?: |$)`) });
}

/** Picks the branch of the chord by pressing it, which plays it and shows its labels. */
export async function pickBranch(page: Page, name: string): Promise<void> {
  const picked = await branch(page, name);
  await picked.click();
  await expect(picked).toHaveAttribute('aria-pressed', 'true');
}

/** Adds a slot by typing its chord name. */
export async function addByName(page: Page, chord: string): Promise<void> {
  await page.getByRole('textbox', { name: 'コード名' }).fill(chord);
  await page.getByRole('button', { name: 'コードを足す', exact: true }).click();
}

/** Chooses the plan tab, where the context panel offers the candidates to fill the chosen slot. */
export async function planTab(page: Page): Promise<void> {
  const tab = page.getByRole('tab', { name: '計画', exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}
