import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { getPlatformProxy } from 'wrangler';
import server, { type Env } from '../server/index';
import { fits, newPlayer, openLesson, playLesson } from './play';

/** Hra běží ze statického webu, dotazy na účty vyřizuje opravdový server s databází v paměti. */
let proxy: Awaited<ReturnType<typeof getPlatformProxy>>;
let env: Env;
test.beforeAll(async () => {
  proxy = await getPlatformProxy({ persist: false });
  env = { DB: proxy.env.DB as Env['DB'], MAX_ACCOUNTS: 30, CONTACT_EMAIL: 'spravce@example.com' };
  await env.DB!.prepare(await readFile('migrations/0001_accounts.sql', 'utf8')).run();
});
test.afterAll(() => proxy.dispose());

// service worker by dotazy testu schoval
test.use({ serviceWorkers: 'block' });
let online = true;
test.beforeEach(async () => { online = true; env.MAX_ACCOUNTS = 30; await env.DB!.prepare('DELETE FROM accounts').run(); });

async function connect(context: BrowserContext) {
  await context.route('**/api/**', async (route) => {
    if (!online) { await route.abort(); return; }
    const q = route.request();
    const r = await server.fetch(new Request(q.url(), { method: q.method(), headers: await q.allHeaders(), body: q.postData() }), env, { waitUntil: () => {} });
    await route.fulfill({ status: r.status, contentType: 'application/json', body: await r.text() });
  });
}

/** Další zařízení se stejným displejem a prázdným úložištěm. */
async function device(browser: Browser, page: Page): Promise<Page> {
  const context = await browser.newContext({ viewport: page.viewportSize(), serviceWorkers: 'block' });
  await connect(context);
  return context.newPage();
}

async function fill(page: Page, name: string, pin: string) {
  await page.getByLabel('Přezdívka').fill(name);
  await page.getByLabel('PIN').fill(pin);
}
async function signUp(page: Page, name: string, pin = '1234') {
  await page.goto('./');
  await fill(page, name, pin);
  await page.getByRole('button', { name: 'Do města' }).click();
}
async function signIn(page: Page, name: string, pin = '1234') {
  await page.goto('./');
  await page.getByRole('button', { name: 'Už mám účet' }).click();
  await fill(page, name, pin);
  await page.getByRole('button', { name: 'Přihlásit se' }).click();
}
async function parent(page: Page, name: string) {
  await page.goto('./#/rodic');
  await page.getByRole('button', { name: 'Podržte tři sekundy' }).hover();
  await page.mouse.down();
  await expect(page.getByRole('heading', { name: 'Pro rodiče: ' + name })).toBeVisible({ timeout: 6000 });
  await page.mouse.up();
}
const inTown = (page: Page) => expect(page.getByRole('heading', { name: 'Kostkov' })).toBeVisible();
const lessons = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('kostkov.v1')!).profiles.map((p: { lessons: object }) => p.lessons));
const inAccount = async () => {
  const row = await env.DB!.prepare('SELECT profile FROM accounts').first<{ profile: string }>();
  return row && JSON.parse(row.profile).lessons;
};

test('postup jde s dítětem na druhé zařízení a zpátky', async ({ page, context, browser }) => {
  await connect(context);
  await signUp(page, 'Štěpán', '0420');
  await inTown(page);
  await openLesson(page, '7.2');
  await playLesson(page);
  await expect.poll(inAccount, { timeout: 15000 }).toEqual({ '7.2': 1 });

  const other = await device(browser, page);
  await signIn(other, 'stepan', '0420');
  await inTown(other);
  expect(await lessons(other)).toEqual([{ '7.2': 1 }]);
  await openLesson(other, '6.3');
  await playLesson(other);
  await expect.poll(inAccount, { timeout: 15000 }).toEqual({ '7.2': 1, '6.3': 1 });

  await page.reload();
  await expect.poll(() => lessons(page)).toEqual([{ '7.2': 1, '6.3': 1 }]);
  await other.context().close();
});

test('otevřená hra na druhém zařízení nový postup sama ukáže', async ({ page, context, browser }) => {
  await connect(context);
  await signUp(page, 'Táta');
  await inTown(page);
  await expect(page.locator('.version')).toHaveText(/^verze \d+$/);
  const other = await device(browser, page);
  await signIn(other, 'tata');
  await inTown(other);
  await other.goto('./#/kapitola/1');
  await expect(other.locator('[data-lesson="1.1"]')).not.toHaveClass(/built/);
  await openLesson(page, '1.1');
  await playLesson(page);
  await expect.poll(inAccount, { timeout: 15000 }).toEqual({ '1.1': 1 });
  await expect(other.locator('[data-lesson="1.1"]')).toHaveClass(/built/, { timeout: 30000 });
  await other.context().close();
});

