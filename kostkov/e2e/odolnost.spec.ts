import { expect, test, type Page } from '@playwright/test';
import { answerRight, answerWrong, newPlayer, next, openHidden, openLesson, playLesson, shown, type Shown } from './play';

/** Hraje bez chyby, dokud nepřijde hledaná úloha. */
async function until(page: Page, want: (t: Shown) => boolean): Promise<Shown> {
  for (let i = 0; i < 12; i++) {
    const t = await shown(page);
    if (!t.free && want(t)) return t;
    if (!t.free) await answerRight(page, t);
    await next(page);
  }
  throw new Error('hledaná úloha nepřišla');
}

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('kostkov.v1')!).profiles[0]);

test('druhé otevřené okno nepřepíše postup prvního', async ({ page, context }) => {
  await newPlayer(page);
  const other = await context.newPage();
  await other.goto('./#/lekce/7.1');
  await shown(other);
  await openLesson(page, '6.3');
  await playLesson(page);
  let tasks = 0;
  await until(other, () => tasks++ === 2);
  const p = await saved(other);
  expect(p.lessons).toEqual({ '6.3': 1 });
  expect(Object.keys(p.skills).length).toBe(2);
});

test('dvojklik ani držený Enter neodešlou víc, než dítě chtělo', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '5.5');
  await shown(page);
  await page.locator('.dock .pass').dblclick();
  await expect(page.locator('main.guide')).toBeVisible();
  const t = await until(page, (x) => x.input === 'pad');
  await expect(page.locator('.write .message')).toHaveCount(0);

  await page.keyboard.type(String(t.answer[0] + 1));
  for (let i = 0; i < 12; i++) { await page.keyboard.down('Enter'); await page.waitForTimeout(80); }
  await page.keyboard.up('Enter');
  await expect(page.locator('.write .message')).toBeVisible();
  await expect(page.locator('.steps')).toHaveCount(0);

  await shown(page);
  await page.keyboard.type(String(t.answer[0]));
  await page.getByRole('button', { name: 'Potvrdit' }).dblclick();
  await page.waitForTimeout(700);
  await expect(page.locator('main.lesson.right')).toBeVisible();
});

test('dlaň na kraji plochy nepřevezme tažení', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '7.1');
  await shown(page);
  const b = (await page.locator('[data-knob]').boundingBox())!;
  const cell = await page.locator('.stage .slot').first().evaluate((e) => e.getBoundingClientRect().width + 2);
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + cell * 3, y + cell * 2, { steps: 6 });
  await expect(page.locator('.cube')).toHaveCount(12);
  await page.locator('svg.stage').evaluate((e) => {
    const r = e.getBoundingClientRect();
    const o = { bubbles: true, pointerId: 77, clientX: r.right - 5, clientY: r.bottom - 5 };
    e.dispatchEvent(new PointerEvent('pointermove', o));
    e.dispatchEvent(new PointerEvent('pointerup', o));
  });
  await expect(page.locator('.cube')).toHaveCount(12);
  await page.mouse.move(x + cell * 4, y + cell * 2, { steps: 3 });
  await expect(page.locator('.cube')).toHaveCount(15);
  await page.mouse.up();
});

test('dělení se zbytkem: potvrzení přejde na druhé okénko', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '8.5');
  const t = await until(page, (x) => x.mode === 'rest');
  const ok = page.getByRole('button', { name: 'Potvrdit' });
  const pad = page.locator('.pad');
  for (const d of String(t.answer[0])) await pad.getByRole('button', { name: d, exact: true }).click();
  await ok.click();
  await pad.getByRole('button', { name: String(t.answer[1]), exact: true }).click();
  await ok.click();
  await expect(page.locator('main.lesson.right')).toBeVisible();
});

test('horní řada české klávesnice píše číslice', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '5.5');
  await until(page, (x) => x.input === 'pad');
  await page.evaluate(() => {
    for (const [key, code] of [['+', 'Digit1'], ['ě', 'Digit2']]) dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true }));
  });
  await expect(page.locator('.eq .cell.active')).toHaveText('12');
});

test('uznaný odhad na ose ukáže, kde číslo opravdu bydlí', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '5.6');
  const t = await until(page, (x) => x.mode === 'place');
  const near = t.answer[0] > 50 ? t.answer[0] - 3 : t.answer[0] + 3;
  await page.locator('[data-knob]').focus();
  for (let i = 0; i < near; i++) await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Hotovo' }).click();
  await expect(page.locator('main.lesson.right .message')).toContainText('Skoro přesně');
  await expect(page.locator('.stage .num').filter({ hasText: new RegExp('^' + t.answer[0] + '$') })).toHaveCount(1);
});

