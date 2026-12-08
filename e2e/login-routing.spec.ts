import { expect, test, type Page } from '@playwright/test';

type AccountRole = 'admin' | 'supplier' | 'medical_shop';

const roleCases: Array<{
  role: AccountRole;
  formRole: string;
  dashboard: string;
  roleLink: string;
  hiddenLink: string;
}> = [
  {
    role: 'admin',
    formRole: 'admin',
    dashboard: '/admin/dashboard.html',
    roleLink: 'Approvals',
    hiddenLink: 'Catalogue'
  },
  {
    role: 'supplier',
    formRole: 'distributor',
    dashboard: '/supplier/dashboard.html',
    roleLink: 'Catalogue',
    hiddenLink: 'Approvals'
  },
  {
    role: 'medical_shop',
    formRole: 'retailer',
    dashboard: '/medical-shop/dashboard.html',
    roleLink: 'Search',
    hiddenLink: 'Enquiries'
  }
];

async function mockAuthenticatedRole(page: Page, role: AccountRole): Promise<void> {
  const sessionResponse = {
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ user: { fullName: 'Test User', role } })
  };
  const account = {
    id: 'test-user',
    email: 'test@example.test',
    fullName: 'Test User',
    role,
    status: 'approved'
  };
  await page.route('**/api/auth/login', (route) => route.fulfill({
    ...sessionResponse,
    body: JSON.stringify({ user: account })
  }));
  await page.route('**/api/auth/session', (route) => route.fulfill(sessionResponse));
  await page.route('**/api/me', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ user: account })
  }));
  await page.route('**/api/search**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: '[]'
  }));
}

for (const { role, formRole, dashboard, roleLink, hiddenLink } of roleCases) {
  test(`${role} sign-in opens the matching portal and navigation`, async ({ page }) => {
    await mockAuthenticatedRole(page, role);
    await page.goto('/login.html');
    await page.locator(`[data-role="${formRole}"]`).click();
    await page.locator('#auth-email').fill('test@example.test');
    await page.locator('#auth-password').fill('test-password');
    await page.locator('#gate-consent').check();

    const navigation = page.waitForURL((url) => url.pathname === dashboard);
    await page.getByRole('button', { name: 'CONTINUE' }).click();
    await navigation;
    await expect(page.locator('main .page-title-icon')).toBeVisible();

    const nav = page.locator('#primary-navigation');
    await expect(nav.getByRole('link', { name: 'Overview' })).toHaveAttribute('href', dashboard);
    await expect(nav.getByRole('link', { name: roleLink })).toBeVisible();
    await expect(nav.getByRole('link', { name: hiddenLink })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Sign out' })).toBeVisible();

    await page.goto('/search.html');
    await expect(page.locator('main .page-title-icon')).toBeVisible();
    const publicPageNav = page.locator('#primary-navigation');
    await expect(publicPageNav.getByRole('link', { name: roleLink })).toBeVisible();
    await expect(publicPageNav.getByRole('link', { name: hiddenLink })).toHaveCount(0);
    await expect(publicPageNav.getByRole('button', { name: 'Sign out' })).toBeVisible();
  });
}

test('anonymous public navigation links to sign-up', async ({ page }) => {
  await page.route('**/api/auth/session', (route) => route.fulfill({
    status: 401,
    contentType: 'application/json',
    body: JSON.stringify({ error: 'Not signed in.' })
  }));
  await page.goto('/search.html');

  await expect(page.locator('#primary-navigation').getByRole('link', { name: 'Create account' }))
    .toHaveAttribute('href', '/login.html?mode=signup');
});

test('an incompatible requested page falls back to the signed-in role dashboard', async ({ page }) => {
  await mockAuthenticatedRole(page, 'admin');
  await page.goto(`/login.html?returnTo=${encodeURIComponent('/supplier/enquiries.html')}`);
  await page.locator('[data-role="admin"]').click();
  await page.locator('#auth-email').fill('test@example.test');
  await page.locator('#auth-password').fill('test-password');
  await page.locator('#gate-consent').check();

  const navigation = page.waitForURL((url) => url.pathname === '/admin/dashboard.html');
  await page.getByRole('button', { name: 'CONTINUE' }).click();
  await navigation;
});

test('active pending admin account opens the admin portal without approval', async ({ page }) => {
  await page.route('**/api/me', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      user: {
        id: 'pending-admin',
        email: 'admin@example.test',
        fullName: 'Operator Admin',
        role: 'admin',
        status: 'pending',
        isActive: true
      }
    })
  }));

  await page.goto('/auth-redirect.html');

  await expect(page).toHaveURL(/\/admin\/dashboard\.html$/);
});

