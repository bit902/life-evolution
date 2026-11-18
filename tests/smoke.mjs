import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const server = spawn('python3', ['-m', 'http.server', '4173', '--bind', '127.0.0.1'], { stdio: 'ignore' });
let browser;
try {
  await new Promise(resolve => setTimeout(resolve, 900));
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await context.addInitScript(() => localStorage.setItem('life-evolution-session-v1', 'test-session'));
  await context.route('**/api/**', route => {
    const url = route.request().url();
    const body = url.endsWith('/api/auth/me') ? { user: { id: 'test-user', email: 'test@example.com' } } : { data: null, ok: true };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept().catch(() => {}));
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

  await page.locator('#taskInput').fill('成就测试任务');
  await page.locator('#taskForm button[type=submit]').click();
  await page.locator('.task-item').filter({ hasText: '成就测试任务' }).locator('.task-check').click();
  assert.equal(await page.locator('.achievement-card.unlocked').count(), 1, 'First completed task should unlock the achievement');
  await page.locator('.task-item').filter({ hasText: '成就测试任务' }).locator('.delete-button').click();
  assert.equal(await page.locator('.achievement-card.unlocked').count(), 1, 'Unlocked achievements should remain unlocked after deleting a task');

  await page.locator('#taskInput').fill('<img src=x onerror=alert(1)>');
  await page.locator('#taskForm button[type=submit]').click();
  assert.equal(await page.locator('.task-item img').count(), 0, 'Task text must not become executable HTML');

  await page.locator('#backupBtn').click();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportBtn').click();
  const download = await downloadPromise;
  const backupPath = await download.path();
  const backup = JSON.parse(await fs.readFile(backupPath, 'utf8'));
  assert.equal(backup.version, 1);
  assert.equal(backup.journal[Object.keys(backup.journal)[0]], '自动化测试日记');

  await page.locator('#resetBtn').click();
  assert.equal(await page.locator('#taskCount').innerText(), '0 / 0 完成');
  await page.locator('#backupBtn').click();
  await page.locator('#importInput').setInputFiles(backupPath);
  await page.waitForFunction(() => document.querySelector('#journalInput')?.value === '自动化测试日记');
  assert.equal(await page.locator('#journalInput').inputValue(), '自动化测试日记');
  assert.equal(await page.locator('.task-item').count(), 2, 'Imported task list should be restored');

  await page.locator('#backupBtn').click();
  await page.locator('#importInput').setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{"version":1,"xp":"bad","tasks":[],"habits":[]}') });
  await page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('导入失败'));

  await page.locator('#importInput').setInputFiles({ name: 'bad-journal.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({version:1,xp:0,tasks:[],habits:[],journal:null,mood:{},stats:{body:1,mind:1,discipline:1,social:1,wealth:1}})) });
  await page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('导入失败'));

  const width = await page.evaluate(() => ({ body: document.body.scrollWidth, viewport: window.innerWidth }));
  assert.ok(width.body <= width.viewport, `Horizontal overflow: ${JSON.stringify(width)}`);
  assert.deepEqual(errors, [], 'Unexpected browser page errors');

  const corruptContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await corruptContext.addInitScript(() => localStorage.setItem('life-evolution-session-v1', 'test-session'));
  await corruptContext.route('**/api/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(route.request().url().endsWith('/api/auth/me') ? { user: { id: 'test-user', email: 'test@example.com' } } : { data: null }) }));
  const corruptPage = await corruptContext.newPage();
  const corruptErrors = [];
  corruptPage.on('pageerror', error => corruptErrors.push(error.message));
  await corruptPage.addInitScript(() => localStorage.setItem('life-evolution-v1', JSON.stringify({version:1,xp:0,tasks:[],habits:[],journal:null,mood:null,stats:null})));
  await corruptPage.goto('http://127.0.0.1:4173', { waitUntil: 'domcontentloaded' });
  assert.equal(await corruptPage.locator('#levelValue').innerText(), '1');
  assert.deepEqual(corruptErrors, [], 'Corrupt local storage must not crash the app');
  await corruptContext.close();

  const cappedContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await cappedContext.addInitScript(() => localStorage.setItem('life-evolution-session-v1', 'test-session'));
  await cappedContext.route('**/api/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(route.request().url().endsWith('/api/auth/me') ? { user: { id: 'test-user', email: 'test@example.com' } } : { data: null }) }));
  const cappedPage = await cappedContext.newPage();
  await cappedPage.addInitScript(() => localStorage.setItem('life-evolution-v1', JSON.stringify({version:1,xp:0,tasks:[],habits:[],journal:{},mood:{},stats:{body:99,mind:1,discipline:1,social:1,wealth:1},unlocked:[]})));
  await cappedPage.goto('http://127.0.0.1:4173', { waitUntil: 'domcontentloaded' });
  await cappedPage.locator('#taskInput').fill('属性上限测试');
  await cappedPage.locator('#taskCategory').selectOption('body');
  await cappedPage.locator('#taskForm button[type=submit]').click();
  await cappedPage.locator('.task-item').locator('.task-check').click();
  await cappedPage.locator('.task-item').locator('.task-check').click();
  assert.equal(await cappedPage.locator('#stat-body').innerText(), '99', 'Undo must not reduce a stat that was already capped');
  await cappedContext.close();

  const authContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await authContext.route('**/api/**', route => {
    const url = route.request().url();
    let body = { ok: true };
    if (url.endsWith('/api/auth/register')) body = { token: 'registration-test-token', user: { id: 'new-user', email: 'new@example.com' } };
    else if (url.endsWith('/api/sync') && route.request().method() === 'GET') body = { data: null };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  const authPage = await authContext.newPage();
  const authErrors = [];
  authPage.on('pageerror', error => authErrors.push(error.message));
  await authPage.goto('http://127.0.0.1:4173', { waitUntil: 'domcontentloaded' });
  assert.equal(await authPage.locator('#authScreen').isVisible(), true, 'New visitors should see the login screen');
  assert.equal(await authPage.locator('.app-shell').isVisible(), false, 'App data must stay hidden before login');
  await authPage.locator('#authSwitch').click();
  await authPage.locator('#authEmail').fill('new@example.com');
  await authPage.locator('#authPassword').fill('A-strong-test-password-123');
  await authPage.locator('#authSubmit').click();
  await authPage.locator('#levelValue').waitFor();
  assert.equal(await authPage.locator('#authScreen').isVisible(), false, 'Registration should enter the app after session creation');
  assert.deepEqual(authErrors, [], 'Registration flow should not throw browser errors');
  await authContext.close();

  console.log('PASS: registration flow, initialization, task XP award/reversal, habit XP award/reversal, journal persistence, mood selection, persistent achievements, XSS-safe task text, backup export/import, invalid backup rejection, corrupt local-storage recovery, capped-stat rollback, mobile overflow, no page errors');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
