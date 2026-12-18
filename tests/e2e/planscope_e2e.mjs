/**
 * End-to-End Playwright test against the live PlanScope Docker Compose stack (http://localhost:8080).
 * Uses system Google Chrome via Playwright (`channel: 'chrome'`).
 */
import assert from 'node:assert/strict';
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
    console.log('1. Loading Overview...');
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByText(/PG 16\.4 · LIVE SANDBOX/i).waitFor({ timeout: 10000 });

    console.log('2. Starting Guided Demo...');
    await page.getByRole('button', { name: /Start guided experiment/i }).click();
    await page.waitForURL(/\/lab/, { timeout: 10000 });
    await page.getByTestId('run-status-chip').getByText('Complete').waitFor({ timeout: 20000 });

    console.log('3. Inspecting Seq Scan plan node...');
    await page.getByText('Seq Scan').first().click();
    await page.getByText(/cost units/i).first().waitFor({ timeout: 5000 });

    console.log('4. Switching Metrics & Raw JSON tabs...');
    await page.getByRole('tab', { name: /Metrics & Charts/i }).click();
    await page.getByText(/Estimated vs\. Actual Rows per Node/i).waitFor({ timeout: 5000 });
    await page.getByRole('tab', { name: /Raw JSON/i }).click();
    await page.getByText(/Unmodified PostgreSQL EXPLAIN/i).waitFor({ timeout: 5000 });
    await page.getByRole('tab', { name: /Plan Tree/i }).click();

    console.log('5. Toggling index profile and rerunning...');
    await page.getByRole('button', { name: /Composite Index: orders/i }).click();
    await page.getByTestId('stale-config-banner').waitFor({ timeout: 5000 });
    await page.getByTestId('run-scenario-btn').click();
    await page.getByTestId('run-status-chip').getByText('Complete').waitFor({ timeout: 20000 });
    await page.getByText('Index Scan').first().waitFor({ timeout: 5000 });

    console.log('6. Comparing baseline vs indexed runs...');
    await page.getByRole('link', { name: /Compare w\/ previous/i }).click();
    await page.waitForURL(/\/compare/, { timeout: 10000 });
    await page.getByText(/Execution Time Delta/i).waitFor({ timeout: 10000 });

    console.log('7. Checking Experiment History & Detail...');
    await page.getByRole('link', { name: 'Experiments' }).click();
    await page.waitForURL(/\/experiments/, { timeout: 10000 });
    await page.getByRole('link', { name: 'Inspect' }).first().click();
    await page.waitForURL(/\/experiments\/run-/, { timeout: 10000 });

    console.log('8. Checking Learning Center...');
    await page.getByRole('link', { name: 'Learn' }).click();
    await page.waitForURL(/\/learn/, { timeout: 10000 });
    await page.getByText(/PostgreSQL Plan Operator Glossary/i).waitFor({ timeout: 5000 });

    console.log('ALL E2E CHECKS PASSED!');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
