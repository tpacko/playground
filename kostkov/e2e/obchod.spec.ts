import { expect, test, type Page } from '@playwright/test';
import { fits, newPlayer } from './play';

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => { expect(errors).toEqual([]); });

const shop = (page: Page) => page.locator('main.shop');
const ready = (page: Page) => expect(shop(page)).toHaveAttribute('data-ready', 'true');
const left = async (page: Page) => Number(await shop(page).getAttribute('data-left'));
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('kostkov.v1')!).profiles[0]);
const prices = (page: Page) => page.locator('[data-good]').evaluateAll((e) => e.map((x) => Number((x as HTMLElement).dataset.price)));

async function enterShop(page: Page) {
  await newPlayer(page);
  await fits(page, true);
  await page.getByRole('button', { name: 'Obchod' }).click();
  await expect(page.getByRole('heading', { name: 'Tvůj pokoj' })).toBeVisible();
  await fits(page, true);
  await page.getByRole('button', { name: 'Do obchodu' }).click();
  await ready(page);
}

/** Co koupit, aby se přání splnilo. */
async function plan(page: Page): Promise<number[]> {
  const ps = await prices(page);
  const text = await page.locator('.task .do').innerText();
  const wish = await shop(page).getAttribute('data-wish');
  const money = await left(page);
  const goal = wish === 'keep' ? Number(text.match(/\d+/)![0]) : 0;
  for (let mask = 1; mask < 1 << ps.length; mask++) {
    const bag = ps.map((_, i) => i).filter((i) => mask & (1 << i));
    const rest = money - bag.reduce((s, i) => s + ps[i], 0);
    if (rest >= 0 && (wish === 'one' ? bag.length === 1 : wish === 'many' ? bag.length === 3 : rest === goal)) return bag;
  }
  throw new Error('Přání nejde splnit: ' + text + ' ' + ps);
}

/** Vybere věc a zaplatí ji přesně. Když dojdou jednotky, rozlomí desítku. */
async function buy(page: Page, i: number): Promise<boolean> {
  await ready(page);
  const before = await left(page);
  const price = (await prices(page))[i];
  await page.locator('[data-good="' + i + '"]').click();
  await ready(page);
  await fits(page);
  for (let k = 0; k < Math.floor(price / 10); k++) await page.locator('[data-give="tens"]').click();
  const ones = Number((await page.locator('[data-give="ones"]').getAttribute('aria-label'))!.match(/\d+/)![0]);
  let broke = false;
  for (let k = 0; k < price % 10; k++) {
    if (k === ones) {
      await page.locator('[data-give="ones"]').click();
      await expect(page.locator('.message')).toContainText('Jednotky došly');
      await fits(page);
      await page.locator('[data-swap="break"]').click();
      broke = true;
      await fits(page);
    }
    await page.locator('[data-give="ones"]').click();
  }
  await expect(page.locator('[data-good="' + i + '"]')).toHaveClass(/mine/);
  expect(await left(page)).toBe(before - price);
  await expect(page.locator('[data-eq]')).toContainText(String(before - price));
  await fits(page);
  return broke;
}

test('obchod: celá návštěva od města až po zařízený pokoj', async ({ page }) => {
  await enterShop(page);
  const { skills, lessons, tough } = await saved(page);
  for (let at = 0; at < 3; at++) {
    await expect(shop(page)).toHaveAttribute('data-at', String(at));
    await fits(page);
    let broke = false;
    for (const i of await plan(page)) broke = (await buy(page, i)) || broke;
    expect(broke).toBe(true);
    await expect(shop(page)).toHaveAttribute('data-won', 'true');
    await page.waitForTimeout(500);
    await page.locator('.dock .go').click();
  }
  await expect(page.getByRole('heading', { name: 'Tvůj pokoj' })).toBeVisible();
  await fits(page, true);
  const after = await saved(page);
  expect(Object.keys(after.room).length).toBeGreaterThanOrEqual(3);
  expect(after.games.obchod).toBe(1);
  // obchod je hra: do lekcí, opakování ani těžkých příkladů nezasahuje
  expect({ skills: after.skills, lessons: after.lessons, tough: after.tough }).toEqual({ skills, lessons, tough });
  await page.reload();
  await expect(page.locator('.room-text')).toContainText('V pokoji');
});

test('obchod: přeplatit, vzít zpátky, vrátit věc a nechat si poradit', async ({ page }) => {
  await enterShop(page);
  await buy(page, (await plan(page))[0]);
  await page.waitForTimeout(500);
  await page.locator('.dock .go').click();
  await ready(page);
  const money = await left(page);

  await page.getByRole('button', { name: 'Poradit' }).click();
  await fits(page);
  const i = Number(await page.locator('.good.hint-on').getAttribute('data-good'));
  const price = (await prices(page))[i];
  await page.locator('[data-good="' + i + '"]').click();
  await ready(page);
  // o desítku víc: prodavač nemá drobné
  const tens = Math.floor(price / 10) + 1;
  if (tens * 10 <= money) {
    for (let k = 0; k < tens; k++) await page.locator('[data-give="tens"]').click();
    await expect(page.locator('.message')).toContainText('Prodavač nemá drobné');
    await fits(page);
    await page.locator('[data-back="tens"]').click();
    await expect(page.locator('.message')).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Vybrat něco jiného' }).click();
  await ready(page);
  expect(await left(page)).toBe(money);

  await buy(page, i);
  await ready(page);
  await page.locator('[data-good="' + i + '"]').click();
  await expect(page.locator('[data-good="' + i + '"]')).not.toHaveClass(/mine/);
  expect(await left(page)).toBe(money);
  await fits(page);
  await page.getByRole('button', { name: 'Zpátky do pokoje' }).click();
  await expect(page.getByRole('heading', { name: 'Tvůj pokoj' })).toBeVisible();
});
