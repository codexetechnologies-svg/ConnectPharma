import { expect, test } from '@playwright/test';

const demoCases = [
  {
    role: 'admin', title: 'Platform overview', metrics: 6,
    navbar: [
      ['Overview', 'overview'], ['Accounts', 'accounts'], ['Approvals', 'approvals'],
      ['KYC review', 'kyc'], ['Revenue', 'revenue'], ['Plans', 'plans'],
      ['Audit log', 'audit'], ['Search', 'search'], ['Map', 'coverage']
    ]
  },
  {
    role: 'supplier', title: 'Distributor dashboard', metrics: 4,
    navbar: [
      ['Home', null], ['Overview', 'overview'], ['Catalogue', 'catalogue'], ['Enquiries', 'enquiries'],
      ['KYC documents', 'kyc'], ['Plans', 'plans'], ['Search', 'search'], ['Map', 'coverage']
    ]
  },
  {
    role: 'medical_shop', title: 'Retailer dashboard', metrics: 4,
    navbar: [
      ['Home', null], ['Overview', 'overview'], ['KYC documents', 'kyc'],
      ['Plans', 'plans'], ['Search', 'search'], ['Map', 'coverage']
    ]
  }
];

for (const { role, title, metrics, navbar } of demoCases) {
  test(`${role} public demo stays sample-only`, async ({ page }) => {
    const apiRequests: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url());
    });

    await page.goto(`/demo.html?role=${role}`);

    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.locator('#demo-metrics article')).toHaveCount(metrics);
    await expect(page.locator('.cp-demo-notice')).toContainText('Sample information only');
    await expect(page.locator('#demo-content')).toBeVisible();
    const portalNav = page.locator('#primary-navigation');
    for (const [label, view] of navbar) {
      if (!label) continue;
      const link = portalNav.getByRole('link', { name: label, exact: true });
      await expect(link).toBeVisible();
      if (view) {
        await expect(link).toHaveAttribute('href', new RegExp(`^/demo\\.html\\?role=${role}&view=${view}$`));
        await link.click();
        await expect(page).toHaveURL(new RegExp(`/demo(?:\\.html)?\\?role=${role}&view=${view}$`));
        await expect(page.locator(`#demo-workflow-nav [data-demo-view="${view}"]`))
          .toHaveAttribute('aria-current', 'page');
        if (view !== 'overview') {
          const workflowLabel = await page.locator(`#demo-workflow-nav [data-demo-view="${view}"]`).textContent();
          await expect(page.getByRole('heading', { level: 1 })).toHaveText(workflowLabel?.trim() || '');
          await expect(page.locator('#demo-workflow-view')).toBeInViewport();
        }
      }
    }
    await expect(portalNav.getByRole('link', { name: 'Exit preview' })).toBeVisible();
    await expect(portalNav.getByRole('link', { name: 'Sign in' })).toHaveCount(0);
    await expect(page.locator('#demo-content a[href^="/admin/"], #demo-content a[href^="/supplier/"], #demo-content a[href^="/medical-shop/"]'))
      .toHaveCount(0);
    expect(apiRequests).toEqual([]);
  });
}

test('invalid public demo role shows a clear error', async ({ page }) => {
  await page.goto('/demo.html?role=unknown');

  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('#demo-content')).toBeHidden();
});

test('admin demo supports sample approval and KYC review workflows without API access', async ({ page }) => {
  const apiRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url());
  });
  await page.goto('/preview/admin');

  await page.locator('#primary-navigation').getByRole('link', { name: 'Approvals', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pending account approvals' })).toBeVisible();
  await page.getByRole('button', { name: 'Approve sample account' }).first().click();
  await expect(page.getByRole('status')).toContainText('No real account was changed');

  await page.locator('#primary-navigation').getByRole('link', { name: 'KYC review', exact: true }).click();
  await page.getByRole('button', { name: 'Approve sample', exact: true }).first().click();
  await expect(page.getByRole('status')).toContainText('No file or account was changed');
  expect(apiRequests).toEqual([]);
});

test('distributor demo supports catalogue and enquiry workflows without API access', async ({ page }) => {
  const apiRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url());
  });
  await page.goto('/preview/distributor');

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

test('retailer demo supports search, compare, and enquiry journeys without API access', async ({ page }) => {
  const apiRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url());
  });
  await page.goto('/preview/retailer');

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
