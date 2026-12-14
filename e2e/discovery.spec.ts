import { test, expect } from '@playwright/test';
import { connectDemoServer } from './helpers';

test('registry previews metadata without registering a server', async ({ page }) => {
  await page.route('https://registry.modelcontextprotocol.io/**', route => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': '*' },
    json: { servers: [{ server: { name: 'example.org/search', version: '1',
      remotes: [{ type: 'streamable-http', url: 'https://example.org/mcp' }] } }] }
  }));
  await connectDemoServer(page);
  await page.getByRole('banner').getByRole('button', { name: 'Add Server' }).click();
  await page.getByRole('button', { name: 'Registry', exact: true }).click();
  await page.getByLabel('Registry query').fill('search');
  await page.getByRole('button', { name: 'Search registry' }).click();
  await page.getByRole('button', { name: 'Review streamable-http' }).click();
  await expect(page.getByLabel('Endpoint URL')).toHaveValue('https://example.org/mcp');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('banner').locator('option').filter({ hasText: 'example.org/search' })).toHaveCount(0);
});

test('app preview requires a click, initializes and can be closed', async ({ page }) => {
  const item = { name: 'Example app', uri: 'ui://test/app', mimeType: 'text/html;profile=mcp-app' };
  const text = `<script>
    window.addEventListener('message', ({data}) => {
      if (data.id === 1 && data.result?.hostCapabilities) {
        parent.postMessage({jsonrpc:'2.0', method:'ui/notifications/initialized'}, '*');
      }
    });
    parent.postMessage({jsonrpc:'2.0', method:'ui/initialize', id:1, params:{protocolVersion:'2026-01-26'}}, '*');
  </script>`;
  await page.route('**/api/servers/active/resources', r => r.fulfill({ json: { resources: [item], templates: [] } }));
  await page.route('**/api/servers/active/resources/read', r => r.fulfill({ json: { contents: [{ ...item, text }] } }));
  await connectDemoServer(page);
  await page.getByRole('button', { name: /^Resources/ }).first().click();
  await page.getByRole('button', { name: /Example app/ }).click();
  const preview = page.getByTitle('MCP App preview');
  await expect(preview).toHaveCount(0);
  await page.getByRole('button', { name: 'Run isolated preview' }).click();
  await expect(page.getByText('App initialized', { exact: true })).toBeVisible({ timeout: 15000 });
  await expect(preview).toHaveAttribute('sandbox', 'allow-scripts');
  await page.getByRole('button', { name: 'Close preview' }).click();
  await expect(preview).toHaveCount(0);
});
