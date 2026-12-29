import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e', timeout: 120_000, fullyParallel: true, workers: process.env.CI ? 4 : 2, forbidOnly: !!process.env.CI, retries: 0,
  use: { launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] }, trace: 'retain-on-failure', locale: 'es-ES' },
});
