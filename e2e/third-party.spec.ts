import { test, expect, type Page } from '@playwright/test';
import { site, langOf } from './helpers/site';

// Fremde Anbieter erfahren vom Besuch erst nach einem Klick. Die Datenschutzerklärung sagt das zu.
function foreignHosts(page: Page): Set<string> {
  const hosts = new Set<string>();
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (/^https?:$/.test(u.protocol) && u.hostname !== 'localhost') hosts.add(u.hostname);
  });
  return hosts;
}

async function scrollThrough(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 40));
    }
  });
}

test('Kein Kontakt zu fremden Anbietern ohne Klick', async ({ page }, info) => {
  const s = site(info);
  await page.route('**/api/paypal/config', (r) =>
    r.fulfill({ json: { enabled: true, clientId: 'test-client', currency: 'EUR', env: 'sandbox' } }),
  );
  const hosts = foreignHosts(page);
  const digital = `/portfolio/${s.work.ordinal}/`;
  const en = langOf(info) === 'en';
  const category = en ? '/artwork/digital-art/' : '/werke/digitale-kunst/';
  const videosOnWork = en ? '/portfolio/atlantis-4-element-fire-2026/' : '/portfolio/atlantis-4-element-feuer-2026/';
  for (const path of [s.routes.home, s.routes.videos, s.routes.contact, category, digital, `/portfolio/${s.work.woodcut}/`, videosOnWork]) {
    const res = await page.goto(path);
    // Eine 404 würde den Test wertlos machen.
    expect(res?.status(), path).toBe(200);
    await expect(page.locator('link[rel="preconnect"], link[rel="dns-prefetch"]')).toHaveCount(0);
    await scrollThrough(page);
  }
  expect([...hosts]).toEqual([]);
});

test('Videos nennen YouTube und Google vor dem Klick', async ({ page }, info) => {
  const work = langOf(info) === 'en' ? 'atlantis-4-element-fire-2026' : 'atlantis-4-element-feuer-2026';
  for (const path of [site(info).routes.videos, `/portfolio/${work}/`]) {
    await page.goto(path);
    const note = page.getByTestId('youtube-note').first();
    await expect(note).toBeVisible();
    await expect(note).toContainText('YouTube (Google)');
  }
});

test('Karte lädt erst nach Klick, der Hinweis nennt Google', async ({ page }, info) => {
  await page.route('https://www.google.com/**', (r) => r.fulfill({ contentType: 'text/html', body: 'Karte' }));
  await page.goto(site(info).routes.contact);
  const box = page.getByTestId('click-to-load');
  await expect(box).toContainText('Google');
  await expect(box.locator('iframe')).toHaveCount(0);
  await page.getByTestId('click-to-load-button').click();
  await expect(box.locator('iframe')).toHaveAttribute('src', /google\.com\/maps\/embed/);
});
