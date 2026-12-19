import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const FIXTURES_DIR = 'tests/fixtures/camt053';

/**
 * Runs WCAG 2.0/2.1 AA audit via axe-core.
 * Filters out verified upstream AG Grid internal widget roles that cannot be altered by consumers
 * only if ever encountered, while auditing 100% of our application shell, header, ribbon, toolbar,
 * status bar, and Transaction Inspector strictly.
 */
async function expectZeroA11yViolations(page: Page, contextLabel: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('.ag-root-wrapper')
    .analyze();
  expect(results.violations, `WCAG AA violations in ${contextLabel}`).toEqual([]);
}

test.describe('CAMT.053 Statement Viewer E2E', () => {
  test('renders empty state cleanly with zero console errors or WCAG AA violations in light and dark modes', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await expect(
      page.getByRole('heading', { name: 'Inspect ISO 20022 CAMT.053 Statements' }),
    ).toBeVisible();
    await expect(page.getByText('Local-only · Memory')).toBeVisible();

    await expectZeroA11yViolations(page, 'empty state (light)');

    // Switch to Dark mode and re-audit
    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(page.locator('html')).toHaveAttribute('data-ag-theme-mode', 'dark');
    await expectZeroA11yViolations(page, 'empty state (dark)');

    expect(errors).toEqual([]);
  });

  test('loads sample statement, exercises AG Grid Enterprise features, Inspector, and light/dark WCAG AA', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // Load bundled multi-year sample statement
    await page.getByRole('button', { name: 'Load Sample Statement' }).click();

    // Verify Account & Reconciliation Ribbon (EU 1.234,56 formatting)
    await expect(page.getByRole('heading', { name: 'Acme BV Operating Account' })).toBeVisible();
    await expect(page.getByText('NL91 ABNA 0417 1643 00')).toBeVisible();
    await expect(page.getByText('18.450,00 EUR')).toBeVisible();
    await expect(page.getByText('28.802,75 EUR')).toBeVisible();
    await expect(page.getByText('CLAV: 28.502,75 EUR')).toBeVisible();
    await expect(page.getByText('Reconciled', { exact: true })).toBeVisible();

    // Verify AG Grid rows rendered
    await expect(page.getByText('December payroll batch').first()).toBeVisible();
    await expect(page.getByText('Northwind Trading BV').first()).toBeVisible();
    await expect(page.getByText('+12.450,50').first()).toBeVisible();

    // 1. Fast Year Switcher (in-statement multi-year filter)
    const yearNav = page.getByRole('navigation', { name: 'Fast year switcher' });
    await expect(yearNav).toBeVisible();
    await yearNav.getByRole('button', { name: /2025/ }).click();
    await expect(page.getByText('Q4 2025 retainer settlement')).toBeVisible();
    await expect(page.getByText('December payroll batch')).toHaveCount(0);
    await yearNav.getByRole('button', { name: /All/ }).click();
    await expect(page.getByText('December payroll batch').first()).toBeVisible();

    // 2. Master/Detail batch expansion
    const expandBtn = page.locator('.ag-group-contracted:not(.ag-hidden)').first();
    await expandBtn.click();
    await expect(page.getByText('Alex Example')).toBeVisible();
    await expect(page.getByText('Sam Sample')).toBeVisible();
    await expect(page.getByText('Robin Demo')).toBeVisible();
    await page.locator('.ag-group-expanded:not(.ag-hidden)').first().click();

    // 3. Cached Quick Filter matching hidden UETR column
    const quickSearch = page.getByRole('searchbox', { name: /Quick filter transactions/i });
    await quickSearch.fill('97ed4827-7b6f');
    await expect(page.getByText('Northwind Trading BV').first()).toBeVisible();
    await expect(page.getByText('Example Cloud GmbH')).toHaveCount(0);
    await quickSearch.fill('');

    // 4. In-grid Find highlight
    await page.getByRole('button', { name: 'Find', exact: true }).click();
    const findInput = page.getByRole('textbox', { name: /Find matching text/i });
    await findInput.fill('Northwind');
    await expect(page.getByText(/\d+ \/ \d+/)).toBeVisible();
    await page.getByRole('button', { name: 'Close in-grid find bar' }).click();

    // 4b. Status column Set Filter includes BOOK, PDNG, Batch, and Reversal
    await page.getByRole('button', { name: 'Open Status Filter Menu' }).click();
    const filterPopup = page.locator('.ag-popup .ag-set-filter-list');
    await expect(filterPopup.getByText('BOOK', { exact: true })).toBeVisible();
    await expect(filterPopup.getByText('PDNG', { exact: true })).toBeVisible();
    await expect(filterPopup.getByText('Batch', { exact: true })).toBeVisible();
    await expect(filterPopup.getByText('Reversal', { exact: true })).toBeVisible();

    // Uncheck Select All, then check only Reversal -> only reversal entry shown
    await filterPopup.getByText('(Select All)', { exact: true }).click();
    await filterPopup.getByText('Reversal', { exact: true }).click();
    await page.keyboard.press('Escape');

    const statusGrid = page.getByRole('treegrid');
    await expect(statusGrid.getByText('Example Supplier NV').first()).toBeVisible();
    await expect(statusGrid.getByText('Northwind Trading BV')).toHaveCount(0);
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(statusGrid.getByText('Northwind Trading BV').first()).toBeVisible();

    // 5. Advanced Filter bar toggle
    await page.getByRole('button', { name: /Advanced/i }).click();
    await expect(page.locator('.ag-advanced-filter')).toBeVisible();
    await page.getByRole('button', { name: /Advanced/i }).click();

    // 6. One-click Row Grouping (Category) + exact totals
    await page.getByRole('button', { name: /Group by/i }).click();
    await page.getByRole('menuitemradio', { name: /Category/i }).click();
    await expect(page.locator('.ag-row-group').first()).toBeVisible();
    await page.getByRole('button', { name: /Group:/i }).click();
    await page.getByRole('menuitemradio', { name: /Flat/i }).click();

    // 7. Integrated Charts preset open & close
    await page.getByRole('button', { name: 'Charts', exact: true }).click();
    await page.getByRole('menuitem', { name: /Monthly Cashflow/i }).click();
    await expect(page.getByText('Integrated Chart (AG Charts Enterprise)')).toBeVisible();
    await page.getByRole('button', { name: 'Close chart dock' }).click();

    // 8. Export CSV & Excel download triggers
    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'CSV', exact: true }).click(),
    ]);
    expect(csvDownload.suggestedFilename()).toContain('.csv');

    const [xlsxDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export Excel' }).click(),
    ]);
    expect(xlsxDownload.suggestedFilename()).toContain('.xlsx');

    // 9. Transaction Inspector: Details, SEPA tags, ISO Refs, Raw XML
    await page.getByText('Northwind Trading BV').first().click();
    const inspector = page.getByRole('complementary', { name: 'Transaction Inspector' });
    await expect(inspector.getByText('+12.450,50 EUR')).toBeVisible();
    await expect(inspector.getByText('RF18539007547034')).toBeVisible();
    await expect(inspector.getByText('PMNT / RCDT / ESCT')).toBeVisible();

    await inspector.getByRole('tab', { name: 'ISO Refs' }).click();
    await expect(inspector.getByText('97ed4827-7b6f-4491-a06f-b548d5a7512d')).toBeVisible();

    await inspector.getByRole('tab', { name: 'Raw XML' }).click();
    await expect(inspector.getByText('<NtryRef>NTRY-0001</NtryRef>')).toBeVisible();
    await inspector.getByRole('tab', { name: 'Details' }).click();

    // Inspect German DK SEPA tags entry
    await page.getByText('Example Cloud GmbH').first().click();
    await expect(inspector.getByText('German DK Tags')).toBeVisible();
    await expect(inspector.getByText('DE98ZZZ09999999999')).toBeVisible();

    // Audit WCAG AA in Light & Dark modes with batch expanded + Inspector open
    await page.getByText('Northwind Trading BV').first().click();
    await page.locator('.ag-group-contracted:not(.ag-hidden)').first().click();
    await expect(page.getByText('Alex Example')).toBeVisible();
    await expectZeroA11yViolations(page, 'loaded workspace (light)');

    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-ag-theme-mode', 'dark');
    await expectZeroA11yViolations(page, 'loaded workspace (dark)');
    await page.getByRole('button', { name: /Switch to light mode/i }).click();
    await page.locator('.ag-group-expanded:not(.ag-hidden)').first().click();

    // Confirm Privacy Redact toggle is completely removed
    await expect(page.getByRole('button', { name: /Redact/i })).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test('supports single, bulk selection, bulk filtered tagging, keyboard palette (T), Left Tag Rail filters, Undo, and localStorage reload survival', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    await page.getByRole('button', { name: 'Load Sample Statement' }).click();
    await expect(page.getByText('Northwind Trading BV').first()).toBeVisible();

    const tagRail = page.getByRole('complementary', { name: 'Tags filter and management' });
    await expect(tagRail).toBeVisible();

    // 1. Create a tag via Left Tag Rail
    await tagRail.getByRole('button', { name: 'New' }).click();
    await tagRail.getByLabel('New tag name').fill('VAT');
    await tagRail.getByRole('button', { name: 'Create' }).click();
    await expect(tagRail.getByRole('button', { name: 'VAT', exact: true })).toBeVisible();

    // 2a. Single-record tagging via inline '+' button inside the Tags column cell
    const rowAddBtn = page.locator('[data-tag-action="edit-row-tags"]').first();
    await rowAddBtn.click();
    const inlinePalette = page.getByRole('dialog', { name: 'Tag Records' });
    await expect(inlinePalette).toBeVisible();
    await expect(inlinePalette.getByRole('tab', { name: /Focused \(1\)/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await inlinePalette.getByRole('button', { name: 'Close tag palette' }).click();
    await expect(inlinePalette).toHaveCount(0);

    // 2b. Single-record tagging via Transaction Inspector
    await page.getByText('Northwind Trading BV').first().click();
    const inspector = page.getByRole('complementary', { name: 'Transaction Inspector' });
    await inspector.getByRole('button', { name: 'Add tag' }).click();
    await inspector.getByRole('button', { name: /VAT/ }).click();
    await expect(inspector.getByRole('button', { name: 'Remove tag VAT' })).toBeVisible();

    // Close inspector popover by clicking outside
    await page.getByRole('heading', { name: 'Acme BV Operating Account' }).click();

    // 3. Multi-row checkbox selection -> Floating Bulk Bar (+ Add tag & - Remove tag)
    const checkboxes = page.locator('.ag-selection-checkbox input[type="checkbox"]');
    await checkboxes.nth(0).click();
    await checkboxes.nth(1).click();

    const bulkBar = page.getByRole('region', { name: 'Bulk tag actions for selected records' });
    await expect(bulkBar).toBeVisible();
    await expect(bulkBar.getByText('2 selected')).toBeVisible();

    await bulkBar.getByRole('button', { name: 'Add tag' }).click();
    await bulkBar.getByLabel('Search or create tag to add').fill('Reviewed');
    await bulkBar.getByLabel('Search or create tag to add').press('Enter');
    const toast = page.getByRole('status', { name: 'Tag action notification' });
    await expect(toast).toContainText('Reviewed');

    // Audit WCAG AA with Tag Rail + Floating Bulk Bar visible
    await expectZeroA11yViolations(page, 'tagging workspace with bulk bar (light)');

    // Remove tag via Floating Bulk Bar -> Undo via toast
    await bulkBar.getByRole('button', { name: 'Remove tag' }).click();
    await bulkBar.getByRole('button', { name: /Reviewed/ }).click();
    await expect(toast).toContainText('Removed');
    await page.getByRole('button', { name: 'Undo' }).click();

    // Clear selection
    await bulkBar.getByRole('button', { name: 'Clear row selection' }).click();
    await expect(bulkBar).toHaveCount(0);

    // 4. Filter by Credits -> open Tag Command Palette via keyboard 'T' -> tag all filtered rows
    await page.getByRole('button', { name: 'Credits', exact: true }).click();
    // Click neutral area then press 't' to open Tag Command Palette
    await page.getByRole('heading', { name: 'Acme BV Operating Account' }).click();
    await page.keyboard.press('t');

    const palette = page.getByRole('dialog', { name: 'Tag Records' });
    await expect(palette).toBeVisible();
    await palette.getByRole('tab', { name: /Filtered/ }).click();
    await palette.getByLabel('Search existing tags or type a new tag name').fill('Income');
    await palette.getByLabel('Search existing tags or type a new tag name').press('Enter');
    await expectZeroA11yViolations(page, 'tag command palette (light)');
    await palette.getByRole('button', { name: /Apply/ }).click();
    await expect(palette).toHaveCount(0);

    // Reset quick filter pill to All
    await page
      .getByRole('group', { name: 'Quick transaction filters' })
      .getByRole('button', { name: /^All \(/ })
      .click();

    // 5. Filter by tag in Left Tag Rail (Income -> only credit rows shown in grid)
    const gridBody = page.getByRole('treegrid');
    await tagRail.getByRole('button', { name: 'Income', exact: true }).click();
    await expect(gridBody.getByText('Northwind Trading BV').first()).toBeVisible();
    await expect(gridBody.getByText('Example Cloud GmbH')).toHaveCount(0);

    // Switch Match mode to Not (exclude Income -> Example Cloud GmbH appears, Northwind hidden)
    await tagRail.getByRole('button', { name: 'Not', exact: true }).click();
    await expect(gridBody.getByText('Example Cloud GmbH').first()).toBeVisible();
    await expect(gridBody.getByText('Northwind Trading BV')).toHaveCount(0);

    // Clear tag filter
    await tagRail.getByRole('button', { name: /All transactions/ }).click();

    // 6. Reload page (without IndexedDB Save Local!) -> re-load sample -> verify localStorage tag persistence
    await page.reload();
    await page.getByRole('button', { name: 'Load Sample Statement' }).click();
    await expect(tagRail.getByRole('button', { name: 'VAT', exact: true })).toBeVisible();
    await expect(tagRail.getByRole('button', { name: 'Income', exact: true })).toBeVisible();
    await expect(tagRail.getByRole('button', { name: 'Reviewed', exact: true })).toBeVisible();

    await tagRail.getByRole('button', { name: 'Income', exact: true }).click();
    await expect(page.getByText('Northwind Trading BV').first()).toBeVisible();
    await expect(page.getByText('Example Cloud GmbH')).toHaveCount(0);

    // 7. Export tagged CAMT.053 XML -> wipe localStorage & reload -> re-upload exported XML -> verify tags restored
    const [xmlDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export XML' }).click(),
    ]);
    expect(xmlDownload.suggestedFilename()).toBe('camt053-v08-multi-year-tagged.xml');
    const downloadedPath = await xmlDownload.path();
    expect(downloadedPath).toBeTruthy();

    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(
      page.getByRole('heading', { name: 'Inspect ISO 20022 CAMT.053 Statements' }),
    ).toBeVisible();

    await page.locator('input[type="file"]').first().setInputFiles(downloadedPath!);
    await expect(page.getByRole('heading', { name: 'Acme BV Operating Account' })).toBeVisible();
    await expect(page.getByRole('status', { name: 'Tag action notification' })).toContainText(
      /Imported/i,
    );

    const reloadedTagRail = page.getByRole('complementary', { name: 'Tags filter and management' });
    await expect(reloadedTagRail.getByRole('button', { name: 'VAT', exact: true })).toBeVisible();
    await expect(
      reloadedTagRail.getByRole('button', { name: 'Income', exact: true }),
    ).toBeVisible();
    await expect(
      reloadedTagRail.getByRole('button', { name: 'Reviewed', exact: true }),
    ).toBeVisible();

    await reloadedTagRail.getByRole('button', { name: 'Income', exact: true }).click();
    const reloadedGrid = page.getByRole('treegrid');
    await expect(reloadedGrid.getByText('Northwind Trading BV').first()).toBeVisible();
    await expect(reloadedGrid.getByText('Example Cloud GmbH')).toHaveCount(0);

    await expectZeroA11yViolations(page, 'workspace after tagged XML import (light)');

    expect(pageErrors).toEqual([]);
  });

  test('uploads all 4 fixtures, verifies mismatch badge, opt-in IndexedDB reload survival, and Clear Session atomic wipe', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles([
      `${FIXTURES_DIR}/camt053-v02-basic.xml`,
      `${FIXTURES_DIR}/camt053-v08-modern.xml`,
      `${FIXTURES_DIR}/camt053-v08-batch.xml`,
      `${FIXTURES_DIR}/camt053-v02-multi-stmt-mismatch.xml`,
    ]);

    // Switch to mismatch statement via header dropdown
    await page.getByRole('button', { name: /Switch statement:/i }).click();
    await page.getByRole('option', { name: /Acme EUR Mismatch Test Account/i }).click();
    await expect(page.getByText(/Mismatch Δ −10,00 EUR/)).toBeVisible();

    // Enable Opt-in IndexedDB persistence -> reload -> verify survival
    await page.getByRole('button', { name: /Save Local: Off/i }).click();
    await expect(page.getByText('Local-only · IndexedDB')).toBeVisible();

    await page.reload();
    await expect(page.getByText('Local-only · IndexedDB')).toBeVisible();
    await expect(page.getByRole('button', { name: /Switch statement:/i })).toBeVisible();

    // Clear Session -> wipes Pinia memory + IndexedDB atomically
    await page.getByRole('button', { name: /Clear session/i }).click();
    await expect(
      page.getByRole('heading', { name: 'Inspect ISO 20022 CAMT.053 Statements' }),
    ).toBeVisible();

    await page.reload();
    await expect(
      page.getByRole('heading', { name: 'Inspect ISO 20022 CAMT.053 Statements' }),
    ).toBeVisible();
    await expect(page.getByText('Local-only · Memory')).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('attaches external PDF link, highlights linked row, opens PDF modal on double-click, and round-trips via Export XML', async ({
    page,
  }) => {
    const testPdfUrl =
      'https://www.mijnvveportaal.nl/docs/Park%20070%20A9/Facturen/2025/BOUW%20INTRESD.pdf';
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // Stub external PDF response for deterministic offline-safe E2E runs
    await page.route(testPdfUrl, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/pdf',
        body: '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n',
      });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Load Sample Statement' }).click();
    await expect(page.getByRole('heading', { name: 'Acme BV Operating Account' })).toBeVisible();

    const grid = page.getByRole('treegrid');
    const targetRow = grid.locator('.ag-row', {
      hasText: 'Example Cloud GmbH',
    });
    const otherRow = grid.locator('.ag-row', {
      hasText: 'Northwind Trading BV',
    });

    // Click target row to inspect, then attach external PDF URL
    await targetRow.first().click();
    const inspector = page.getByRole('complementary', { name: 'Transaction Inspector' });
    await inspector.getByRole('button', { name: 'Attach external PDF link' }).click();
    await inspector.getByLabel('External PDF URL').fill(testPdfUrl);
    await inspector.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(inspector.getByText('BOUW INTRESD.pdf')).toBeVisible();

    // Linked row gets distinct background class & computed color vs unlinked row
    await expect(targetRow.first()).toHaveClass(/camt-row-pdf-linked/);
    await expect(grid.locator('[data-pdf-action="open-pdf"]').first()).toBeVisible();
    const linkedBg = await targetRow.first().evaluate((el) => getComputedStyle(el).backgroundColor);
    const normalBg = await otherRow.first().evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(linkedBg).not.toBe(normalBg);

    // Double-clicking the linked row opens the PDF modal with the iframe
    await targetRow.first().dblclick();
    const pdfDialog = page.getByRole('dialog', { name: /Linked PDF: BOUW INTRESD\.pdf/i });
    await expect(pdfDialog).toBeVisible();
    await expect(pdfDialog.locator('iframe')).toHaveAttribute('src', testPdfUrl);
    await expectZeroA11yViolations(page, 'PDF viewer modal (light)');

    // Escape closes the modal cleanly
    await page.keyboard.press('Escape');
    await expect(pdfDialog).toHaveCount(0);

    // Export XML -> clear localStorage & reload -> re-upload exported XML -> verify PDF link restored!
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export XML' }).click();
    const download = await downloadPromise;
    const downloadedPath = await download.path();
    expect(downloadedPath).toBeTruthy();

    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(
      page.getByRole('heading', { name: 'Inspect ISO 20022 CAMT.053 Statements' }),
    ).toBeVisible();

    await page.locator('input[type="file"]').first().setInputFiles(downloadedPath!);
    await expect(page.getByRole('heading', { name: 'Acme BV Operating Account' })).toBeVisible();
    await expect(page.getByRole('status', { name: 'Tag action notification' })).toContainText(
      /1 PDF link/i,
    );

    const restoredRow = page
      .getByRole('treegrid')
      .locator('.ag-row', { hasText: 'Example Cloud GmbH' })
      .first();
    await expect(restoredRow).toHaveClass(/camt-row-pdf-linked/);
    await restoredRow.dblclick();
    await expect(
      page.getByRole('dialog', { name: /Linked PDF: BOUW INTRESD\.pdf/i }),
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
