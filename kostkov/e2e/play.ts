import { expect, type Page } from '@playwright/test';

export interface Shown { mode: string; level: number; input: string; n: number[]; answer: number[]; free: boolean; /** hromádky na výběr u cesty s dírou */ piles: number[] }

export async function newPlayer(page: Page, name = 'Testík') {
  await page.goto('./');
  await page.getByLabel('Přezdívka').fill(name);
  await page.getByRole('button', { name: 'Do města' }).click();
  await expect(page.getByRole('heading', { name: 'Kostkov' })).toBeVisible();
}

export async function openLesson(page: Page, id: string) {
  await page.locator('.district').nth(Number(id.split('.')[0]) - 1).click();
  await page.locator('[data-lesson="' + id + '"]').click();
  await expect(page.locator('main.lesson')).toBeVisible();
}

/** Výzva bez kostek, i když ji hra ještě nenabídla. */
export async function openHidden(page: Page, id: string) {
  await page.goto('./#/lekce/' + id + '/bez-kostek');
  await expect(page.locator('main.lesson')).toBeVisible();
}

/** Úloha, na kterou jde odpovědět, nebo úvodní hraní (free). Ukázku lekce přeskočí a ukázku úlohy si pustí. */
export async function shown(page: Page): Promise<Shown> {
  const main = page.locator('main.lesson');
  await expect(main).toBeVisible();
  if (await page.locator('main.guide').count()) await page.locator('.guide .skip').click();
  await expect(page.locator('main.lesson[data-ready="true"], main.lesson[data-wait="true"]')).toBeVisible();
  if (await main.getAttribute('data-wait') === 'true') await page.locator('.dock .start').click();
  await expect(main).toHaveAttribute('data-ready', 'true');
  const d = await main.evaluate((e) => ({ ...(e as HTMLElement).dataset }));
  const nums = (s?: string) => (s ?? '').split(',').map(Number);
  return { mode: d.mode!, level: Number(d.level), input: d.input!, n: nums(d.n), answer: nums(d.answer), free: d.free === 'true', piles: d.piles ? nums(d.piles) : [] };
}

const tap = async (page: Page, id: string, times: number) => {
  for (let i = 0; i < times; i++) await page.locator('[data-tap="' + id + '"]').click();
};

async function slide(page: Page, to: number, row = false) {
  const knob = page.locator('[data-knob]');
  await knob.focus();
  const kind = await knob.getAttribute('data-knob');
  const now = Number(await knob.getAttribute('aria-valuenow'));
  const [more, less] = kind === 'knifeH' || kind === 'corner' ? ['ArrowDown', 'ArrowUp'] : ['ArrowRight', 'ArrowLeft'];
  if (row) { for (let i = 1; i < to; i++) await page.keyboard.press('ArrowRight'); return; }
  for (let i = 0; i < Math.abs(to - now); i++) await page.keyboard.press(to > now ? more : less);
}

/** Postaví na ploše danou hodnotu. */
async function build(page: Page, t: Shown, goal: number[]) {
  if (t.mode === 'read') { await tap(page, 'add10', Math.floor(goal[0] / 10)); await tap(page, 'add', goal[0] % 10); return; }
  if (t.mode === 'grid') { await slide(page, goal[0]); await slide(page, goal[1], true); return; }
  if (await page.locator('[data-knob]').count()) await slide(page, goal[0]);
  else await tap(page, 'add', goal[0]);
}

