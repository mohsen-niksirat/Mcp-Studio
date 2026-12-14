import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the real stack: the Express backend on :4999
 * and the Vite dev server (which proxies /api and /ws to it) on :5173.
 * Playwright starts both and waits for their readiness URLs before running.
 */
const production = process.env.MCP_E2E_PRODUCTION === '1';
const isCI = !!process.env.CI;
// The backend persists servers under os.homedir(). Never share a developer profile.
const testHome = join(tmpdir(), 'mcp-studio-e2e-' + randomUUID());

export default defineConfig({
  testDir: '.',
  /**
   * The backend holds ONE global active-server state, so tests must run one
   * at a time; every spec (re-)establishes its own precondition instead.
   */
  fullyParallel: false,
  workers: 1,
  // Firefox (software renderer on Windows) needs ~15s for the first dev-server
  // page load and ~1s per action; 30s is too tight for the full flow. On
  // machines without GPU acceleration firefox can also hang sporadically under
  // a full-suite load (see e2e/README.md); CI only runs chromium.
  timeout: 90_000,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: production ? 'http://127.0.0.1:14998' : 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: isCI
    ? [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }]
    : [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
        // On Windows, Firefox cold start and navigation alone consumed 53s in a retained trace.
        { name: 'firefox', timeout: process.platform === 'win32' ? 180_000 : 90_000, use: { ...devices['Desktop Firefox'] } },
        { name: 'webkit', use: { ...devices['Desktop Safari'] } }
      ],
  webServer: production ? {
    command: 'node server/dist/index.js',
    cwd: join(__dirname, '..'),
    env: { HOME: testHome, USERPROFILE: testHome, PORT: '14998' },
    url: 'http://127.0.0.1:14998/api/servers',
    reuseExistingServer: false,
    timeout: 120_000
  } : [
    {
      command: 'pnpm --filter mcp-studio-server dev',
      env: { HOME: testHome, USERPROFILE: testHome },
      url: 'http://localhost:4999/api/servers',
      reuseExistingServer: false,
      timeout: 120_000
    },
    {
      command: 'pnpm --filter mcp-studio-client dev',
      url: 'http://localhost:5173',
      reuseExistingServer: false,
      timeout: 120_000
    }
  ]
});
