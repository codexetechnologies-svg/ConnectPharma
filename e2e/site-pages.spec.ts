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

test('all public HTML pages load the shared navbar and theme control', async ({ page }) => {
  let currentPage = '';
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
    const target = htmlPage === 'preview.html' ? '/preview.html?role=admin' : `/${htmlPage}`;
    const response = await page.goto(target, { waitUntil: 'domcontentloaded' });
    expect(response?.status(), htmlPage).toBe(200);
    await expect(page.locator('#site-header'), htmlPage).toBeVisible();
    await expect(page.locator('#site-header .theme-toggle:visible').first(), htmlPage).toBeVisible();
  }
});