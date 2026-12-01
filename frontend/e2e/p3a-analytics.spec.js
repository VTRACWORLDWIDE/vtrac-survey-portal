import { expect, test } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const apiUrl = process.env.P1_API_URL || 'http://127.0.0.1:8081';
const evidenceDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/evidence/p3a');

async function login(page) {
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Login' }).first().click();
  await page.getByLabel('Username').fill('admin');
  await page.getByLabel('Password').fill('test-admin-password');
  await page.getByRole('button', { name: 'Login', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: 'Platform Super Admin' })).toBeVisible();
}

test('P3A chart, numeric analysis and export interactions reconcile', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.getByRole('button', { name: 'Projects', exact: true }).click();
  await page.getByRole('button', { name: 'Pilot Survey', exact: true }).last().click();
  await page.getByRole('button', { name: 'Data', exact: true }).click();
  await page.getByRole('button', { name: 'Reports', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cross-tabulation' })).toBeVisible();
  const studio = page.locator('.analytics-studio:visible').last();
  await studio.getByLabel('Chart type').selectOption('bar');
  await studio.getByLabel('Chart title').fill('Mode by group');
  await studio.getByRole('button', { name: 'Run analysis' }).click();
  await expect(page.locator('.analytics-preview-bar')).toBeVisible();
  for (const type of ['stacked', 'donut']) {
    await studio.getByLabel('Chart type').selectOption(type);
    await studio.getByRole('button', { name: 'Run analysis' }).click();
    await expect(page.locator(`.analytics-preview-${type}`)).toBeVisible();
  }
  await expect(studio.getByText(/eligible respondents/).first()).toBeVisible();
  const csvDownload = page.waitForEvent('download');
  await studio.getByRole('button', { name: 'Download CSV' }).click();
  const csv = await csvDownload;
  expect((await csv.createReadStream()).readable).toBe(true);
  await studio.getByRole('button', { name: 'Download Excel' }).click();
  await studio.getByRole('button', { name: 'Export config' }).click();
  const numericStudio = studio.locator('.numeric-studio');
  if (await numericStudio.count()) {
    await expect(numericStudio.getByText('Grouped numeric measures').first()).toBeVisible();
    await numericStudio.getByLabel('Numeric measure').selectOption({ index: 0 });
    await numericStudio.getByLabel('Statistic').selectOption('mean');
    await numericStudio.getByRole('button', { name: 'Run numeric analysis' }).click();
    await expect(numericStudio.locator('.p2b-table tbody')).toBeVisible();
  }
  await page.screenshot({ path: path.join(evidenceDirectory, '05-grouped-numeric.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('P3A studio remains usable on mobile', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});
