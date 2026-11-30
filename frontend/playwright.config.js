import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: process.env.P1_APP_URL || 'http://127.0.0.1:5175',
    trace: 'retain-on-failure'
  },
  reporter: [['list']]
});
