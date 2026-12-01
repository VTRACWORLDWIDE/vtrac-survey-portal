import { expect, test } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const apiUrl = process.env.P1_API_URL || 'http://127.0.0.1:8081';
const evidenceDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/evidence/p3b2');

async function login(page) {
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Login' }).first().click();
  await page.getByLabel('Username').fill('admin');
  await page.getByLabel('Password').fill('test-admin-password');
  await page.getByRole('button', { name: 'Login', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: 'Platform Super Admin' })).toBeVisible();
}

async function openProjectData(page, section) {
  await page.getByRole('button', { name: 'Projects', exact: true }).click();
  await page.getByRole('button', { name: 'Pilot Survey', exact: true }).last().click();
  await page.getByRole('button', { name: 'Data', exact: true }).click();
  await page.getByRole('button', { name: section, exact: true }).click();
}

test('authenticated standardisation workflow, preview, publication, reversal and exports', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page);
  await expect(page.getByRole('button', { name: 'Enterprise preview' })).toBeVisible();
  await page.getByRole('button', { name: 'Enterprise preview' }).click();
  await expect(page.getByRole('button', { name: 'Use legacy UI' })).toBeVisible();
  await page.getByRole('button', { name: 'Use legacy UI' }).click();

  await openProjectData(page, 'Standardisation');
  const workspace = page.locator('.quality-intelligence-workspace');
  await expect(workspace.getByText('Original to standardised categories')).toBeVisible();
  await workspace.getByRole('combobox').first().selectOption({ index: 1 });
  await workspace.getByRole('button', { name: 'Inspect values' }).click();
  await expect(workspace.getByText(/responses/).first()).toBeVisible();
  await expect(workspace.getByText(/similar spelling|format/).first()).toBeVisible();
  await page.screenshot({ path: path.join(evidenceDirectory, 'task-a-standardisation-authenticated.png'), fullPage: true });

  await workspace.getByRole('button', { name: 'Create mapping draft' }).click();
  const variant = workspace.locator('tbody tr').filter({ hasText: '18 - 25' }).first();
  if (await variant.count()) {
    await variant.locator('input[type="checkbox"]').check();
    await workspace.getByLabel('Standard analytical label').fill('18-25');
    await workspace.getByRole('button', { name: 'Save confirmed values' }).click();
    await expect(workspace.getByText(/values saved and confirmed/)).toBeVisible();
    await workspace.getByRole('button', { name: 'Publish revision' }).click();
    await expect(workspace.getByText('Mapping published. Original responses remain unchanged.')).toBeVisible();
    await workspace.getByRole('button', { name: 'Preview' }).click();
    await expect(workspace.getByText(/Published revision/)).toBeVisible();
    page.once('dialog', (dialog) => dialog.accept());
    await workspace.getByRole('button', { name: 'Reverse' }).click();
    await expect(workspace.getByText('Mapping reversed. Original analytics are active again.')).toBeVisible();
  }

  await openProjectData(page, 'Reports');
  const studio = page.locator('.analytics-studio:visible').last();
  await studio.getByLabel('Analytical mode').selectOption('standardised');
  await expect(studio.getByText(/Published mappings only/)).toBeVisible();
  await studio.getByLabel('Chart type').selectOption('bar');
  await studio.getByRole('button', { name: 'Run analysis' }).click();
  await expect(studio.getByText(/eligible respondents/).first()).toBeVisible();
  const csv = page.waitForEvent('download');
  await studio.getByRole('button', { name: 'Download CSV' }).click();
  expect((await csv).suggestedFilename()).toContain('.csv');
  const xlsx = page.waitForEvent('download');
  await studio.getByRole('button', { name: 'Download Excel' }).click();
  expect((await xlsx).suggestedFilename()).toContain('.xlsx');
});

test('unauthenticated standardisation API remains protected', async ({ request }) => {
  const response = await request.get(`${apiUrl}/api/projects/1/standardisation/questions`);
  expect(response.status()).toBe(401);
  expect(await response.json()).toEqual({ error: 'Staff login required.' });
});
