import { test, expect } from '@playwright/test';
import { connectDemoServer } from './helpers';

test('keyboard focus enters and returns from dialogs', async ({ page }) => {
  await connectDemoServer(page);
  const trigger = page.getByRole('banner').getByRole('button', { name: 'Add Server' });
  await trigger.focus();
  await trigger.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Server Name')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Control+k');
  const search = dialog.getByRole('combobox', { name: 'Search commands' });
  await expect(search).toBeFocused();
  await search.press('ArrowDown');
  await expect(dialog.getByRole('option', { selected: true })).toContainText('Tools Runner');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('failed tool discovery is visible and retry restores tools', async ({ page }) => {
  const path = '**/api/servers/active/tools';
  await page.route(path, route => route.fulfill({ status: 503, json: { error: 'Temporary failure' } }));
  await connectDemoServer(page);
  await expect(page.getByRole('alert').filter({ hasText: 'Could not load tools' })).toBeVisible();
  await page.unroute(path);
  await page.getByRole('button', { name: 'Retry discovery' }).press('Enter');
  await expect(page.getByRole('button', { name: 'math_calculator' })).toBeVisible();
  await expect(page.getByText('Could not load tools.')).toHaveCount(0);
});