test('sign-up submits the selected business role and continues to pending approval', async ({ page }) => {
  let submitted: Record<string, unknown> | undefined;
  await page.route('**/api/auth/signup', async (route) => {
    submitted = route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ user: { id: 'new-user', role: 'supplier', status: 'pending' } })
    });
  });
  await page.route('**/api/me', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      user: { id: 'new-user', email: 'distributor@example.test', role: 'supplier', status: 'pending' }
    })
  }));
  await page.route('**/api/auth/session', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ user: { fullName: 'Test User', role: 'supplier' } })
  }));

  await page.goto('/login.html?mode=signup');
  await expect(page.getByRole('heading', { name: 'Create Account' })).toBeVisible();
  await page.locator('[data-role="distributor"]').click();
  await page.locator('#auth-email').fill('distributor@example.test');
  await page.locator('#auth-password').fill('safe-test-password');
  await page.locator('#gate-consent').check();
  const navigation = page.waitForURL((url) =>
    url.pathname === '/onboarding.html'
  );
  await page.getByRole('button', { name: 'CREATE ACCOUNT' }).click();
  await navigation;
  expect(submitted).toEqual({
    email: 'distributor@example.test',
    password: 'safe-test-password',
    role: 'supplier'
  });
});

test('retailer registration maps to the medical shop database role and opens pending approval', async ({ page }) => {
  let submitted: Record<string, unknown> | undefined;
  await page.route('**/api/auth/signup', async (route) => {
    submitted = route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ user: { id: 'new-retailer', role: 'medical_shop', status: 'pending' } })
    });
  });
  await page.route('**/api/me', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      user: { id: 'new-retailer', email: 'retailer@example.test', role: 'medical_shop', status: 'pending' }
    })
  }));

  await page.goto('/login.html?mode=signup');
  await page.locator('[data-role="retailer"]').click();
  await page.locator('#auth-email').fill('retailer@example.test');
  await page.locator('#auth-password').fill('safe-test-password');
  await page.locator('#gate-consent').check();
  const navigation = page.waitForURL((url) =>
    url.pathname === '/onboarding.html'
  );
  await page.getByRole('button', { name: 'CREATE ACCOUNT' }).click();
  await navigation;
  expect(submitted?.role).toBe('medical_shop');
});

test('pending accounts see approval status without a business onboarding form', async ({ page }) => {
  await page.route('**/api/me', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      user: {
        id: 'pending-user',
        email: 'pending@example.test',
        role: 'supplier',
        status: 'pending',
        onboardingSubmitted: false
      }
    })
  }));

  await page.goto('/onboarding.html');

  await expect(page.getByRole('heading', { name: 'Your application is pending approval' })).toBeVisible();
  await expect(page.getByText('An administrator must review and approve your account before portal access is enabled')).toBeVisible();
  await expect(page.locator('#onboarding-form')).toHaveCount(0);
  await expect(page.getByText('Tell us about your business')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
});

test('sign-in and sign-up show the current four benefit cards', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });

  for (const path of ['/login.html', '/login.html?mode=signup']) {
    await page.goto(path);
    const grid = page.locator('.auth-feature-grid');
    await expect(grid.locator('.auth-feature-card')).toHaveCount(4);
    const columnCount = await grid.evaluate((element) =>
      getComputedStyle(element).gridTemplateColumns.split(' ').length
    );
    expect(columnCount).toBe(2);
  }
});

test('password access is role-first and admin sign-up is unavailable', async ({ page }) => {
  await page.goto('/login.html');
  await expect(page.locator('#auth-password')).toBeHidden();
  await page.locator('[data-role="retailer"]').click();
  await expect(page.locator('#auth-password')).toBeVisible();

  await page.goto('/login.html?mode=signup');
  await expect(page.locator('[data-role="admin"]')).toBeHidden();
});

