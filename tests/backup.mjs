import assert from 'node:assert/strict';
import worker from '../worker.js';

const originalFetch = globalThis.fetch;
const originalLog = console.log;
const originalError = console.error;
const calls = [];
const savedSha = 'verified-backup-blob-sha';
globalThis.fetch = async (url, options = {}) => {
  calls.push({ url: String(url), method: options.method || 'GET', body: options.body || null });
  if (!options.method) return calls.length === 1 ? new Response(JSON.stringify({ message: 'not found' }), { status: 404 }) : new Response(JSON.stringify({ sha: savedSha }), { status: 200 });
  if (options.method === 'PUT') {
    return new Response(JSON.stringify({ content: { sha: savedSha }, commit: { sha: 'backup-commit-sha' } }), { status: 201 });
  }
  return new Response(JSON.stringify({ sha: savedSha }), { status: 200 });
};
console.log = () => {};
console.error = (...args) => { throw new Error('Unexpected backup error: ' + args.map(String).join(' ')); };

try {
  const statements = [];
  const env = {
    GITHUB_TOKEN: 'test-token',
    BACKUP_KEY: '0123456789abcdef0123456789abcdef',
    DB: {
      prepare(sql) {
        statements.push(sql);
        return {
          bind() { return this; },
          async run() { return { success: true }; },
          async all() { return { results: [{ id: 'user-1', email: 'test@example.com', data_json: '{"version":1}' }] }; }
        };
      }
    }
  };
  let scheduledWork;
  worker.scheduled({}, env, { waitUntil(promise) { scheduledWork = promise; } });
  await scheduledWork;
  assert.equal(calls.length, 3, 'backup should read, write, then verify the stored file');
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[1].method, 'PUT');
  assert.equal(calls[2].method, 'GET');
  assert.match(calls[1].body, /Automated encrypted user data backup/);
  assert.ok(statements.some(sql => sql.includes('DELETE FROM sessions')));
  assert.ok(statements.some(sql => sql.includes('DELETE FROM auth_attempts')));
  process.stdout.write('PASS: scheduled encrypted backup writes to GitHub and verifies the persisted blob SHA\n');
} finally {
  globalThis.fetch = originalFetch;
  console.log = originalLog;
  console.error = originalError;
}
