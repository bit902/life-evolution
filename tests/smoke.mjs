import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const server = spawn('python3', ['-m', 'http.server', '4173', '--bind', '127.0.0.1'], { stdio: 'ignore' });
let browser;
try {
  await new Promise(resolve => setTimeout(resolve, 900));
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:4173', { waitUntil: 'domcontentloaded' });
  await page.locator('#levelValue').waitFor();
  assert.equal(await page.locator('#levelValue').innerText(), '1');
  assert.match(await page.locator('#taskCount').innerText(), /0 \/ 0/);

  await page.locator('#taskInput').fill('自动化测试任务');
  await page.locator('#taskForm button[type=submit]').click();
  await page.locator('.task-item').filter({ hasText: '自动化测试任务' }).locator('.task-check').click();
  assert.equal(await page.locator('#xpText').innerText(), '20 / 100');
  await page.locator('.task-item').filter({ hasText: '自动化测试任务' }).locator('.task-check').click();
  assert.equal(await page.locator('#xpText').innerText(), '0 / 100');

  await page.locator('.habit-item').first().locator('.habit-check').click();
  assert.equal(await page.locator('#xpText').innerText(), '10 / 100');
  await page.locator('.habit-item').first().locator('.habit-check').click();
  assert.equal(await page.locator('#xpText').innerText(), '0 / 100');

  await page.locator('#journalInput').fill('自动化测试日记');
  await page.locator('#saveJournalBtn').click();
  await page.reload({ waitUntil: 'domcontentloaded' });
  assert.equal(await page.locator('#journalInput').inputValue(), '自动化测试日记');

  await page.locator('#moodButtons button[data-mood="😊"]').click();
  assert.equal(await page.locator('#moodButtons button[data-mood="😊"]').evaluate(el => el.classList.contains('selected')), true);

  const width = await page.evaluate(() => ({ body: document.body.scrollWidth, viewport: window.innerWidth }));
  assert.ok(width.body <= width.viewport, `Horizontal overflow: ${JSON.stringify(width)}`);
  assert.deepEqual(errors, [], 'Unexpected browser page errors');
  console.log('PASS: initial render, task XP award/reversal, habit XP award/reversal, journal persistence, mood selection, mobile overflow, no page errors');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
