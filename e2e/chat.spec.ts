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

test('chat starters produce editable drafts and respect text direction', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 744 });
  await connectDemoServer(page);
  await page.getByRole('button', { name: 'AI Chat Sandbox' }).click();
  const draft = page.getByRole('textbox', { name: 'Chat message' });
  await page.getByRole('button', { name: /Run a calculation/ }).click();
  await expect(draft).toBeFocused();
  await expect(draft).toHaveValue(/7 multiply 8/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await draft.fill('سلام');
  await expect(draft).toHaveCSS('direction', 'rtl');
  await draft.fill('Hello');
  await expect(draft).toHaveCSS('direction', 'ltr');
  await page.setViewportSize({ width: 820, height: 550 });
  await expect(draft).toBeInViewport();
  await expect(page.getByTitle('Send message')).toBeInViewport();
});
