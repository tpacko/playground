import { expect, test, type Page } from '@playwright/test';
import { fits, newPlayer } from './play';

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => { expect(errors).toEqual([]); });

type Aim = 'ok' | 'low' | 'high';
const game = (page: Page) => page.locator('main.game');
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('kostkov.v1')!).profiles[0]);

async function openGame(page: Page, id: string, topic: string) {
  await page.getByRole('button', { name: 'Hry' }).click();
  await fits(page, true);
  await page.locator('[data-open="' + id + '"]').click();
  await fits(page, true);
  await page.locator('[data-topic="' + topic + '"]').click();
  await expect(game(page)).toHaveAttribute('data-ready', 'true');
}

/** Nejkratší cesta k množství, zkouší se od nejmenšího počtu surovin. */
function mix(items: number[], target: number): number[] {
  const find = (left: number, n: number): number[] | null => {
    if (left === 0) return [];
    if (n === 0 || left < 0) return null;
    for (let i = 0; i < items.length; i++) { const rest = find(left - items[i], n - 1); if (rest) return [i, ...rest]; }
    return null;
  };
  for (let n = 1; n <= 8; n++) { const way = find(target, n); if (way) return way; }
  throw new Error('Recept nejde namíchat: ' + target + ' z ' + items);
}

/** Odpoví tak, jak to dělá dítě: číslem, hodem nebo mícháním. */
async function give(page: Page, aim: Aim) {
  await expect(game(page)).toHaveAttribute('data-ready', 'true');
  const id = await game(page).getAttribute('data-game');
  const value = Number(await game(page).getAttribute('data-value'));
  if (id === 'drak') {
    const foods = await page.locator('[data-food]').evaluateAll((e) => e.map((x) => Number((x as SVGElement).dataset.food)));
    const pick = aim === 'ok' ? value : foods.find((f) => (aim === 'low' ? f < value : f > value))!;
    await page.locator('[data-food="' + pick + '"]').click();
  } else if (id === 'lektvar') {
    while (await page.locator('.chip').count()) await page.locator('.chip').first().click();
    const items = await page.locator('[data-item]').evaluateAll((e) => e.map((x) => Number((x as HTMLElement).dataset.worth)));
    const way = mix(items, value);
    const use = aim === 'ok' ? way : aim === 'low' ? way.slice(1) : [...way, 0];
    for (const i of use) await page.locator('[data-item="' + i + '"]').click();
    await page.getByRole('button', { name: 'Zamíchat' }).click();
  } else {
    for (const d of String(aim === 'ok' ? value : aim === 'low' ? value - 1 : value + 1)) await page.locator('.pad').getByRole('button', { name: d, exact: true }).click();
    await page.getByRole('button', { name: 'Potvrdit' }).click();
  }
  await expect(game(page)).toHaveAttribute('data-phase', 'act');
  await expect(game(page)).toHaveAttribute('data-verdict', aim);
}

const ROUND = [['raketa', 'krat', 6], ['drak', 'do20', 6], ['most', 'deleno', 6], ['lektvar', 'do100', 4]] as const;
for (const [id, topic, n] of ROUND) {
  test('minihra ' + id + ': celé kolo od města až po závěr', async ({ page }) => {
    await newPlayer(page);
    await openGame(page, id, topic);
    for (let i = 0; i < n; i++) {
      await expect(game(page)).toHaveAttribute('data-at', String(i));
      await fits(page);
      await give(page, 'ok');
      await fits(page);
    }
    await expect(page.locator('main.game[data-phase="end"] h1')).toBeVisible();
    await fits(page);
    // hry jsou jen na procvičení: lekcí, dovedností ani opakování se nedotknou
    const p = await saved(page);
    expect(p.games).toEqual({ [id]: 1 });
    expect(p.lessons).toEqual({});
    expect(p.skills).toEqual({});
    expect(p.tough).toEqual([]);
    await page.getByRole('button', { name: 'Hrát znovu' }).click();
    await expect(game(page)).toHaveAttribute('data-at', '0');
    await expect(game(page)).toHaveAttribute('data-ready', 'true');
  });
}

