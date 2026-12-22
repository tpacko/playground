import { defineConfig } from '@playwright/test';

const tablet = { viewport: { width: 1180, height: 820 }, hasTouch: true };

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  fullyParallel: true,
  workers: 4,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4181/', locale: 'cs-CZ' },
  projects: [
    { name: 'tablet', use: { browserName: 'chromium', ...tablet } },
    { name: 'pocitac', use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } },
    { name: 'telefon', use: { browserName: 'chromium', viewport: { width: 393, height: 727 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
    { name: 'telefon-sirka', use: { browserName: 'chromium', viewport: { width: 785, height: 340 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
    // tažení počítá se zvětšením plochy, které je na telefonu jiné než na tabletu
    { name: 'safari-telefon', grep: /táhnout|tažení/, use: { browserName: 'webkit', viewport: { width: 393, height: 727 }, hasTouch: true, isMobile: true } },
    { name: 'safari-telefon-sirka', grep: /táhnout|tažení/, use: { browserName: 'webkit', viewport: { width: 785, height: 340 }, hasTouch: true, isMobile: true } },
    { name: 'safari', use: { browserName: 'webkit', ...tablet } },
  ],
  webServer: { command: 'npm run build && npx vite preview --port 4181 --strictPort', url: 'http://localhost:4181/', reuseExistingServer: false, timeout: 120_000 },
});
