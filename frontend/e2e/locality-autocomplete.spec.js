import { expect, test } from '@playwright/test';

const fixture = {
  id: 'locality-fixture',
  slug: 'origin-destination-survey-copy',
  name: 'Origin Destination Survey (O-D Survey)',
  locations: ['Bengaluru'],
  settings: { gps: { enabled: false }, audio: { enabled: false } },
  questions: [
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