for (const [id, topic] of [['raketa', 'do20'], ['most', 'krat'], ['drak', 'krat'], ['lektvar', 'do20']] as const) {
  test('minihra ' + id + ': málo a moc mají jiný děj, potom přijde pomoc', async ({ page }) => {
    await newPlayer(page);
    await openGame(page, id, topic);
    if (id !== 'lektvar') { await expect(page.locator('.cubes .cube').first()).toBeVisible(); await expect(page.locator('.cubes .eq')).toHaveCount(0); }
    await give(page, 'low');
    await expect(page.locator('.message')).toContainText(id === 'raketa' ? 'sedad' : 'málo');
    await expect(page.locator('.message')).toContainText('málo');
    await give(page, 'high');
    await expect(page.locator('.message')).toContainText('moc');
    await expect(game(page)).toHaveAttribute('data-ready', 'true');
    await fits(page);
    if (id === 'lektvar') return;
    // druhá chyba ke kostkám sama přidá postup
    await expect(page.locator('.cubes .eq').first()).toBeVisible();
    await give(page, 'ok');
    await expect(game(page)).toHaveAttribute('data-at', '1');
    await expect(page.locator('.cubes .eq')).toHaveCount(0);
    expect((await saved(page)).tough).toHaveLength(1);
  });
}

test('po třetí chybě se příklad dořeší společně', async ({ page }) => {
  await newPlayer(page);
  await openGame(page, 'most', 'do20');
  for (const aim of ['low', 'low', 'high'] as const) await give(page, aim);
  await expect(page.locator('.message')).toContainText('Takhle to vyjde', { timeout: 6000 });
  await expect(game(page)).toHaveAttribute('data-at', '1', { timeout: 6000 });
});

test('jídlo jde drakovi hodit tažením a tah zpátky ho vrátí na deku', async ({ page }) => {
  await newPlayer(page);
  await openGame(page, 'drak', 'krat');
  const value = await game(page).getAttribute('data-value');
  const food = page.locator('[data-food="' + value + '"]');
  const box = (await food.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 15, y + 30, { steps: 4 });
  await page.mouse.up();
  await expect(game(page)).toHaveAttribute('data-phase', 'ask');
  await page.mouse.move(x, y);
  await page.mouse.down();
  // nastojato je drak nad jídlem, jinak vpravo
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(...(height > width ? [x + 20, y - 160] as const : [x + 160, y - 20] as const), { steps: 6 });
  await page.mouse.up();
  await expect(game(page)).toHaveAttribute('data-verdict', 'ok');
});

test('s kostkami jde ve hře hýbat a jako pomoc se to nepočítá', async ({ page }) => {
  await newPlayer(page);
  await openGame(page, 'most', 'do20');
  const at = () => page.locator('.cubes .cube').evaluateAll((all) => all.map((e) => (e as SVGElement).style.transform + e.getAttribute('transform')).join());
  const before = await at();
  // číselnice pod kostkami dál poslouchá klávesnici
  for (let i = 0; i < 9; i++) await page.locator('.cubes [data-tap="add"]').click();
  expect(await at()).not.toBe(before);
  await fits(page);
  await page.keyboard.type((await game(page).getAttribute('data-value'))!);
  await page.keyboard.press('Enter');
  await expect(game(page)).toHaveAttribute('data-verdict', 'ok');
  await expect(game(page)).toHaveAttribute('data-at', '1', { timeout: 6000 });
  expect((await saved(page)).tough).toEqual([]);
});

test('Enter odešle napsané číslo, i když dítě předtím ukázalo a schovalo postup', async ({ page }) => {
  await newPlayer(page);
  await openGame(page, 'raketa', 'do10');
  await page.getByRole('button', { name: 'Jak na to' }).click();
  await expect(page.locator('.cubes .eq').first()).toBeVisible();
  await page.locator('.top').getByRole('button', { name: 'Schovat postup' }).click();
  await page.keyboard.type((await game(page).getAttribute('data-value'))!);
  await page.keyboard.press('Enter');
  await expect(game(page)).toHaveAttribute('data-verdict', 'ok');
});

test('tlačítko zpět vede ze hry ke hrám a do města', async ({ page }) => {
  await newPlayer(page);
  await openGame(page, 'lektvar', 'do10');
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Hry' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Kostkov' })).toBeVisible();
});

test('při omezeném pohybu je výsledek vidět hned', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await newPlayer(page);
  await openGame(page, 'most', 'do20');
  await give(page, 'low');
  await expect(page.locator('.surface')).toHaveCSS('opacity', '1', { timeout: 1000 });
});
