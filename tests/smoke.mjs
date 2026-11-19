import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const server = spawn('python3', ['-m', 'http.server', '4173', '--bind', '127.0.0.1'], { stdio: 'ignore' });
let browser;
try {
  await new Promise(resolve => setTimeout(resolve, 800));
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await context.addInitScript(() => localStorage.setItem('life-evolution-session-v1', 'smoke-test-session'));
  await context.route('**/api/**', route => {
    const url = route.request().url();
    const method = route.request().method();
    let body = {};
    if (url.endsWith('/api/auth/me')) body = { user: { id: 'smoke-user', email: 'smoke@example.com' } };
    else if (url.endsWith('/api/sync') && method === 'GET') body = { data: null, updatedAt: 0 };
    else if (url.endsWith('/api/sync') && method === 'PUT') body = { ok: true, updatedAt: Date.now() };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept().catch(() => {}));
  await page.goto('http://127.0.0.1:4173', { waitUntil: 'domcontentloaded' });
  await page.locator('.app-shell:not([hidden])').waitFor();
  await page.locator('[data-page="home"].active').waitFor();

  const appSource = await (await import('node:fs/promises')).readFile('app.js', 'utf8');
  const referencedIds = [...new Set([...appSource.matchAll(/\$\('([^']+)'\)/g)].map(match => match[1]))];
  const missingIds = await page.evaluate(ids => ids.filter(id => !document.getElementById(id)), referencedIds);
  assert.deepEqual(missingIds, [], 'Every app.js element reference must exist in index.html');

  assert.match(await page.locator('#todayLabel').innerText(), /\d{4}/);
  assert.equal(await page.locator('.bottom-nav [data-nav].active').getAttribute('data-nav'), 'home');

  await page.locator('.bottom-nav [data-nav="plan"]').click();
  await page.locator('#taskTitle').fill('完成新版本测试');
  await page.locator('#taskForm button[type="submit"]').click();
  assert.equal(await page.locator('#taskList .list-row').count(), 1);
  await page.locator('#taskList [data-toggle="task"]').click();
  assert.equal(await page.locator('#taskList .list-row.completed').count(), 1);

  await page.locator('#habitName').fill('睡前阅读');
  await page.locator('#habitForm button[type="submit"]').click();
  assert.equal(await page.locator('#habitList .list-row').count(), 1);
  await page.locator('#habitList [data-toggle="habit"]').click();
  assert.match(await page.locator('#habitList').innerText(), /今天已打卡/);

  await page.locator('.bottom-nav [data-nav="health"]').click();
  await page.locator('#workoutMinutes').fill('35');
  await page.locator('#workoutType').fill('力量训练');
  await page.locator('#workoutForm button[type="submit"]').click();
  assert.equal(await page.locator('#workoutList .list-row').count(), 1);
  await page.locator('#bodyWeight').fill('68.5');
  await page.locator('#bodyForm button[type="submit"]').click();
  assert.match(await page.locator('#latestWeight').innerText(), /68\.5/);

  await page.locator('.bottom-nav [data-nav="finance"]').click();
  await page.locator('#financeAmount').fill('28.50');
  await page.locator('#financeCategory').fill('餐饮');
  await page.locator('#financeNote').fill('午餐');
  await page.locator('#financeForm button[type="submit"]').click();
  assert.match(await page.locator('#monthExpense').innerText(), /28\.50/);
  assert.equal(await page.locator('#financeList .list-row').count(), 1);

  await page.locator('.bottom-nav [data-nav="more"]').click();
  await page.locator('[data-page="more"] [data-nav="journal"]').click();
  await page.locator('#journalText').fill('今天完成了筑的新版本核心测试。');
  await page.locator('#journalForm button[type="submit"]').click();
  assert.equal(await page.locator('#journalList .journal-card').count(), 1);
  await page.locator('#journalList details summary').click();
  assert.match(await page.locator('#journalList').innerText(), /今天完成了筑/);

  await page.locator('[data-nav="more"]').first().click();
  await page.locator('[data-page="more"] [data-nav="learning"]').click();
  await page.locator('#learningTopic').fill('产品设计');
  await page.locator('#learningMinutes').fill('25');
  await page.locator('#learningForm button[type="submit"]').click();
  assert.equal(await page.locator('#learningList .list-row').count(), 1);

  await page.locator('[data-nav="more"]').first().click();
  await page.locator('[data-page="more"] [data-nav="life"]').click();
  await page.locator('#lifeTitle').fill('购买日用品');
  await page.locator('#lifeForm button[type="submit"]').click();
  assert.equal(await page.locator('#lifeList .list-row').count(), 1);
  await page.locator('#lifeList [data-toggle="life"]').click();
  assert.equal(await page.locator('#lifeList .list-row.completed').count(), 1);

  await page.locator('#myBtn').click();
  assert.equal(await page.locator('#profileDrawer.open').count(), 1);
  await page.locator('#profileName').fill('筑测试用户');
  await page.locator('#profileGoal').fill('持续把生活过好');
  await page.locator('#profileSave').click();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('life-evolution-v1')));
  assert.equal(stored.zhuSchema, 1);
  assert.equal(stored.profile.name, '筑测试用户');
  assert.equal(stored.tasks.length, 1);
  assert.equal(stored.habits[0].checks.length, 1);
  assert.equal(stored.workouts.length, 1);
  assert.equal(stored.transactions.length, 1);
  assert.equal(stored.journal.length, 1);
  assert.equal(stored.learning.length, 1);
  assert.equal(stored.life.length, 1);

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportData').click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /zhu-data-.*\.json/);
  assert.deepEqual(errors, [], 'Browser must not report uncaught JavaScript errors');
  console.log('Zhu browser smoke tests passed.');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