test('sign-in and sign-up page hides the shared navbar', async ({ page }) => {
  await page.route('**/api/auth/session', (route) => route.fulfill({
    status: 401,
    contentType: 'application/json',
    body: JSON.stringify({ error: 'Not signed in.' })
  }));
  await page.goto('/auth.html');

  await expect(page.locator('#site-header')).toBeHidden();
  await expect(page.locator('#primary-navigation')).toHaveCount(0);
});

test('the generic dashboard redirects to the signed-in role dashboard', async ({ page }) => {
  await mockAuthenticatedRole(page, 'medical_shop');

  await page.goto('/dashboard.html');

  await expect(page).toHaveURL(/\/medical-shop\/dashboard\.html$/);
});

test('retailer dashboard links to existing shop workflows', async ({ page }) => {
  await mockAuthenticatedRole(page, 'medical_shop');
  await page.goto('/medical-shop/dashboard.html');

  const main = page.locator('main');
  await expect(main.getByRole('heading', { name: 'Retailer dashboard' })).toBeVisible();
  await expect(main.getByRole('link', { name: 'Open medicine search' }))
    .toHaveAttribute('href', '/search.html');
  await expect(main.getByRole('link', { name: 'Open supplier map' }))
    .toHaveAttribute('href', '/map.html');
  await expect(main.getByRole('link', { name: 'Manage KYC' })).toHaveAttribute('href', '/kyc.html');
  await expect(main.getByRole('link', { name: 'View plans' }))
    .toHaveAttribute('href', '/subscription-plans.html');
  await expect(main).not.toContainText('under construction');
});

test('distributor dashboard counts its existing catalogue and retailer enquiries', async ({ page }) => {
  await mockAuthenticatedRole(page, 'supplier');
  await page.route('**/api/supplier/catalogue', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify([
      { isActive: true, medicineId: 'medicine-one' },
      { isActive: false, medicineId: 'medicine-two' },
      { isActive: true, medicineId: 'medicine-two' },
      { isActive: true, medicineId: 'medicine-three' }
    ])
  }));
  await page.route('**/api/billing/subscription', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      tier: 'Growth',
      skuLimit: 500,
      status: 'active',
      endDate: '2026-12-24T00:00:00.000Z'
    })
  }));
  await page.route('**/api/supplier/enquiries', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify([
      { status: 'new' },
      { status: 'quoted' },
      { status: 'new' }
    ])
  }));
  await page.goto('/supplier/dashboard.html');

  await expect(page.getByRole('heading', { name: 'Distributor dashboard' })).toBeVisible();
  await expect(page.locator('#active-sku-count')).toHaveText('3');
  await expect(page.locator('#new-enquiry-count')).toHaveText('2');
  await expect(page.locator('#total-enquiry-count')).toHaveText('3');
  await expect(page.locator('#subscription-status')).toHaveText('Growth · active');
  await expect(page.locator('#subscription-renewal')).toContainText('plan limit 500 active SKUs');
  await expect(page.locator('#subscription-renewal')).toContainText('Renewal is manual.');
  await expect(page.getByRole('link', { name: 'Manage catalogue' }))
    .toHaveAttribute('href', '/supplier/catalogue.html');
  await expect(page.getByRole('link', { name: 'Review enquiries' }))
    .toHaveAttribute('href', '/supplier/enquiries.html');
});

test('distributor dashboard shows unavailable summaries when an existing API fails', async ({ page }) => {
  await mockAuthenticatedRole(page, 'supplier');
  await page.route('**/api/supplier/catalogue', (route) => route.fulfill({
    status: 503,
    contentType: 'application/json',
    body: JSON.stringify({ error: 'Catalogue service is unavailable.' })
  }));
  await page.route('**/api/supplier/enquiries', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: '[]'
  }));
  await page.route('**/api/billing/subscription', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: 'null'
  }));
  await page.goto('/supplier/dashboard.html');

  await expect(page.locator('#active-sku-count')).toHaveText('Unavailable');
  await expect(page.locator('#new-enquiry-count')).toHaveText('0');
  await expect(page.locator('#total-enquiry-count')).toHaveText('0');
  await expect(page.getByRole('alert')).toContainText('Catalogue service is unavailable.');
});
