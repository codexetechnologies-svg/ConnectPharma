import { expect, test } from '@playwright/test';

test('local navbar offers all role previews without signing in', async ({ page }) => {
  await page.goto('/');

  const trigger = page.getByRole('button', { name: 'Open local preview roles' });
  await expect(trigger).toBeVisible();
  await trigger.click();

  await expect(page.getByRole('group', { name: 'Local preview roles' }).getByRole('link'))
    .toHaveText(['Admin', 'Retailer', 'Dealer']);

  for (const [label, role, heading] of [
    ['Admin', 'admin', 'Platform overview'],
    ['Retailer', 'medical_shop', 'Retailer dashboard'],
    ['Dealer', 'supplier', 'Distributor dashboard']
  ]) {
    await page.goto('/');
    await page.getByRole('button', { name: 'Open local preview roles' }).click();
    await page.getByRole('group', { name: 'Local preview roles' })
      .getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/preview\\?role=${role}$`));
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await expect(page.getByRole('note')).toContainText('Local Preview');
  }
});

test('all preview portals work with database APIs unavailable', async ({ page }) => {
  const unexpectedApiRequests: string[] = [];
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/local-preview-config') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ enabled: true })
      });
      return;
    }
    unexpectedApiRequests.push(path);
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Database is not configured.', code: 'database_not_configured' })
    });
  });

  const previews = [
    ['/preview/admin', 'Platform overview'],
    ['/preview/distributor', 'Distributor dashboard'],
    ['/preview/retailer', 'Retailer dashboard']
  ];
  for (const [path, heading] of previews) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await expect(page.getByRole('note')).toContainText('Local Preview');
    await expect(page.locator('main')).not.toContainText('database_not_configured');
  }
  expect(unexpectedApiRequests).toEqual([]);
});

test('role previews remain available when the preview config endpoint is unavailable', async ({ page }) => {
  await page.route('**/api/local-preview-config', (route) => route.fulfill({ status: 503 }));
  await page.goto('/');

  const trigger = page.getByRole('button', { name: 'Open local preview roles' });
  await expect(trigger).toBeVisible();
  await trigger.click();
  await expect(page.getByRole('group', { name: 'Local preview roles' }).getByRole('link'))
    .toHaveText(['Admin', 'Retailer', 'Dealer']);
});

test('local preview navbar stays stable while config loads and across admin views', async ({ page }) => {
  await page.route('**/api/local-preview-config', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ enabled: true })
    });
  });

  await page.goto('/preview.html?role=admin&view=audit', { waitUntil: 'domcontentloaded' });

  const header = page.locator('#site-header');
  await expect(header).toHaveClass(/is-ready/);
  const headerNode = await header.elementHandle();
  const navLink = page.locator('#primary-navigation a').first();
  const navLinkNode = await navLink.elementHandle();
  await expect(page.locator('.role-preview-trigger')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Audit log', exact: true })).toBeVisible();

  const icon = await page.locator('.role-preview-trigger svg').boundingBox();
  const headerBounds = await header.boundingBox();
  if (!icon || !headerBounds || !headerNode || !navLinkNode) throw new Error('The preview header did not render.');
  expect(icon.width).toBeLessThanOrEqual(24);
  expect(icon.height).toBeLessThanOrEqual(24);
  expect(headerBounds.height).toBeLessThan(120);
  expect(await headerNode.evaluate((element) => element === document.querySelector('#site-header'))).toBe(true);
  expect(await navLinkNode.evaluate((element) => element === document.querySelector('#primary-navigation a'))).toBe(true);

  const views = [
    ['overview', 'Overview'], ['accounts', 'Accounts'], ['approvals', 'Approvals'],
    ['kyc', 'KYC review'], ['revenue', 'Revenue'], ['plans', 'Plans'],
    ['audit', 'Audit log'], ['search', 'Search'], ['coverage', 'Map']
  ];
  for (const [view, label] of views) {
    await page.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`[?&]view=${view}$`));
    await expect(page.locator('#primary-navigation a.active')).toHaveText(label);
    await expect(page.locator('#primary-navigation > a')).toHaveCount(10);
    await expect(page.locator('.role-preview-trigger')).toBeVisible();
  }
});

test('desktop navbar items do not shift when local preview config resolves', async ({ page }) => {
  await page.route('**/api/local-preview-config', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ enabled: true })
    });
  });

  for (const path of ['/', '/preview.html?role=admin&view=audit']) {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#site-header')).toHaveClass(/is-ready/);

    const positionsBefore = await page.locator('#primary-navigation').evaluate((nav) =>
      [...nav.querySelectorAll('a, .theme-toggle')]
        .filter((element) => element.getClientRects().length > 0)
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            key: element.getAttribute('href') || element.getAttribute('aria-label') || element.textContent?.trim() || '',
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height
          };
        })
    );

    await expect(page.locator('.role-preview-trigger')).toBeVisible();
    const positionsAfter = await page.locator('#primary-navigation').evaluate((nav) =>
      [...nav.querySelectorAll('a, .theme-toggle')]
        .filter((element) => element.getClientRects().length > 0 && !element.closest('.role-preview-menu'))
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            key: element.getAttribute('href') || element.getAttribute('aria-label') || element.textContent?.trim() || '',
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height
          };
        })
    );

    expect(positionsAfter).toHaveLength(positionsBefore.length);
    for (const before of positionsBefore) {
      const after = positionsAfter.find((item) => item.key === before.key);
      if (!after) throw new Error(`Navbar item ${before.key} should remain present.`);
      expect(Math.abs(after.x - before.x), `${before.key} horizontal shift`).toBeLessThan(1);
      expect(Math.abs(after.y - before.y), `${before.key} vertical shift`).toBeLessThan(1);
      expect(Math.abs(after.width - before.width), `${before.key} width shift`).toBeLessThan(1);
      expect(Math.abs(after.height - before.height), `${before.key} height shift`).toBeLessThan(1);
    }
  }
});

test('mobile and tablet menus do not reflow when local preview config resolves', async ({ page }) => {
  await page.route('**/api/local-preview-config', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ enabled: true })
    });
  });

  for (const width of [320, 390, 900]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/preview.html?role=admin&view=audit', { waitUntil: 'domcontentloaded' });
    await page.locator('.nav-toggle').click();

    const before = await page.locator('#primary-navigation').evaluate((nav) => ({
      height: nav.getBoundingClientRect().height,
      items: [...nav.querySelectorAll('a, .theme-toggle')]
        .filter((element) => element.getClientRects().length > 0)
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            key: element.getAttribute('href') || element.getAttribute('aria-label') || element.textContent?.trim() || '',
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height
          };
        })
    }));

    await expect(page.locator('.role-preview-trigger')).toBeVisible();
    const after = await page.locator('#primary-navigation').evaluate((nav) => ({
      height: nav.getBoundingClientRect().height,
      items: [...nav.querySelectorAll('a, .theme-toggle')]
        .filter((element) => element.getClientRects().length > 0 && !element.closest('.role-preview-menu'))
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            key: element.getAttribute('href') || element.getAttribute('aria-label') || element.textContent?.trim() || '',
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height
          };
        })
    }));

    expect(Math.abs(after.height - before.height), `${width}px menu height shift`).toBeLessThan(1);
    expect(after.items).toHaveLength(before.items.length);
    for (const item of before.items) {
      const current = after.items.find((candidate) => candidate.key === item.key);
      if (!current) throw new Error(`Navbar item ${item.key} should remain present.`);
      expect(Math.abs(current.x - item.x), `${width}px ${item.key} horizontal shift`).toBeLessThan(1);
      expect(Math.abs(current.y - item.y), `${width}px ${item.key} vertical shift`).toBeLessThan(1);
    }

    const trigger = await page.locator('.role-preview-trigger').boundingBox();
    const brand = await page.locator('.site-header .brand').boundingBox();
    if (!trigger || !brand) throw new Error('The mobile header did not render.');
    expect(trigger.x).toBeGreaterThanOrEqual(brand.x + brand.width);
    expect(trigger.y + trigger.height).toBeLessThanOrEqual(89);
  }
});
