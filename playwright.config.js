// E2E: frontend (Next.js build thật) + backend + PostgreSQL TEST, cổng riêng để không đụng bản dev (3000/4000).
import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');

const FE_PORT = 3100;
const BE_PORT = 4100;
const dbUrl = process.env.DATABASE_URL_TEST;
if (!dbUrl || !new URL(dbUrl).pathname.endsWith('_test')) {
  throw new Error('E2E cần DATABASE_URL_TEST trỏ tới database có tên kết thúc bằng _test');
}

export default defineConfig({
  testDir: 'e2e',
  // Các test dùng chung 1 DB → chạy tuần tự cho ổn định.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  globalSetup: './e2e/global-setup.js',
  use: {
    baseURL: `http://localhost:${FE_PORT}`,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: 'node backend/src/server.js',
      url: `http://localhost:${BE_PORT}/api/health`,
      env: {
        DATABASE_URL: dbUrl,
        PORT: String(BE_PORT),
        JWT_SECRET: process.env.JWT_SECRET || 'e2e-secret',
        NODE_ENV: 'test',
      },
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: `npx next build && npx next start -p ${FE_PORT}`,
      cwd: 'frontend',
      url: `http://localhost:${FE_PORT}/login`,
      env: { BACKEND_URL: `http://localhost:${BE_PORT}`, NEXT_DIST_DIR: '.next-e2e' },
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
