import { test, expect } from '@playwright/test';
import { connectDemoServer } from './helpers';

test('review a calculator call before allowing it once', async ({ page }) => {
  await connectDemoServer(page);
  await page.getByRole('button', { name: 'AI Chat Sandbox' }).click();
  const input = page.getByPlaceholder(/Ask the AI agent/);
  await input.fill('please calculate 12 multiply 8');
  await input.press('Enter');
  const review = page.getByRole('dialog', { name: 'Review tool call' });
  await expect(review).toContainText('math_calculator', { timeout: 15000 });
  await expect(review.getByRole('button', { name: 'Decline' })).toBeFocused();
  await review.getByRole('button', { name: 'Allow once' }).click();
  await expect(page.getByText(/12 multiply 8 = 96/).first()).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'AI Settings' }).click();
  await page.getByLabel('AI Provider').selectOption('nvidia');
  await expect(page.getByLabel('Model Identifier')).toHaveValue(/^nvidia\//);
});