test('obsazená přezdívka, špatný PIN i překlep poradí, co dál', async ({ page, context, browser }) => {
  await connect(context);
  await signUp(page, 'Kuba');
  await inTown(page);
  const other = await device(browser, page);
  await signUp(other, 'KUBA', '9999');
  await expect(other.getByRole('alert')).toContainText('už někdo má');
  await fits(other, true);
  await other.getByRole('button', { name: 'Přihlásit se' }).click();
  await expect(other.getByRole('alert')).toContainText('PIN nesedí');
  await signIn(other, 'Kubaa');
  await expect(other.getByRole('alert')).toContainText('Takový účet tu není');
  await fits(other, true);
  await fill(other, 'Kuba', '1234');
  await other.getByRole('button', { name: 'Přihlásit se' }).click();
  await inTown(other);
  await other.context().close();
});

test('když je plno, hra dá kontakt a pustí hrát bez účtu', async ({ page, context }) => {
  await connect(context);
  env.MAX_ACCOUNTS = 0;
  await signUp(page, 'Kuba');
  await expect(page.getByRole('alert')).toContainText('Účtů je teď plno');
  await expect(page.getByRole('alert').getByRole('link')).toHaveAttribute('href', /^mailto:spravce@example\.com\?subject=/);
  await fits(page, true);
  await page.getByRole('button', { name: 'Hrát jen tady' }).click();
  await inTown(page);
});

test('dosavadní stavitelé z obou zařízení se spojí do jednoho účtu', async ({ page, context, browser }) => {
  await connect(context);
  await newPlayer(page, 'Věra');
  await openLesson(page, '7.2');
  await playLesson(page);
  await parent(page, 'Věra');
  await page.getByLabel('PIN').fill('1234');
  await page.getByRole('button', { name: 'Vytvořit účet' }).click();
  await expect(page.getByRole('status')).toContainText('Účet je hotový');
  await expect(page.getByText('Postup je uložený v účtu Věra')).toBeVisible();

  const other = await device(browser, page);
  await newPlayer(other, 'Věra');
  await openLesson(other, '6.3');
  await playLesson(other);
  await parent(other, 'Věra');
  await other.getByLabel('PIN').fill('1234');
  await other.getByRole('button', { name: 'Vytvořit účet' }).click();
  await expect(other.getByRole('alert')).toContainText('už někdo má');
  await other.getByRole('button', { name: 'Přihlásit se' }).click();
  await expect(other.getByRole('status')).toContainText('spojil s účtem');
  expect(await lessons(other)).toEqual([{ '6.3': 1, '7.2': 1 }]);
  await expect.poll(inAccount, { timeout: 15000 }).toEqual({ '6.3': 1, '7.2': 1 });
  await other.context().close();
});

test('bez internetu se hraje dál a postup se uloží, až internet je', async ({ page, context }) => {
  await connect(context);
  online = false;
  await signUp(page, 'Kuba');
  await expect(page.getByRole('alert')).toContainText('nejde připojit');
  online = true;
  await page.getByRole('button', { name: 'Do města' }).click();
  await inTown(page);

  online = false;
  await openLesson(page, '7.2');
  await playLesson(page);
  expect(await inAccount()).toEqual({});
  await parent(page, 'Kuba');
  await expect(page.getByText('teprve uloží')).toBeVisible();
  // neuložený postup se odebráním stavitele neztratí
  await page.getByRole('button', { name: 'Smazat: Kuba' }).click();
  await page.getByRole('button', { name: 'Odebrat odsud' }).click();
  await expect(page.getByRole('alert')).toContainText('nejde připojit');

  online = true;
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await expect.poll(inAccount, { timeout: 15000 }).toEqual({ '7.2': 1 });
});

test('odebrání ze zařízení účet nechá, smazání účtu ho zruší', async ({ page, context }) => {
  await connect(context);
  await signUp(page, 'Kuba');
  await inTown(page);
  await parent(page, 'Kuba');
  await page.getByLabel('Nový PIN').fill('5555');
  await page.getByRole('button', { name: 'Změnit PIN' }).click();
  await expect(page.getByRole('status')).toContainText('Nový PIN platí');
  await page.getByRole('button', { name: 'Smazat: Kuba' }).click();
  await page.getByRole('button', { name: 'Odebrat odsud' }).click();
  await expect(page.getByRole('heading', { name: 'Kdo' })).toBeVisible();
  expect(await lessons(page)).toEqual([]);

  await signIn(page, 'Kuba', '5555');
  await inTown(page);
  await parent(page, 'Kuba');
  await page.getByRole('button', { name: 'Smazat: Kuba' }).click();
  await page.getByRole('button', { name: 'Smazat celý účet' }).click();
  await expect(page.getByRole('heading', { name: 'Kdo' })).toBeVisible();
  expect(await inAccount()).toBeNull();
});
