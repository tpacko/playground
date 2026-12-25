import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { LESSONS } from '../src/content/chapters';
import { GUIDES } from '../src/content/guides';
import { ROADS } from '../src/model/road';
import { answerRight, answerWrong, fits, newPlayer, next, openLesson, playLesson, shown, type Shown } from './play';

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => { expect(errors).toEqual([]); });

/** Projde ukázku před lekcí krok po kroku. */
async function walkGuide(page: Page, id: string) {
  const { goal, frames } = GUIDES[id];
  await expect(page.locator('.guide .goal')).toHaveText('Naučíš se ' + goal + '.');
  for (const [i, f] of frames.entries()) {
    await expect(page.locator('.guide .do')).toHaveText(f.text);
    if (f.eq) await expect(page.locator('.guide .eq')).toBeVisible();
    await fits(page);
    await page.locator('.dock .go').click();
    if (i === frames.length - 1) await expect(page.locator('main.guide')).toHaveCount(0);
  }
}

/** Na tabletu a na telefonu projdou testem všechny lekce, jinde jedna z každé kapitoly. */
const SAMPLE = ['1.3', '2.1', '3.3', '4.2', '5.5', '6.4', '7.4', '8.3'];
for (const { id } of LESSONS) {
  test('nový hráč otevře rovnou lekci ' + id + ' a dohraje ji', async ({ page }, info) => {
    test.skip(!/tablet|telefon/.test(info.project.name) && !SAMPLE.includes(id), 'jen na tabletu a telefonu');
    await newPlayer(page);
    await openLesson(page, id);
    // napřed si dítě s kostkami pohraje, teprve potom přijde ukázka; na cestě s dírami ukázka není
    expect((await shown(page)).free).toBe(true);
    await fits(page);
    await next(page);
    if (!ROADS.includes(id)) await walkGuide(page, id);
    const tasks = await playLesson(page, async (t) => {
      await fits(page);
      expect(t.level).toBe(1);
      // otevřená krabice kostky jen ohraničuje (1.4), zavřená je schovává
      await expect(page.locator('.lid.closed')).toHaveCount(0);
      // u skupin a u stavění čísla se začíná s prázdnou plochou, kostky na ni dává dítě samo
      expect(await page.locator('.stage .world > *, .stage [data-tap], .road-scene .cube').count()).toBeGreaterThan(0);
      expect(t.input === 'road').toBe(ROADS.includes(id));
    });
    expect(tasks.some((t) => t.free)).toBe(false);
    await expect(page.getByRole('heading', { name: 'Nová stavba stojí!' })).toBeVisible();
    await expect(page.locator('.learned')).toContainText(GUIDES[id].learned);
    // po obnovení stránky stavba zůstane
    await page.goto('./#/kapitola/' + id.split('.')[0]);
    await page.reload();
    await expect(page.locator('[data-lesson="' + id + '"]')).toHaveClass(/built/);
  });
}

/** Přeskočí úvodní hraní a dojde k první úloze s číselnicí. */
async function firstPad(page: Page): Promise<Shown> {
  for (let i = 0; i < 9; i++) {
    const t = await shown(page);
    if (!t.free && t.input === 'pad') return t;
    if (!t.free) await answerRight(page, t);
    await next(page);
  }
  throw new Error('žádná úloha s číselnicí');
}

test('úvodní hraní: hra pozná, že se to povedlo, a řekne, co je vidět', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '5.5');
  const t = await shown(page);
  expect(t.free).toBe(true);
  await expect(page.locator('.dock .pass')).toBeVisible();
  const done = () => page.locator('main.lesson').getAttribute('data-seen');
  const need = 10 - (t.n[0] % 10);
  for (let i = 0; i < need; i++) { expect(await done()).toBe('false'); await page.locator('[data-tap="add"]').click(); }
  await expect(page.locator('.message.right')).toContainText(t.n[0] + ' + ' + need + ' = ' + (t.n[0] + need) + ', to jsou samé celé tyče.');
  await fits(page);
  // hrát jde dál a závěr nezmizí
  await page.locator('[data-tap="sub"]').click();
  await expect(page.locator('.message.right')).toBeVisible();
  await page.locator('.dock .go').click();
  await expect(page.locator('main.guide')).toBeVisible();
});

test('výzva bez kostek se nabídne až další den a zazelená stavbu', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '7.2');
  await playLesson(page);
  await expect(page.locator('main.done')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Zkusit to bez kostek' })).toHaveCount(0);
  // jako by se lekce hrála včera
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('kostkov.v1')!);
    for (const k of Object.values(s.profiles[0].skills) as { first: number }[]) k.first--;
    localStorage.setItem('kostkov.v1', JSON.stringify(s));
  });
  await page.goto('./#/lekce/7.2');
  await page.reload();
  await playLesson(page);
  await page.getByRole('button', { name: 'Zkusit to bez kostek' }).click();
  const tasks = await playLesson(page, async () => fits(page));
  expect(tasks.filter((t) => !['gridShow', 'cutShow'].includes(t.mode)).map((t) => t.level)).toEqual([2, 2, 3, 3, 3]);
  await expect(page.getByRole('heading', { name: 'Stavba se zelená!' })).toBeVisible();
});

