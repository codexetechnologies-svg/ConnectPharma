import { expect, test } from '@playwright/test';

test('landing page presents the current Tamil Nadu marketplace and sample rate preview', async ({ page }) => {
  await page.goto('/');

  const bodyFont = await page.locator('body').evaluate((element) => getComputedStyle(element).fontFamily);
  expect(bodyFont).toContain('Inter Variable');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Tamil Nadu’s B2B Pharmaceutical Marketplace for Licensed Pharmacies & Stockists'
  );
  await expect(page.locator('.cp-hero-trust-pill')).toContainText('Tamil Nadu B2B Pharma Exchange');
  await expect(page.locator('.cp-hero-subtitle')).toContainText('Compare live PTR, PTS, bonus schemes, and batch expiry');
  await expect(page.getByRole('link', { name: 'Explore TN Wholesale Catalogue' })).toHaveAttribute('href', '/search.html');
  await expect(page.getByRole('link', { name: 'Verify Drug Licence & Join' })).toHaveAttribute(
    'href',
    '/login.html?mode=signup'
  );
  await expect(page.getByRole('heading', { name: 'Telmisartan 40mg Tablets' })).toBeVisible();
  await expect(page.locator('[data-offer-row]')).toHaveCount(3);
  await expect(page.locator('.cp-hero-preview-note')).toContainText('Illustrative sample rates');
  await expect(page.getByRole('heading', { name: 'Our Vision, Mission & Brand Story' })).toBeVisible();
  await expect(page.locator('.hero-pillars-section')).toContainText('COMPARE');
  await expect(page.locator('.hero-pillars-section')).toContainText('CONNECT');
  await expect(page.locator('.hero-pillars-section')).toContainText('GROW');
  await expect(page.getByRole('heading', { name: 'How the platform works' })).toBeVisible();

  const sectionOrder = await page.locator('main').evaluate((main) => {
    const hero = main.querySelector('.hero-landing');
    const story = main.querySelector('.brand-story-section');
    const howItWorks = main.querySelector('#how-it-works');
    return Boolean(hero && story && howItWorks &&
      hero.compareDocumentPosition(story) & Node.DOCUMENT_POSITION_FOLLOWING &&
      story.compareDocumentPosition(howItWorks) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(sectionOrder).toBe(true);
});

test('landing hero and sample rate preview fit the mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  const hero = await page.locator('.hero-landing').boundingBox();
  const heading = await page.getByRole('heading', { level: 1 }).boundingBox();
  if (!hero || !heading) throw new Error('The landing hero and heading must be visible.');

  expect(heading.x).toBeGreaterThanOrEqual(hero.x);
  expect(heading.x + heading.width).toBeLessThanOrEqual(hero.x + hero.width);
  await expect(page.getByRole('heading', { name: 'Telmisartan 40mg Tablets' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth));
});

test('required pages respond and are linked from the shared footer', async ({ page }) => {
  const requiredPages = [
    '/index.html',
    '/about.html',
    '/supplier-registration.html',
    '/medical-shop-registration.html',
    '/login.html',
    '/search.html',
    '/comparison-results.html',
    '/supplier/dashboard.html',
    '/medical-shop/dashboard.html',
    '/subscription-plans.html',
    '/payment.html',
    '/admin/dashboard.html',
    '/contact.html',
    '/terms.html',
    '/privacy-policy.html'
  ];

  for (const path of requiredPages) {
    const response = await page.request.get(path);
    expect(response.status(), path).toBe(200);
    expect(await response.text(), path).toContain('<html');
  }

  await page.goto('/');
  for (const path of requiredPages) {
    expect(await page.locator(`#site-footer a[href="${path}"]`).count(), path).toBeGreaterThan(0);
  }
});