async function type(page: Page, values: number[]) {
  for (let i = 0; i < values.length; i++) {
    if (values.length > 1) await page.locator('.eq button.cell').nth(i).click();
    for (const d of String(values[i])) await page.locator('.pad').getByRole('button', { name: d, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Potvrdit' }).click();
}

/** Cesta s dírami: vykope danou hloubku. */
export async function digTo(page: Page, depth: number) {
  const spade = page.locator('[data-knob="spade"]');
  await spade.focus();
  const now = Number(await spade.getAttribute('aria-valuenow'));
  for (let i = 0; i < Math.abs(depth - now); i++) await page.keyboard.press(depth > now ? 'ArrowDown' : 'ArrowUp');
  await expect(spade).toHaveAttribute('aria-valuenow', String(depth));
}

/** Vykope (nebo vybere hromádku) a sype, dokud mají kostky kam jít. Pak už zvířátko jede samo. */
export async function ride(page: Page, t: Shown, answer: number) {
  if (t.piles.length) { await page.locator('[data-tap="pile' + t.piles.indexOf(answer) + '"]').click(); return; }
  await digTo(page, answer);
  const main = page.locator('main.lesson');
  await page.locator('[data-tap^="pile"]').first().click();
  for (let i = 0; i < 5 && await main.getAttribute('data-ready') === 'true'; i++) {
    const cube = page.locator('[data-tap^="stick"], [data-tap^="pile"]').first();
    if (!(await cube.count())) break;
    await cube.click();
  }
}

export async function answerRight(page: Page, t: Shown) {
  if (t.input === 'road') await ride(page, t, t.answer[0]);
  else if (t.input === 'choice') { await page.locator('.choices button').nth(t.answer[0]).click(); }
  else if (t.input === 'pad') await type(page, t.answer);
  else if (t.mode === 'ways') { for (let i = 1; i < t.n[0]; i++) await slide(page, i); }
  else if (t.mode === 'equalize') {
    const [, size, at, now] = t.n;
    await tap(page, (now < size ? '+' : '-') + at, Math.abs(size - now));
    await page.getByRole('button', { name: 'Hotovo' }).click();
  } else {
    await build(page, t, t.answer);
    await page.getByRole('button', { name: 'Hotovo' }).click();
  }
  await expect(page.locator('main.lesson.right')).toBeVisible();
}

/** Schválně špatně: o jednu vedle, na cestě jiná hromádka. */
export async function answerWrong(page: Page, t: Shown) {
  if (t.input === 'road') { await ride(page, t, t.piles.length ? t.piles.find((n) => n !== t.answer[0])! : t.answer[0] < 10 ? t.answer[0] + 1 : 9); return; }
  await type(page, t.answer.map((a) => a + 1));
}

/** Dál. Úvodní hraní jde i přeskočit. */
export const next = (page: Page) => page.locator('.dock .go, button.pass').click();

/** Odehraje celou lekci bez chyby a vrátí, co v ní bylo. */
export async function playLesson(page: Page, onTask?: (t: Shown, i: number) => Promise<void>): Promise<Shown[]> {
  const all: Shown[] = [];
  for (let i = 0; i < 20; i++) {
    const t = await shown(page);
    all.push(t);
    await onTask?.(t, i);
    if (!t.free) await answerRight(page, t);
    await next(page);
    const over = await page.locator('main.done').or(page.locator('main.lesson.ask, main.guide')).first().evaluate((e) => e.classList.contains('done'));
    if (over) return all;
  }
  throw new Error('Lekce neskončila');
}

/** Nic z obrazovky nesmí přetéct a na všechno se dá trefit prstem. Nabídky se na telefonu smějí posouvat (scroll). Plocha se po hlášce usadí až dalším snímkem, proto se chvilku čeká. */
export const fits = (page: Page, scroll = false) => expect(() => fitsNow(page, scroll)).toPass({ timeout: 2000 });

async function fitsNow(page: Page, scroll: boolean) {
  const r = await page.evaluate(() => {
    const small: string[] = [];
    for (const e of document.querySelectorAll('button, [data-tap], [data-knob], [data-food]')) {
      if (e.closest('.eq')) continue;
      const b = e.getBoundingClientRect();
      if (Math.min(b.width, b.height) < 55.5) small.push((e.getAttribute('aria-label') ?? e.textContent) + ' ' + Math.round(b.width) + '×' + Math.round(b.height));
    }
    const el = document.scrollingElement!;
    // telefon stránku, která přetekla, sám oddálí a innerWidth s ní naroste
    const width = document.documentElement.clientWidth;
    // příklad na displeji, postup u kostek ve svém rámečku
    const eqOut = [...document.querySelectorAll('.eq')].some((e) => {
      const b = e.getBoundingClientRect();
      const room = e.closest('.cubes')?.getBoundingClientRect() ?? { left: 0, right: width };
      return b.width > 0 && (b.right > room.right + 1 || b.left < room.left - 1);
    });
    return { small, over: el.scrollHeight - innerHeight, wide: el.scrollWidth - width, eqOut };
  });
  const phone = Math.min(page.viewportSize()!.width, page.viewportSize()!.height) < 600;
  expect({ ...r, over: scroll && phone ? 0 : r.over }).toEqual({ small: [], over: 0, wide: 0, eqOut: false });
}
