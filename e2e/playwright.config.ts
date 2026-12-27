import { defineConfig } from '@playwright/test';

// Runs against an already running stack (docker compose up). Nothing here starts or changes servers or data.
// Set E2E_BASE_URL (default http://localhost:8380) and E2E_PASSWORD (the demo password) in your shell, never in a file.
export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  retries: 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8380',
    trace: 'retain-on-failure',
    ignoreHTTPSErrors: true
  },
  outputDir: 'test-results'
});
