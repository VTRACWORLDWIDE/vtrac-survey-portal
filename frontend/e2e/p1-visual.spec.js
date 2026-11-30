import { expect, test } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const evidenceDirectory = path.resolve(currentDirectory, '../../docs/evidence/p1/screenshots');
const apiUrl = process.env.P1_API_URL || 'http://127.0.0.1:8082';

async function adminToken(request) {
  const response = await request.post(`${apiUrl}/api/admin/login`, {
    data: { username: 'admin', password: 'test-admin-password' }
  });
  expect(response.ok()).toBeTruthy();
  return (await response.json()).token;
}

async function openAdmin(page, token, enterprise = false) {
  await page.addInitScript(({ authToken, preview }) => {
    localStorage.setItem('vtracAdminToken', authToken);
    if (preview) localStorage.setItem('surveyosEnterprisePreview', 'enabled');
    else localStorage.removeItem('surveyosEnterprisePreview');
  }, { authToken: token, preview: enterprise });
  await page.goto('/admin');
  await expect(page.locator('.admin-console')).toBeVisible();
}

async function screenshot(page, name, fullPage = true) {
  await page.screenshot({ path: path.join(evidenceDirectory, `${name}.png`), fullPage });
}

async function clickNavigation(page, label) {
  const target = page.getByRole('button', { name: label, exact: true }).first();
  if (await target.isVisible().catch(() => false)) {
    await target.click();
    await page.waitForTimeout(150);
    return true;
  }
  return false;
}

test('legacy and enterprise administrative regression gallery', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const token = await adminToken(request);

  await openAdmin(page, token, false);
  await expect(page.locator('.admin-console')).toHaveAttribute('data-ui-mode', 'legacy');
  await screenshot(page, '01-legacy-administration');

  await page.getByRole('button', { name: 'Enterprise preview' }).click();
  await expect(page.locator('.admin-console')).toHaveAttribute('data-ui-mode', 'enterprise');
  await screenshot(page, '02-application-header', false);
  await screenshot(page, '03-expanded-sidebar');
  await screenshot(page, '04-executive-dashboard');

  await clickNavigation(page, 'Projects');
  await screenshot(page, '05-projects-directory');

  await clickNavigation(page, 'Pilot Survey');
  await screenshot(page, '06-project-overview');

  await clickNavigation(page, 'Survey Form');
  await screenshot(page, '07-survey-form-builder');
  await clickNavigation(page, 'Response Table');
  await screenshot(page, '08-response-table');
  await clickNavigation(page, 'Reports and Analytics');
  await screenshot(page, '09-reports-page');

  for (const [label, name] of [
    ['Organisation Context', '10-organisation-management'],
    ['Users & RBAC', '11-users-rbac'],
    ['Clients', '12-clients'],
    ['Vendors', '13-vendors']
  ]) {
    await clickNavigation(page, label);
    await screenshot(page, name);
  }

  await clickNavigation(page, 'Projects');
  await clickNavigation(page, 'Pilot Survey');
  await clickNavigation(page, 'Project Settings');
  await screenshot(page, '14-project-settings');

  const collapse = page.getByRole('button', { name: 'Collapse menu' });
  if (await collapse.isVisible().catch(() => false)) await collapse.click();
  await screenshot(page, '15-collapsed-sidebar');

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('responsive enterprise shell and public survey isolation', async ({ page, request }) => {
  const token = await adminToken(request);
  await page.setViewportSize({ width: 768, height: 1024 });
  await openAdmin(page, token, true);
  await screenshot(page, '16-tablet-administration');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await screenshot(page, '17-mobile-administration');

  await page.goto('/p/pilot-survey');
  await expect(page.locator('.surveyos-enterprise-preview')).toHaveCount(0);
  await screenshot(page, '18-public-survey-regression');
});
