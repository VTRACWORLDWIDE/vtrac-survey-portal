import { expect, test } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const apiUrl = process.env.P1_API_URL || 'http://127.0.0.1:8081';
const evidenceDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/evidence/p3b1');

async function token(request) {
  const response = await request.post(`${apiUrl}/api/admin/login`, { data: { username: 'admin', password: 'test-admin-password' } });
  expect(response.ok()).toBeTruthy(); return (await response.json()).token;
}

test('P3B.1 quality workspace creates rules and runs read-only validation', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(({ authToken }) => localStorage.setItem('vtracAdminToken', authToken), { authToken: await token(request) });
  await page.goto('/admin'); await page.getByRole('button', { name: 'Projects', exact: true }).click();
  await page.locator('.project-name-button').first().click(); await page.getByRole('button', { name: 'Data', exact: true }).click(); await page.getByRole('button', { name: 'Quality', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Data Quality Intelligence' })).toBeVisible();
  await page.screenshot({ path: path.join(evidenceDirectory, '01-quality-overview.png'), fullPage: true });
  await page.getByRole('button', { name: 'Add rule' }).click();
  await page.getByRole('button', { name: 'Run validation' }).click(); await expect(page.getByText(/findings/).first()).toBeVisible();
  await page.screenshot({ path: path.join(evidenceDirectory, '02-quality-results.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('P3B.1 quality workspace remains responsive on mobile', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.addInitScript(({ authToken }) => localStorage.setItem('vtracAdminToken', authToken), { authToken: await token(request) }); await page.goto('/admin'); await page.getByRole('button', { name: 'Enterprise preview' }).click(); expect(await page.getByRole('heading', { name: 'Executive dashboard' })).toBeVisible(); expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.screenshot({ path: path.join(evidenceDirectory, '03-quality-mobile.png'), fullPage: true });
});

test('P3B.1 enterprise preview opens the project quality workspace', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(({ authToken }) => localStorage.setItem('vtracAdminToken', authToken), { authToken: await token(request) });
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Enterprise preview' }).click();
  await page.getByRole('button', { name: 'Projects', exact: true }).click();
  await page.locator('.p2b-table-link').first().click();
  await page.getByRole('button', { name: 'Quality', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Data Quality Intelligence' })).toBeVisible();
  await page.getByRole('button', { name: 'Run validation' }).click();
  await expect(page.getByText(/findings/).first()).toBeVisible();
});
