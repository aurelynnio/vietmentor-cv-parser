import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3100';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'list',
  timeout: 60_000,
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'npm run dev',
      cwd: '../backend',
      url: 'http://127.0.0.1:3101/health',
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        API_PORT: '3101',
        FRONTEND_URLS: baseURL,
        GROQ_API_KEY: '',
        GROQ_MODEL: 'openai/gpt-oss-120b',
        LLM_TIMEOUT_MS: '15000',
      },
    },
    {
      command: 'npx next dev --hostname 127.0.0.1 --port 3100',
      cwd: '.',
      url: baseURL,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        CV_STUDIO_NEXT_DIST_DIR: '.next-playwright',
        NEXT_PUBLIC_API_URL: 'http://127.0.0.1:3101',
      },
    },
  ],
});
