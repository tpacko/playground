import { expect, test, type Page } from '@playwright/test';
import { answerRight, answerWrong, digTo, fits, newPlayer, next, openHidden, openLesson, playLesson, ride, shown } from './play';

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => { expect(errors).toEqual([]); });

const spade = (page: Page) => page.locator('[data-knob="spade"]');
const depth = async (page: Page) => Number(await spade(page).getAttribute('aria-valuenow'));
/** Kam na displeji sáhnout, aby prst mířil na rýč u trávy. */
const grip = async (page: Page) => { const b = (await spade(page).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + 20, cell: await page.locator('.road-scene').evaluate((e) => parseFloat(getComputedStyle(e).getPropertyValue('--cell'))) }; };

test('kope se klepnutím po jedné vrstvě a tažení jde dolů i nahoru', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '4.2');
  await shown(page);
  const { x, y, cell } = await grip(page);
  for (let i = 1; i <= 3; i++) { await page.mouse.click(x, y); expect(await depth(page)).toBe(i); }
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + cell * 4, { steps: 8 });
  expect(await depth(page)).toBe(7);
  await page.mouse.move(x, y - cell * 1, { steps: 8 });
  await page.mouse.up();
  expect(await depth(page)).toBe(2);
  // hlouběji než na skálu to nejde
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + cell * 13, { steps: 8 });
  await page.mouse.up();
  expect(await depth(page)).toBe(10);
});

test('dokud není vykopáno, vozík se nevysype, a dvojklik nic nepokazí', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '4.3');
  const t = await shown(page);
  const main = page.locator('main.lesson');
  await page.locator('[data-tap="pile0"]').dblclick();
  await expect(main).toHaveAttribute('data-ready', 'true');
  await expect(spade(page)).toHaveCount(1);
  await digTo(page, t.answer[0]);
  await page.locator('[data-tap="pile0"]').dblclick();
  await page.waitForTimeout(400);
  const stick = page.locator('[data-tap="stick0"]');
  if (await stick.count()) await stick.dblclick({ timeout: 1500 }).catch(() => undefined);
  await expect(main).toHaveAttribute('data-seen', 'true');
  await fits(page);
  await expect(page.locator('.sign .eq')).toHaveText(new RegExp(t.n[0] + '.*' + t.n[1] + '.*10.*' + t.answer[0] + '.*' + (t.n[0] + t.n[1])));
});

test('málo, moc a společné dokončení: díra zůstane, kostky se vrátí a úloha přijde znovu', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '4.2');
  await shown(page);
  await next(page);
  const t = await shown(page);
  const main = page.locator('main.lesson');
  const goal = t.answer[0];

  const less = goal === 1 ? 2 : goal - 1;
  const saved = () => page.evaluate(() => JSON.stringify(Object.values(localStorage).map(String).filter((x) => x.includes('pres10')).map((x) => x.match(/"pres10":\{[^}]*\}/)?.[0])));
  await ride(page, t, less);
  await expect(page.locator(goal === 1 ? '.ride.fall' : '.ride.bump')).toBeVisible();
  await shown(page);
  expect(await depth(page)).toBe(less);
  await expect(page.locator('[data-tap="pile0"]')).toHaveAttribute('aria-label', 'Hromádka na vozíku: ' + t.n[1]);
  await expect(page.locator('.road-scene .glow')).toHaveCount(0);

  // netrpělivé klepání do stejné díry pokus nebere
  for (let i = 0; i < 4; i++) await page.locator('[data-tap="pile0"]').click();
  await expect(main).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('.road-scene .glow')).toHaveCount(0);

  await ride(page, t, goal === 1 ? 3 : goal + 1);
  await expect(page.locator('.ride.fall')).toBeVisible();
  await shown(page);
  // napodruhé se správná hloubka rozsvítí
  await expect(page.locator('.road-scene .glow')).toHaveCount(1);
  await fits(page);

  await ride(page, t, less);
  await expect(page.locator('main.lesson.solved')).toBeVisible({ timeout: 9000 });
  expect(await saved()).toContain('pres10');
  await expect(page.locator('.sign .eq')).toContainText(String(t.n[0] + t.n[1]));
  await next(page);
  const rest = await playLesson(page);
  expect(rest.filter((x) => x.n.join() === t.n.join()).length).toBe(1);
  await expect(main).toHaveCount(0);
});

