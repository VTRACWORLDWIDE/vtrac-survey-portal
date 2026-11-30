import { expect, test } from '@playwright/test';

const apiUrl = process.env.P1_API_URL || 'http://127.0.0.1:8082';

async function adminToken(request) {
  const response = await request.post(`${apiUrl}/api/admin/login`, { data: { username: 'admin', password: 'test-admin-password' } });
  return (await response.json()).token;
}

test('preserves and synchronises an offline enumerator submission', async ({ page, request, context }) => {
  const configResponse = await request.get(`${apiUrl}/api/survey-config?project=pilot-survey`);
  const config = await configResponse.json();
  const requiredAnswers = Object.fromEntries((config.questions || []).filter((question) => question.required).map((question) => [question.id, question.options?.[0] || 'Offline synthetic answer']));
  await page.goto('/p/pilot-survey');
  await expect(page.getByText('Response Details')).toBeVisible();

  await context.setOffline(true);
  await page.evaluate(({ payload }) => new Promise((resolve, reject) => {
    const open = indexedDB.open('vtrac-survey-offline', 1);
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains('submissions')) db.createObjectStore('submissions', { keyPath: 'id' });
    };
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('submissions', 'readwrite');
      tx.objectStore('submissions').put(payload);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
    open.onerror = () => reject(open.error);
  }), {
    payload: {
      id: `p2a1-offline-browser-${Date.now()}`,
      projectSlug: 'pilot-survey',
      createdAt: new Date().toISOString(),
      payload: { projectSlug: 'pilot-survey', enumeratorName: 'Offline Browser Enumerator', location: config.locations[0], answers: requiredAnswers, clientSubmissionId: `p2a1-offline-browser-${Date.now()}` }
    }
  });
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(page.getByText('Offline. Submissions will be saved in this browser.')).toBeVisible();

  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByText(/Synced \d+ pending submission/)).toBeVisible({ timeout: 20000 });

  const token = await adminToken(request);
  const projects = await request.get(`${apiUrl}/api/projects`, { headers: { Authorization: `Bearer ${token}` } });
  const project = (await projects.json()).projects.find((item) => item.slug === 'pilot-survey');
  const dashboard = await request.get(`${apiUrl}/api/dashboard?projectId=${project.id}`, { headers: { Authorization: `Bearer ${token}` } });
  expect(dashboard.ok()).toBeTruthy();
  expect((await dashboard.json()).recent.some((row) => row.enumerator_name === 'Offline Browser Enumerator')).toBe(true);
});
