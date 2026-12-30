import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  forbidOnly: !!process.env.CI,
  retries: 0,
  use: { launchOptions: { args: ['--mute-audio'] }, baseURL: 'http://localhost:8125', locale: 'uk', timezoneId: 'Europe/Kyiv', viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', trace: 'retain-on-failure', ...(process.env.CI ? {} : { channel: 'chrome' }) },
  webServer: { command: 'npx vite preview --port 8125 --strictPort', port: 8125, reuseExistingServer: true },
})