test('hromádka, která nesedí, skočí celá zpátky a jde vybrat jiná', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '4.1');
  await shown(page);
  await next(page);
  const t = await shown(page);
  await expect(page.locator('[data-tap^="pile"]')).toHaveCount(3);
  await answerWrong(page, t);
  await shown(page);
  await expect(page.locator('[data-tap^="pile"]')).toHaveCount(3);
  await answerRight(page, t);
  await expect(page.locator('.sign .eq')).toHaveText(new RegExp(t.n[0] + '.*' + t.answer[0] + '.*10'));
});

test('po dvou nezvládnutých cestách přijde nabídka lehčí lekce', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '4.1');
  await shown(page);
  await next(page);
  for (let i = 0; i < 2; i++) {
    const t = await shown(page);
    // hromádka, která nesedla, podruhé pokus nevezme
    for (const n of t.piles.filter((x) => x !== t.answer[0])) { await ride(page, t, n); await shown(page); await ride(page, t, n); await expect(page.locator('main.lesson')).toHaveAttribute('data-ready', 'true'); }
    await answerRight(page, t);
    await next(page);
  }
  const offer = page.getByRole('dialog', { name: 'Nabídka pomoci' });
  await expect(offer).toBeVisible();
  await offer.getByRole('button', { name: 'Zůstanu tady' }).click();
  await answerRight(page, await shown(page));
});

test('s omezeným pohybem se cesta dohraje taky', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await newPlayer(page);
  await openLesson(page, '4.5');
  await shown(page);
  await next(page);
  const t = await shown(page);
  await answerWrong(page, t);
  await shown(page);
  await answerRight(page, t);
  expect(await page.locator('.ride.pass').evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  await next(page);
  await shown(page);
});

test('rýč jde vzít i za držadlo a po žuchnutí do díry klepnutí zasypává', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '4.2');
  await shown(page);
  await next(page);
  const t = await shown(page);
  const { x, y, cell } = await grip(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + cell * (t.answer[0] + 2), { steps: 8 });
  await page.mouse.up();
  expect(await depth(page)).toBe(t.answer[0] + 2);
  await ride(page, t, t.answer[0] + 2);
  await expect(page.locator('.ride.fall')).toBeVisible();
  await shown(page);
  await expect(page.locator('.pointer.lift')).toHaveCount(1);
  for (let i = 0; i < 3; i++) await page.mouse.click(x, y);
  expect(await depth(page)).toBe(t.answer[0] - 1);
  // klepnutí do hlíny pod rýčem kope i po pádu
  const soil = (await spade(page).boundingBox())!;
  await page.mouse.click(x, soil.y + soil.height - cell);
  expect(await depth(page)).toBe(t.answer[0]);
  await answerRight(page, t);
});

test('druhý prst na díře při sypání rýč nezablokuje', async ({ page }) => {
  await newPlayer(page);
  await openLesson(page, '4.2');
  await shown(page);
  await next(page);
  const t = await shown(page);
  await digTo(page, t.answer[0] + 1);
  // palec drží díru, druhý prst klepne na vozík a teprve potom se palec zvedne
  const finger = (kind: string, id: number) => spade(page).evaluate((e, [k, i]) => {
    const b = e.getBoundingClientRect();
    e.dispatchEvent(new PointerEvent(k as string, { pointerId: i as number, pointerType: 'touch', bubbles: true, clientX: b.x + b.width / 2, clientY: b.y + 20 }));
  }, [kind, id] as const);
  // prst, který systém nezná, nejde zachytit; chybu setPointerCapture tu nehlídáme
  await page.evaluate(() => { Element.prototype.setPointerCapture = () => undefined; });
  await finger('pointerdown', 7);
  await ride(page, t, t.answer[0] + 1);
  await shown(page);
  const { x, y } = await grip(page);
  await page.mouse.click(x, y);
  expect(await depth(page)).toBe(t.answer[0]);
  await answerRight(page, t);
});

test('výzva bez kostek po cestě začne napoprvé ukázkou a hraje se na číselnici', async ({ page }) => {
  await newPlayer(page);
  await openHidden(page, '4.3');
  await expect(page.locator('main.guide')).toBeVisible();
  const t = await shown(page);
  expect(t.input).toBe('pad');
  await answerRight(page, t);
  await page.goto('./#/');
  await openHidden(page, '4.3');
  await shown(page);
  await expect(page.locator('main.guide')).toHaveCount(0);
});

test('kde hlas není, stojí vysvětlení u příkladu', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [] }); });
  await newPlayer(page);
  await openLesson(page, '2.5');
  await shown(page);
  await next(page);
  const t = await shown(page);
  await answerRight(page, t);
  await expect(page.locator('.sign .see')).toContainText(t.n[0] + ' minus ' + t.n[1] + ' je ' + t.answer[0]);
  await fits(page);
});
