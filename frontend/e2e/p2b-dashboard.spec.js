import { expect, test } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/evidence/p2b/screenshots');
const apiUrl = process.env.P1_API_URL || 'http://127.0.0.1:8082';

async function token(request) {
  const response = await request.post(`${apiUrl}/api/admin/login`, { data: { username: 'admin', password: 'test-admin-password' } });
  expect(response.ok()).toBeTruthy();
  return (await response.json()).token;
}

async function openPreview(page, authToken) {
  await page.addInitScript(({ authToken: nextToken }) => localStorage.setItem('vtracAdminToken', nextToken), { authToken });
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Enterprise preview' }).click();
  await expect(page.locator('.admin-console')).toHaveAttribute('data-ui-mode', 'enterprise');
}

test('P2B enterprise dashboard and project workspace are functional', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const authToken = await token(request);
  await openPreview(page, authToken);
  await expect(page.getByRole('heading', { name: 'Executive dashboard' })).toBeVisible();
  await page.screenshot({ path: path.join(root, '01-executive-dashboard.png'), fullPage: true });

  await page.getByRole('button', { name: 'Projects', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Projects directory' })).toBeVisible();
  await page.screenshot({ path: path.join(root, '02-projects-directory.png'), fullPage: true });

  await page.locator('.p2b-filter-pills button').filter({ hasText: 'all' }).click();
  const projectLink = page.locator('.p2b-table-link').first();
  await expect(projectLink).toBeVisible();
  await projectLink.click();
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Analytics', exact: true })).toBeVisible();
  await page.screenshot({ path: path.join(root, '03-project-overview.png'), fullPage: true });
  await page.getByRole('button', { name: 'Analytics', exact: true }).click();
  await expect(page.locator('.p2b-project-tabs button.active')).toHaveText('Analytics');
  await page.screenshot({ path: path.join(root, '04-project-analytics.png'), fullPage: true });
  await page.getByRole('button', { name: 'Responses', exact: true }).click();
  await expect(page.getByText('Response coverage')).toBeVisible();
  await page.screenshot({ path: path.join(root, '05-project-responses.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('P2B remains responsive on mobile', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPreview(page, await token(request));
  await expect(page.getByRole('heading', { name: 'Executive dashboard' })).toBeVisible();
  await page.screenshot({ path: path.join(root, '06-mobile-dashboard.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});
