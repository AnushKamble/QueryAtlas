/**
 * End-to-End Playwright test against the live QueryAtlas Docker Compose stack (http://localhost:8080).
 * Uses system Google Chrome via Playwright (`channel: 'chrome'`).
 */
import { chromium } from 'playwright';

const BASE_URL = process.env.PLANSCOPE_URL || 'http://localhost:8080';

async function main() {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
  });

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  try {
    console.log('1. Loading QueryAtlas Overview...');
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByText(/PG 16\.4 · LIVE SANDBOX/i).waitFor({ timeout: 10000 });
    await page.getByText(/Read the shape/i).waitFor({ timeout: 10000 });

    console.log('2. Starting Guided Demo -> Query Lab + Spotlight Walkthrough...');
    await page.getByRole('button', { name: /Open scenario/i }).first().click();
    await page.waitForURL(/\/lab/, { timeout: 10000 });
    await page.getByTestId('run-status-chip').filter({ hasText: 'Complete' }).waitFor({ timeout: 25000 });
    await page.getByRole('dialog', { name: /Guided plan walkthrough spotlight/i }).waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: 'Exit walkthrough' }).click();

    console.log('3. Inspecting Seq Scan plan node...');
    await page.getByText('Seq Scan').first().click();
    await page.getByText(/What it does/i).waitFor({ timeout: 5000 });
    await page.getByText(/cost units/i).first().waitFor({ timeout: 5000 });

    console.log('4. Switching Performance, Scale Explorer, SQL & Raw JSON tabs...');
    await page.getByRole('tab', { name: /Performance/i }).click();
    await page.getByText(/Estimated vs\. Actual Rows per Node/i).waitFor({ timeout: 5000 });
    await page.getByRole('tab', { name: /Scale Explorer/i }).click();
    await page.getByText(/Measured Dataset Scale Explorer/i).waitFor({ timeout: 5000 });
    await page.getByRole('tab', { name: /^SQL$/i }).click();
    await page.getByText(/SQL Template/i).waitFor({ timeout: 5000 });
    await page.getByRole('tab', { name: /Raw JSON/i }).click();
    await page.getByText(/Unmodified PostgreSQL EXPLAIN/i).waitFor({ timeout: 5000 });
    await page.getByRole('tab', { name: /Plan Explorer/i }).click();

    console.log('5. Toggling index profile and rerunning...');
    await page.getByLabel('Index Profile').selectOption('customer_date_index');
    await page.getByTestId('stale-config-banner').waitFor({ timeout: 5000 });
    await page.getByTestId('run-scenario-btn').click();
    await page.getByTestId('run-status-chip').filter({ hasText: 'Complete' }).waitFor({ timeout: 25000 });
    await page.getByText('Index Scan').first().waitFor({ timeout: 5000 });

    console.log('6. Opening Comparison Studio...');
    await page.getByRole('link', { name: /Compare w\/ previous/i }).click();
    await page.waitForURL(/\/compare/, { timeout: 10000 });
    await page.getByText(/What Changed in the Plan/i).waitFor({ timeout: 10000 });

    console.log('7. Checking Selectivity Playground in Scenarios...');
    await page.getByRole('link', { name: 'Scenarios' }).click();
    await page.waitForURL(/\/scenarios/, { timeout: 10000 });
    await page.getByRole('link', { name: /Playground & SQL/i }).click();
    await page.getByText(/Selectivity Playground/i).waitFor({ timeout: 10000 });

    console.log('8. Checking Experiment History & Learning Center...');
    await page.getByRole('link', { name: 'Experiments' }).click();
    await page.waitForURL(/\/experiments/, { timeout: 10000 });
    await page.getByRole('link', { name: 'Inspect' }).first().click();
    await page.waitForURL(/\/experiments\/run-/, { timeout: 10000 });

    await page.getByRole('link', { name: 'Learn' }).click();
    await page.waitForURL(/\/learn/, { timeout: 10000 });
    await page.getByText(/PostgreSQL Plan Operator Glossary/i).waitFor({ timeout: 5000 });

    console.log('ALL QUERYATLAS E2E CHECKS PASSED!');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