test('po první chybě se zavřenou krabicí je odpověď vidět vedle ní', async ({ page }) => {
  await newPlayer(page);
  await openHidden(page, '8.2');
  const t = await until(page, (x) => x.level === 2 && x.mode === 'chunk');
  // vedle krabice leží jedna vzorová tyč
  await expect(page.locator('.cube')).toHaveCount(t.n[0] + t.n[1]);
  await answerWrong(page, t);
  await expect(page.locator('.write .message')).toContainText('Je to dohromady ' + t.n[0]);
  await expect(page.locator('.cube')).toHaveCount(t.n[0] + t.n[1] + (t.answer[0] + 1) * t.n[1]);
});

test('tlačítko zpět: z lekce do kapitoly, z ní do města, z objevu do alba', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '7.2');
  await page.getByRole('button', { name: 'Zpátky do města' }).click();
  await expect(page.locator('main.chapter')).toBeVisible();
  await page.goBack();
  await expect(page.locator('main.town')).toBeVisible();

  await openLesson(page, '7.2');
  await playLesson(page);
  await page.getByRole('button', { name: 'Do města' }).click();
  await page.getByRole('button', { name: 'Album' }).click();
  await page.locator('.sticker:not(.empty)').first().click();
  await expect(page.locator('.discovery')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.stickers')).toBeVisible();
  await page.goBack();
  await expect(page.locator('main.town')).toBeVisible();
});

test('ukázka se napoprvé otevře sama po hraní, podruhé jen tlačítkem, a úloha pod ní zůstane', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '5.5');
  await expect(page.locator('main.lesson[data-free="true"]')).toBeVisible();
  await expect(page.locator('main.guide')).toHaveCount(0);
  await shown(page);
  await next(page);
  await expect(page.locator('main.guide')).toBeVisible();
  const t = await until(page, (x) => x.input === 'pad');
  await page.keyboard.type('1');
  await page.getByRole('button', { name: 'Ukázka' }).click();
  await expect(page.locator('.guide .goal')).toContainText('počítat přes další desítku');
  // psaní na klávesnici se do úlohy pod ukázkou nedostane
  await page.keyboard.type('7');
  await page.locator('.guide .skip').click();
  await expect(page.locator('main.lesson')).toHaveAttribute('data-n', t.n.join(','));
  await expect(page.locator('.eq .cell.active')).toHaveText('1');
  await page.reload();
  await shown(page);
  await next(page);
  await expect(page.locator('main.lesson[data-free="false"]')).toBeVisible();
  await expect(page.locator('main.guide')).toHaveCount(0);
});

test('krabice ve výzvě bez kostek se otevře, až když si o to dítě řekne', async ({ page }) => {
  await newPlayer(page);
  await openHidden(page, '1.3');
  const main = page.locator('main.lesson');
  await expect(main).toHaveAttribute('data-wait', 'true');
  // ani po dlouhém čtení se nic nezmešká
  await page.waitForTimeout(4000);
  await expect(page.locator('.lid.closed')).toHaveCount(1);
  await expect(page.locator('.pad')).toHaveCount(0);
  await page.getByRole('button', { name: 'Otevřít krabici' }).click();
  await expect(page.locator('.lid.closed')).toHaveCount(0);
  await expect(main).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('.lid.closed')).toHaveCount(1);
  // po chybě hra zase počká, až si dítě přečte, co se stalo
  await answerWrong(page, await shown(page));
  await expect(page.getByRole('button', { name: 'Podívat se znovu' })).toBeVisible();
  await expect(page.locator('.write .message')).toContainText('Podívej se znovu');
});

test('po správné odpovědi hra řekne, proč to vyšlo', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '5.5');
  const t = await until(page, (x) => x.mode === 'cross' && x.n[1] > 0);
  await answerRight(page, t);
  const [a, b] = t.n;
  const first = 10 - (a % 10);
  await expect(page.locator('.message.right')).toContainText(a + ' + ' + first + ' = ' + (a + first) + ' a ' + (a + first) + ' + ' + (b - first) + ' = ' + (a + b) + '.');
});

test('klepnutí přímo na žluté kostky je přesune stejně jako tlačítko', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '5.5');
  const t = await until(page, (x) => x.mode === 'cross' && x.n[1] > 1);
  await page.locator('[data-hot="add"]').click();
  await page.locator('[data-hot="add"]').click();
  const ten = (Math.floor(t.n[0] / 10) + 1) * 10;
  await expect(page.locator('.eq.small')).toContainText(String(Math.min(ten, t.n[0] + 2)));
  for (let i = 2; i < t.n[1]; i++) await page.locator('[data-hot="add"]').click();
  // všechny jsou přesunuté, není na co klepat
  await expect(page.locator('[data-hot="add"]')).toHaveCount(0);
});
