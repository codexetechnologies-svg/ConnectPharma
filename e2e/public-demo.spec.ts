import { expect, test } from '@playwright/test';

test('preview root acts as a role chooser while unknown roles show an error', async ({ page }) => {
  await page.goto('/preview');

  const chooser = page.getByRole('navigation', { name: 'Choose a preview role' });
  await expect(chooser.getByRole('link'))
    .toHaveText(['Admin', 'Dealer', 'Retailer']);
  await expect(page.getByRole('alert')).toBeHidden();

  for (const [label, role, heading] of [
    ['Admin', 'admin', 'Platform overview'],
    ['Dealer', 'supplier', 'Distributor dashboard'],
    ['Retailer', 'medical_shop', 'Retailer dashboard']
  ]) {
    await page.goto('/preview');
    await page.getByRole('navigation', { name: 'Choose a preview role' })
      .getByRole('link', { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`/preview\\?role=${role}$`));
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
  }

  await page.goto('/preview.html?role=unknown');
  await expect(page.getByRole('alert')).toBeVisible();
});

test('role previews fit mobile, tablet, and desktop viewport widths', async ({ page }) => {
  test.setTimeout(120_000);
  const previews = [
    ['admin', ['overview', 'accounts', 'approvals', 'kyc', 'revenue', 'plans', 'audit', 'search', 'coverage']],
    ['supplier', ['overview', 'catalogue', 'enquiries', 'kyc', 'plans', 'search', 'coverage']],
    ['medical_shop', ['overview', 'search', 'enquiries', 'coverage', 'kyc', 'plans']]
  ];

  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/preview');
    await expect(page.getByRole('navigation', { name: 'Choose a preview role' })).toBeVisible();
    const chooserWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(chooserWidth, `role chooser overflows at ${width}px`).toBeLessThanOrEqual(width);

    for (const [role, views] of previews) {
      await page.goto(`/preview?role=${role}`);
      await expect(page.locator('#demo-content')).toBeVisible();
      for (const view of views) {
        await page.locator(`#demo-workflow-nav [data-demo-view="${view}"]`).click();
        await expect(page.locator('#demo-workflow-view')).toBeVisible();

        const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(documentWidth, `role=${role} view=${view} overflows at ${width}px`)
          .toBeLessThanOrEqual(width);
      }
    }
  }
});

test('admin preview supports sample approval and KYC review without API access', async ({ page }) => {
  const apiRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url());
  });
  await page.goto('/preview?role=admin');

  await page.locator('#primary-navigation').getByRole('link', { name: 'Approvals', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pending account approvals' })).toBeVisible();
  await page.getByRole('button', { name: 'Approve sample account' }).first().click();
  await expect(page.getByRole('status')).toContainText('No real account was changed');

  await page.locator('#primary-navigation').getByRole('link', { name: 'KYC review', exact: true }).click();
  await page.getByRole('button', { name: 'Approve sample', exact: true }).first().click();
  await expect(page.getByRole('status')).toContainText('No file or account was changed');
  expect(apiRequests).toEqual([]);
});

test('distributor preview supports catalogue and enquiry workflows without API access', async ({ page }) => {
  const apiRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url());
  });
  await page.goto('/preview?role=supplier');

  const portalNav = page.locator('#primary-navigation');
  for (const label of ['Overview', 'Catalogue', 'Enquiries', 'KYC documents', 'Plans', 'Search', 'Map']) {
    await expect(portalNav.getByRole('link', { name: label, exact: true })).toBeVisible();
  }
  await expect(portalNav.getByRole('link', { name: 'Catalogue', exact: true }))
    .toHaveAttribute('href', /[?&]view=catalogue/);
  await expect(portalNav.getByRole('link', { name: 'Exit preview' })).toBeVisible();
  await expect(portalNav.getByRole('link', { name: 'Sign in' })).toHaveCount(0);

  await portalNav.getByRole('link', { name: 'Catalogue', exact: true }).click();
  await page.getByRole('button', { name: 'Add sample listing' }).click();
  await expect(page.getByText('Cetirizine 10 mg Tablet')).toBeVisible();
  await page.locator('#primary-navigation').getByRole('link', { name: 'Enquiries', exact: true }).click();
  await page.getByRole('button', { name: 'Send sample response' }).first().click();
  await expect(page.locator('.bg-emerald-50').first()).toContainText('Sample quote and delivery details');
  expect(apiRequests).toEqual([]);
});

test('retailer preview supports search, comparison, and enquiry without API access', async ({ page }) => {
  const apiRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url());
  });
  await page.goto('/preview?role=medical_shop');

  await page.locator('#primary-navigation').getByRole('link', { name: 'Search', exact: true }).click();
  await page.locator('[data-demo-form="retailer-search"] input[name="query"]').fill('Telmisartan');
  await page.getByRole('button', { name: 'Compare suppliers' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Telmisartan 40 mg Tablet' })).toBeVisible();
  await page.getByRole('button', { name: 'Enquire' }).click();
  await page.getByRole('button', { name: 'Send sample enquiry' }).click();
  await expect(page.locator('#demo-workflow-view').getByRole('heading', { name: 'My enquiries' })).toBeVisible();
  await expect(page.getByText('No real supplier was contacted')).toBeVisible();

  await page.locator('[data-demo-role="supplier"]').click();
  await page.getByRole('button', { name: 'Enquiries', exact: true }).click();
  await page.getByRole('button', { name: 'Send sample response' }).first().click();
  await page.locator('[data-demo-role="medical_shop"]').click();
  await page.getByRole('button', { name: 'My enquiries', exact: true }).click();
  await expect(page.locator('.bg-emerald-50').first()).toContainText('Sample quote and delivery details');
  expect(apiRequests).toEqual([]);
});
