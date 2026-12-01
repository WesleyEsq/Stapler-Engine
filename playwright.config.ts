import { defineConfig, devices } from '@playwright/test';

const WEBGL_CHROMIUM_ARGS = [
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-webgl',
  '--ignore-gpu-blocklist',
];

export default defineConfig({
  testDir: './games',
  testMatch: '**/e2e/**/*.spec.ts',
  timeout: 30_000,
  expect: {
    timeout: 8_000,
  },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    viewport: { width: 1280, height: 720 },
  },
  projects: [
    {
      name: 'paper-expressions-chromium',
      testDir: './games/paper-expressions/e2e',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: WEBGL_CHROMIUM_ARGS,
        },
      },
    },
  ],
  webServer: {
    command: 'npm --workspace @stapler/paper-expressions run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
