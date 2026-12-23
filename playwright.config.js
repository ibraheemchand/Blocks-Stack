import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,                 // a test that only sometimes passes is a problem, so never try again
  reporter: 'list',
  use: {
    browserName: 'chromium',
    viewport: { width: 360, height: 640 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    trace: 'off',
    // Only needed on a computer that has its own Chromium. Normally Playwright finds the browser itself.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
});
