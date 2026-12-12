import test from 'node:test';
import assert from 'node:assert/strict';

process.env.ALLOWED_EMAIL_DOMAINS = 'eximlogistics.in';
process.env.RATE_LIMIT_PER_10_MIN = '3';
const auth = await import('./server-auth.ts');

let fetchCalls = 0;
function mockTokenInfo(body: Record<string, unknown> | null, status = 200) {
  fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    return new Response(JSON.stringify(body ?? {}), { status });
  }) as typeof fetch;
}

test('rejects a request with no token', async () => {
  auth.resetAuthStateForTests();
  await assert.rejects(auth.verifyGoogleUser(undefined), (e: any) => e.status === 401);
});

test('accepts a company account and caches the check', async () => {
  auth.resetAuthStateForTests();
  mockTokenInfo({ email: 'Ravi@EximLogistics.in', email_verified: 'true', expires_in: '3000' });
  assert.equal(await auth.verifyGoogleUser('Bearer tok1'), 'ravi@eximlogistics.in');
  assert.equal(await auth.verifyGoogleUser('Bearer tok1'), 'ravi@eximlogistics.in');
  assert.equal(fetchCalls, 1, 'second call should come from the cache');
});

test('blocks an outside Gmail account with 403', async () => {
  auth.resetAuthStateForTests();
  mockTokenInfo({ email: 'stranger@gmail.com', email_verified: true, expires_in: 3000 });
  await assert.rejects(auth.verifyGoogleUser('Bearer tok2'), (e: any) => e.status === 403);
});

test('treats an invalid/expired token as 401', async () => {
  auth.resetAuthStateForTests();
  mockTokenInfo({ error: 'invalid_token' }, 400);
  await assert.rejects(auth.verifyGoogleUser('Bearer bad'), (e: any) => e.status === 401);
});

test('rate limit allows 3 then refuses the 4th', () => {
  auth.resetAuthStateForTests();
  auth.checkRateLimit('u@x');
  auth.checkRateLimit('u@x');
  auth.checkRateLimit('u@x');
  assert.throws(() => auth.checkRateLimit('u@x'), (e: any) => e.status === 429);
  auth.checkRateLimit('other@x'); // other users unaffected
});
