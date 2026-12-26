import { test, expect, Page } from '@playwright/test';

/**
 * Read-only smoke test. For each demo role: sign in, open every link in the side menu,
 * and fail on console errors, API 4xx/5xx, blank pages, or horizontal overflow
 * at desktop, tablet and mobile widths. It never creates, edits or deletes data.
 *
 * Run:  $env:E2E_PASSWORD='<demo password>'; npx playwright test
 */
const PASSWORD = process.env.E2E_PASSWORD;
const SCHOOL = process.env.E2E_SCHOOL_CODE ?? 'bright-future';

const ROLES = [
  { name: 'admin', login: '/admin/login', email: 'admin@school.edu' },
  { name: 'principal', login: '/admin/login', email: 'principal@school.edu' },
  { name: 'teacher', login: '/teacher/login', email: 'teacher@school.edu' },
  { name: 'student', login: '/student/login', email: 'student@school.edu' },
  { name: 'parent', login: '/parent/login', email: 'parent@school.edu' }
];

const SIZES = [
  { label: 'desktop', width: 1440, height: 900 },
  { label: 'tablet', width: 820, height: 1100 },
  { label: 'mobile', width: 390, height: 844 }
];

async function signIn(page: Page, loginPath: string, email: string) {
  await page.goto(loginPath);
  const code = page.locator('#school-code');
  if (await code.count()) await code.fill(SCHOOL);
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(PASSWORD!);
  await page.locator('button.submit-btn').click();
  await page.waitForURL(u => !/login/.test(u.pathname), { timeout: 20_000 });
}

for (const role of ROLES) {
  test.describe(role.name, () => {
    test.skip(!PASSWORD, 'Set E2E_PASSWORD to run');

    test(`${role.name}: every menu opens cleanly`, async ({ page }, info) => {
      const problems: string[] = [];
      let current = '';
      page.on('console', m => { if (m.type() === 'error') problems.push(`[${current}] console: ${m.text().slice(0, 200)}`); });
      page.on('pageerror', e => problems.push(`[${current}] exception: ${e.message.slice(0, 200)}`));
      page.on('response', r => {
        const u = r.url();
        if (u.includes('/api/') && r.status() >= 400) problems.push(`[${current}] ${r.status()} ${r.request().method()} ${new URL(u).pathname}`);
      });

      await page.setViewportSize({ width: SIZES[0].width, height: SIZES[0].height });
      await signIn(page, role.login, role.email);
      await page.waitForLoadState('networkidle');

      // Collect the in-app links from the navigation.
      const hrefs = await page.$$eval('nav a[href^="/"], aside a[href^="/"]', as =>
        [...new Set(as.map(a => (a as HTMLAnchorElement).getAttribute('href')!))]);
      expect(hrefs.length, 'the menu should list at least one page').toBeGreaterThan(0);

      for (const href of hrefs) {
        current = href;
        await page.goto(href);
        await page.waitForLoadState('networkidle');
        const body = (await page.locator('main, body').first().innerText()).trim();
        if (body.length < 20) problems.push(`[${href}] page looks blank`);

        for (const size of SIZES) {
          await page.setViewportSize({ width: size.width, height: size.height });
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          if (overflow > 4) problems.push(`[${href}] horizontal overflow ${overflow}px at ${size.label}`);
        }
        await page.setViewportSize({ width: SIZES[0].width, height: SIZES[0].height });
        const safe = href.replace(/[^a-z0-9]+/gi, '_');
        await page.screenshot({ path: `screens/${role.name}/${safe}.png`, fullPage: false });
      }

      if (problems.length) await info.attach('problems.txt', { body: problems.join('\n') });
      expect(problems, problems.join('\n')).toEqual([]);
    });
  });
}

test('a signed-out visitor is sent to a login page', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/login/);
});
