import { readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const publicRoot = resolve('public');

function findHtmlPages(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return findHtmlPages(path);
    return entry.isFile() && entry.name.endsWith('.html') ? [relative(publicRoot, path)] : [];
  });
}

function roleForPage(path: string): 'admin' | 'supplier' | 'medical_shop' {
  const normalizedPath = path.replace(/\\/g, '/');
  if (normalizedPath.startsWith('admin/')) return 'admin';
  if (normalizedPath.startsWith('supplier/')) return 'supplier';
  return 'medical_shop';
}

const htmlPages = findHtmlPages(publicRoot).sort();
const chromeLessPages = new Set([
  'auth.html',
  'auth-redirect.html',
  'login.html',
  'signup.html',
  'onboarding.html'
]);

test('all public HTML pages load without theme controls', async ({ page }) => {
  let currentPage = '';
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/session') {
      if (['auth.html', 'auth-redirect.html', 'login.html', 'signup.html'].includes(currentPage)) {
        await route.fulfill({ status: 401, contentType: 'application/json', body: '{}' });
        return;
      }
      const user = {
        id: 'parity-audit-user',
        fullName: 'Parity Audit',
        role: roleForPage(currentPage),
        status: currentPage === 'onboarding.html' ? 'pending' : 'approved'
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ user })
      });
      return;
    }

    if (path === '/api/search') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      return;
    }

    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Backend disabled for static-page verification.' })
    });
  });

  for (const htmlPage of htmlPages) {
    currentPage = htmlPage;
    const response = await page.goto(`/${htmlPage}`, { waitUntil: 'domcontentloaded' });
    expect(response?.status(), htmlPage).toBe(200);
    if (!chromeLessPages.has(htmlPage)) {
      await expect(page.locator('#site-header'), htmlPage).toBeVisible();
    }
    await expect(page.locator('.theme-toggle'), htmlPage).toHaveCount(0);
    await expect(page.locator('.role-preview'), htmlPage).toHaveCount(0);
  }
});

test('password field stays visible before role selection in both auth modes', async ({ page }) => {
  await page.route('**/api/**', async (route) => {
    await route.fulfill({ status: 401, contentType: 'application/json', body: '{}' });
  });

  for (const query of ['', '?mode=signup']) {
    await page.goto(`/auth.html${query}`);
    await expect(page.locator('#auth-password')).toBeVisible();
    await expect(page.locator('.role-card[aria-pressed="true"]')).toHaveCount(0);
  }
});

test('site-wide copy deterrent blocks casual copying but keeps form fields selectable', async ({ page }) => {
  await page.goto('/index.html');
  const content = page.locator('main h1');
  await expect(content).toHaveCSS('user-select', 'none');

  const copyBlocked = await content.evaluate((element) => {
    const event = new ClipboardEvent('copy', { bubbles: true, cancelable: true });
    element.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(copyBlocked).toBe(true);

  const contextMenuBlocked = await content.evaluate((element) => {
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    element.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(contextMenuBlocked).toBe(true);

  await page.goto('/auth.html');
  await expect(page.locator('#auth-email')).toHaveCSS('user-select', 'text');
});

test('role preview pages are no longer available', async ({ request }) => {
  for (const route of [
    '/preview',
    '/preview.html?role=admin',
    '/preview?role=supplier',
    '/preview?role=medical_shop',
    '/preview/admin',
    '/preview/distributor',
    '/preview/retailer',
    '/preview/supplier',
    '/preview/medical-shop'
  ]) {
    const response = await request.get(route);
    expect(response.status(), route).toBe(404);
  }
});
