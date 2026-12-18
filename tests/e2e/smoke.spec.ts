import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('loads the app shell without console, page, or WCAG AA accessibility violations', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
    }
  });

  await page.goto('/');

  await expect(
    page.getByRole('heading', { name: 'Inspect ISO 20022 CAMT.053 Statements' }),
  ).toBeVisible();
  await expect(page.getByText('Local-only · Memory')).toBeVisible();
  expect(errors).toEqual([]);

  const a11yResults = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(a11yResults.violations).toEqual([]);
});