test('tři kroky chyby: důsledek, strategie, společné řešení a pozdější návrat', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '5.5');
  const t = await firstPad(page);
  const answer = String(t.answer[0]);
  const visible = () => page.locator('.write, .stage .num').allTextContents();

  await answerWrong(page, t);
  await expect(page.locator('.message')).toBeVisible();
  expect((await visible()).join(' ').split(/[^0-9]+/)).not.toContain(answer);

  await answerWrong(page, t);
  await expect(page.locator('.steps .eq').first()).toBeVisible();
  await fits(page);

  await shown(page);
  await answerWrong(page, t);
  await expect(page.locator('main.lesson.solved')).toBeVisible();
  await expect(page.locator('.eq .cell.done')).toHaveText(answer);
  await next(page);

  const rest = await playLesson(page);
  expect(rest.filter((x) => x.n.join() === t.n.join() && x.mode === t.mode).length).toBe(1);
});

test('když se dítě zasekne, hra nabídne jednodušší lekci a jde to odmítnout', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '5.5');
  for (let i = 0; i < 2; i++) {
    const t = await firstPad(page);
    for (let k = 0; k < 3; k++) { await shown(page); await answerWrong(page, t); }
    await next(page);
  }
  const offer = page.getByRole('dialog', { name: 'Nabídka pomoci' });
  await expect(offer).toBeVisible();
  await offer.getByRole('button', { name: 'Zůstanu tady' }).click();
  await expect(offer).toBeHidden();
  await answerRight(page, await shown(page));
});

test('nůž, roh i figurka jdou táhnout ukazatelem', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '7.1');
  await shown(page);
  const drag = async (dx: number, dy: number) => {
    const b = (await page.locator('[data-knob]').boundingBox())!;
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
    await page.mouse.move(x + dx, y + dy, { steps: 4 });
    await page.mouse.up();
  };
  const cell = await page.locator('.stage .slot').first().evaluate((e) => e.getBoundingClientRect().width + 2);
  await drag(cell * 4, cell * 2);
  await expect(page.locator('.cube')).toHaveCount(15);
});

test('postup přežije obnovení, záloha se uloží a po smazání obnoví', async ({ page }, info) => {
  await newPlayer(page, 'Věra');
  await openLesson(page, '7.2');
  await playLesson(page);
  await page.goto('./#/rodic');
  const gate = page.getByRole('button', { name: 'Podržte tři sekundy' });
  await gate.hover();
  await page.mouse.down();
  await expect(page.getByRole('heading', { name: 'Pro rodiče: Věra' })).toBeVisible({ timeout: 6000 });
  await page.mouse.up();
  await expect(page.locator('tbody tr')).toHaveCount(1);

  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Uložit zálohu' }).click()]);
  expect(file.suggestedFilename()).toMatch(/^kostkov-zaloha-\d{4}-\d\d-\d\d\.json$/);
  const path = info.outputPath('zaloha.json');
  await file.saveAs(path);
  expect(JSON.parse(await readFile(path, 'utf8')).profiles[0].name).toBe('Věra');

  await page.getByRole('button', { name: 'Smazat: Věra' }).click();
  await page.getByRole('button', { name: 'Smazat', exact: true }).click();
  await newPlayer(page, 'Jiný');
  await page.goto('./#/rodic');
  await gate.hover();
  await page.mouse.down();
  await expect(page.getByRole('heading', { name: 'Pro rodiče: Jiný' })).toBeVisible({ timeout: 6000 });
  await page.mouse.up();
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(page.getByRole('status')).toContainText('není záloha');
  await page.locator('input[type=file]').setInputFiles(path);
  await page.getByRole('button', { name: 'Nahradit' }).click();
  await page.getByRole('button', { name: 'Věra' }).click();
  await page.locator('.district').nth(6).click();
  await expect(page.locator('[data-lesson="7.2"]')).toHaveClass(/built/);
});

test('rodič změní velikost kostek a platí to hned i po obnovení', async ({ page }, info) => {
  await newPlayer(page);
  await page.goto('./#/rodic');
  await page.getByRole('button', { name: 'Podržte tři sekundy' }).hover();
  await page.mouse.down();
  await expect(page.getByRole('heading', { name: 'Velikost kostek' })).toBeVisible({ timeout: 6000 });
  await page.mouse.up();
  const phone = info.project.name.startsWith('telefon');
  await expect(page.getByRole('radio', { name: phone ? 'Největší' : 'Střední' })).toHaveAttribute('aria-checked', 'true');
  const cube = async () => {
    await page.waitForTimeout(700);
    return page.locator('.stage .cube').first().evaluate((e) => e.getBoundingClientRect().width);
  };
  const px: number[] = [];
  for (const name of ['Menší', 'Střední', 'Největší']) { await page.getByRole('radio', { name }).click(); px.push(await cube()); }
  expect(px[0]).toBeLessThan(px[1]);
  expect(px[1]).toBeLessThan(px[2]);

  const inLesson = async (size: string) => {
    await page.evaluate((s) => localStorage.setItem('kostkov.kostky', s), size);
    await page.goto('./#/lekce/2.2');
    await page.reload();
    await shown(page);
    return cube();
  };
  expect(await page.evaluate(() => localStorage.getItem('kostkov.kostky'))).toBe('large');
  expect(await inLesson('small')).toBeLessThan(await inLesson('large'));
});

test('po dvou lekcích přijde nabídka odpočinku a jde hrát dál', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '6.3');
  await playLesson(page);
  await page.locator('.done-text .go').click();
  await playLesson(page);
  await expect(page.getByRole('heading', { name: /Zkus doma/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pro dnešek stačí' })).toBeVisible();
});

test('hra běží i bez sítě', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit v Playwrightu service worker bez sítě nepodporuje');
  await newPlayer(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Kostkov' })).toBeVisible();
  await openLesson(page, '7.3');
  await playLesson(page);
  await expect(page.locator('main.done')).toBeVisible();
});
