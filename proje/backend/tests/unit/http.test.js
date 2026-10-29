import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../../src/app.js';
async function serve(t, dependencies) {
  const server = createApp(dependencies).listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections?.(); }));
  return `http://127.0.0.1:${server.address().port}`;
}
test('Liveness does not claim database readiness; existing URLs remain', async t => {
  const base = await serve(t, { databaseCheck: async () => ({ configured: false, connected: false }),
    readinessCheck: async () => ({ configured: false, connected: false, migrationsReady: false }) });
  for (const route of ['/api/health', '/api/v1/health/live']) {
    const r = await fetch(base + route); assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'no-store');
  }
  assert.equal((await fetch(base + '/api/health/db')).status, 503);
  assert.equal((await fetch(base + '/api/v1/health/ready')).status, 503);
  assert.equal((await fetch(base + '/api/v1/users/users')).status, 501);
});
test('Readiness requires both connection and migration', async t => {
  const base = await serve(t, { readinessCheck: async () => ({ connected: true, migrationsReady: true, configured: true }) });
  assert.equal((await fetch(base + '/api/v1/health/ready')).status, 200);
});
test('Express 4 async errors are caught; response does not leak a database error', async t => {
  const base = await serve(t, { databaseCheck: async () => { throw new Error('postgresql://secret:password@host/private'); } });
  const r = await fetch(base + '/api/health/db'); const body = await r.json();
  assert.equal(r.status, 500); assert.equal(body.error, 'INTERNAL_SERVER_ERROR'); assert.ok(body.requestId);
  assert.ok(!JSON.stringify(body).includes('password'));
});
test('Invalid JSON and oversized input receive correct HTTP statuses', async t => {
  const base = await serve(t, {});
  const options = body => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  assert.equal((await fetch(base + '/api/v1/test', options('{broken'))).status, 400);
  assert.equal((await fetch(base + '/api/v1/test', options(JSON.stringify({ data: 'x'.repeat(1024 * 1024) })))).status, 413);
});
