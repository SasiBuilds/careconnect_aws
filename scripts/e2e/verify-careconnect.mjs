/**
 * Standalone CareConnect Playwright Browser Verification Script
 *
 * Usage:
 *   1. Ensure PostgreSQL / DATABASE_URL and CareConnect server are running on port 3000:
 *      npm run dev
 *   2. Execute in another terminal:
 *      npx -p playwright node scripts/e2e/verify-careconnect.mjs --base-url=http://127.0.0.1:3000
 */

import { chromium } from 'playwright';

const args = process.argv.slice(2);
const baseUrlArg = args.find((a) => a.startsWith('--base-url='));
const BASE_URL = (baseUrlArg ? baseUrlArg.split('=')[1] : 'http://127.0.0.1:3000').replace(/\/+$/, '');

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function checkLayout(page, label) {
  const overflow = await page.evaluate(() => {
    const docEl = document.documentElement;
    return docEl.scrollWidth > window.innerWidth + 2;
  });
  assert(!overflow, `Horizontal overflow detected on ${label}`);
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const runId = Date.now();
  const seniorEmail = `e2e.senior.${runId}@example.com`;
  const cgEmail = `e2e.caregiver.${runId}@example.com`;
  const volEmail = `e2e.volunteer.${runId}@example.com`;
  const password = 'E2eStrongPassword#2026';

  const consoleErrors = [];
  const pageErrors = [];
  const serverErrors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 500 && !res.url().includes('/api/ai-assistant')) {
        serverErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    // 1. Landing Page & Language Toggle
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await checkLayout(page, 'Landing Desktop');

    await page.getByRole('button', { name: 'EN' }).first().click();
    await page.getByText('Three Dedicated Modules').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: 'తెలుగు' }).first().click();
    await page.getByText('మూడు ప్రత్యేక విభాగాలు').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: 'हिन्दी' }).first().click();
    await page.getByText('तीन समर्पित पोर्टल').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: 'EN' }).first().click();

    // Mobile layout check on landing
    await page.setViewportSize({ width: 390, height: 844 });
    await checkLayout(page, 'Landing Mobile');
    await page.setViewportSize({ width: 1440, height: 900 });

    // 2. Senior Registration, Session Persistence, Check-in, Invite Code, Volunteer Request
    await page.getByRole('button', { name: 'Get Started' }).click();
    await page.getByLabel('Full Name').fill('Lakshmi Narayana');
    await page.getByLabel('Email address').fill(seniorEmail);
    await page.getByLabel('Phone number').fill('+919848090001');
    await page.locator('#reg-password').fill(password);
    await page.locator('#reg-language').selectOption('en');
    await page.getByRole('button', { name: /Create Account/i }).click();

    await page.getByText('Senior Dashboard').waitFor({ timeout: 10000 });
    await checkLayout(page, 'Senior Dashboard Desktop');

    // Refresh persistence check
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByText('Senior Dashboard').waitFor({ timeout: 10000 });

    // Generate invite code for caregiver
    await page.getByRole('button', { name: /Generate Link Code/i }).click();
    const codeSpan = page.locator('span.tracking-widest').first();
    await codeSpan.waitFor({ timeout: 5000 });
    const inviteCode = (await codeSpan.textContent())?.trim() || '';
    assert(inviteCode.length >= 6, 'Senior invite code should be generated');

    // Senior requests volunteer help using 1-tap preset
    await page.getByPlaceholder(/Need 2L milk and BP tablets/i).fill('Deliver Telma 40mg');
    await page.getByRole('button', { name: /Medicine Pickup/i }).click();
    await page.getByText('Medicine Refill Pickup from Pharmacy').waitFor({ timeout: 5000 });

    // Sign out Senior
    await page.getByRole('button', { name: 'Exit' }).click();
    await page.getByRole('button', { name: 'Sign In' }).waitFor({ timeout: 5000 });

    // 3. Caregiver Registration, Link Redemption, Add Medicine, Doctor Summary
    await page.getByRole('button', { name: 'Open as Family' }).click();
    await page.getByLabel('Full Name').fill('Sita Devi');
    await page.getByLabel('Email address').fill(cgEmail);
    await page.locator('#reg-password').fill(password);
    await page.locator('#reg-language').selectOption('en');
    await page.getByRole('button', { name: /Create Account/i }).click();

    await page.getByText("Link Your Parent's Account").waitFor({ timeout: 10000 });
    await page.getByPlaceholder('e.g. A7K9P2').fill(inviteCode);
    await page.getByRole('button', { name: /Link Senior Dashboard/i }).click();
    await page.getByText('Lakshmi Narayana').waitFor({ timeout: 10000 });

    // Caregiver adds prescription
    await page.getByRole('button', { name: /Add Prescription/i }).click();
    await page.getByPlaceholder('e.g. Amlodipine 5mg').fill('Telma 40mg');
    await page.getByPlaceholder('e.g. 5 mg / 1 tablet').fill('1 tablet');
    await page.getByRole('button', { name: /Save Prescription/i }).click();
    await page.getByText('Telma 40mg').waitFor({ timeout: 5000 });

    // Caregiver opens & closes Doctor Visit Summary via Escape key
    await page.getByRole('button', { name: /Doctor Visit Summary/i }).click();
    await page.getByText('CareConnect Clinical Brief').waitFor({ timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.getByText('CareConnect Clinical Brief').waitFor({ state: 'detached', timeout: 5000 });

    await page.getByRole('button', { name: 'Exit' }).click();

    // 4. Volunteer Registration & Task Workflow
    await page.getByRole('button', { name: 'Open as Volunteer' }).click();
    await page.getByLabel('Full Name').fill('Karthik Volunteer');
    await page.getByLabel('Email address').fill(volEmail);
    await page.locator('#reg-password').fill(password);
    await page.locator('#reg-language').selectOption('en');
    await page.getByPlaceholder(/Banjara Hills/i).fill('Hyderabad');
    await page.getByRole('button', { name: /Create Account/i }).click();

    await page.getByText('Volunteer Dashboard').waitFor({ timeout: 10000 });
    await checkLayout(page, 'Volunteer Dashboard Desktop');

    // Accept and complete the senior's task if visible
    const acceptBtn = page.getByRole('button', { name: /Accept Request/i }).first();
    if (await acceptBtn.isVisible().catch(() => false)) {
      await acceptBtn.click();
      await page.getByRole('button', { name: /Start Assistance/i }).first().click();
      await page.getByRole('button', { name: /Mark Completed/i }).first().click();
    }

    assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join('; ')}`);
    assert(pageErrors.length === 0, `Page errors: ${pageErrors.join('; ')}`);
    assert(serverErrors.length === 0, `Server 5xx errors: ${serverErrors.join('; ')}`);

    console.log('CareConnect E2E browser verification completed successfully.');
    await context.close();
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('E2E verification failed:', err);
  process.exit(1);
});
