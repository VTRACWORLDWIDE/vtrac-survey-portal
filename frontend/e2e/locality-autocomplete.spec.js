import { expect, test } from '@playwright/test';

const fixture = {
  id: 'locality-fixture',
  slug: 'origin-destination-survey-copy',
  name: 'Origin Destination Survey (O-D Survey)',
  locations: ['Bengaluru'],
  settings: { gps: { enabled: false }, audio: { enabled: false } },
  questions: [
    { id: 'survey_location', label: 'Survey Location', type: 'radio', required: true, options: ['Ragigudda', 'Sarakki Junction'] },
    { id: 'origin', label: 'Origin location', type: 'text', required: false, options: [] },
    { id: 'destination', label: 'Destination location', type: 'text', required: false, options: [] }
  ]
};

async function openFixture(page) {
  await page.route('**/api/survey-config?project=*', async (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(fixture)
  }));
  await page.goto('/p/origin-destination-survey-copy');
  await expect(page.getByText('Questions', { exact: true })).toBeVisible();
  await page.getByLabel('Survey city').selectOption({ label: 'Bengaluru' });
}

test('origin and destination share the expanded locality master', async ({ page }) => {
  await openFixture(page);
  for (const [label, query, expected] of [
    ['Origin location', 'JP', 'JP Nagar'],
    ['Destination location', 'Kona', 'Konanakunte'],
    ['Origin location', 'Kanak', 'Kanakapura'],
    ['Destination location', 'Vaja', 'Vajarahalli'],
    ['Origin location', 'BSK', 'Banashankari'],
    ['Destination location', 'RR Nagar', 'RR Nagar'],
    ['Origin location', 'Elec', 'Electronic City'],
    ['Destination location', 'Mysore', 'Mysuru'],
    ['Origin location', 'Haro', 'Harohalli']
  ]) {
    const field = page.getByLabel(label);
    await field.fill(query);
    await expect(page.getByRole('option', { name: expected, exact: true })).toBeVisible();
    await page.getByRole('option', { name: expected, exact: true }).dispatchEvent('click');
    await expect(field).toHaveValue(expected);
  }
});

test('junction selection preserves required city and submits the locality answers', async ({ page }) => {
  let submitted;
  await page.route('**/api/responses', async (route) => {
    submitted = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ response: { id: 'fixture' } }) });
  });
  await openFixture(page);
  await page.getByLabel('Enumerator name').fill('Test Enumerator');
  await page.locator('.question-field').filter({ hasText: 'Survey Location' }).locator('input[value="Ragigudda"]').check();
  await expect(page.getByLabel('Survey city')).toHaveValue('Bengaluru');
  await page.getByLabel('Origin location').fill('Sarakki');
  await page.getByLabel('Destination location').fill('Kanakapura');
  await page.getByRole('button', { name: 'Submit Survey' }).click();
  await expect.poll(() => submitted?.answers?.survey_location).toBe('Ragigudda');
  expect(submitted.location).toBe('Bengaluru');
  expect(submitted.answers.origin).toBe('Sarakki');
  expect(submitted.answers.destination).toBe('Kanakapura');
});

test('supports free text and mobile touch-sized autocomplete fields', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openFixture(page);
  const origin = page.getByLabel('Origin location');
  await origin.fill('A locality not in the master');
  await expect(page.getByText('Manual entry: A locality not in the master')).toBeVisible();
  await expect(origin).toHaveValue('A locality not in the master');
  const box = await origin.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(40);
  const destination = page.getByLabel('Destination location');
  await destination.fill('Jaya');
  await page.getByRole('option', { name: 'Jayanagar', exact: true }).click();
  await expect(destination).toHaveValue('Jayanagar');
});
