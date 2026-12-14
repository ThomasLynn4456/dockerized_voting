import assert from 'node:assert/strict';
import { test } from 'node:test';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json' },
});
let sequence = 0;
async function withFetch(mock, run) {
    const original = globalThis.fetch;
    globalThis.fetch = mock;
    try {
        const { default: apiFetch } = await import(`../src/services/apiFetch.js?test=${sequence++}`);
        await run(apiFetch);
    } finally {
        globalThis.fetch = original;
    }
}

test('GET passes through and concurrent writes share one CSRF request', async () => {
    let tokens = 0;
    const requests = [];
    await withFetch(async (url, options) => {
        if (url === '/api/auth/csrf') {
            tokens++;
            assert.equal(options.cache, 'no-store');
            return json({ token: 'secure-token', headerName: 'X-CSRF-TOKEN' });
        }
        requests.push({ url, options });
        return json({ ok: true });
    }, async apiFetch => {
        await apiFetch('/api/titles');
        await Promise.all(['POST', 'PUT', 'DELETE'].map(method => apiFetch('/api/titles', {
            method, headers: { 'Content-Type': 'application/json' }, body: '{}',
        })));
    });
    assert.equal(tokens, 1);
    assert.equal(requests.length, 4);
    assert.equal(requests[0].options.headers, undefined);
    for (const { options } of requests.slice(1)) {
        assert.equal(options.credentials, 'include');
        assert.equal(options.headers.get('X-CSRF-TOKEN'), 'secure-token');
        assert.equal(options.headers.get('Content-Type'), 'application/json');
        assert.equal(options.body, '{}');
    }
});

test('expired sessions refresh CSRF and retry only once', async () => {
    let tokens = 0;
    let writes = 0;
    await withFetch(async (url, options) => {
        if (url === '/api/auth/csrf') return json({ token: `token-${++tokens}`, headerName: 'X-CSRF-TOKEN' });
        writes++;
        assert.equal(options.headers.get('X-CSRF-TOKEN'), `token-${writes}`);
        return writes === 1 ? json({ code: 'INVALID_CSRF_TOKEN' }, 403) : json({ ok: true });
    }, async apiFetch => assert.equal((await apiFetch('/api/auth/login', { method: 'POST' })).status, 200));
    assert.equal(tokens, 2);
    assert.equal(writes, 2);

    writes = 0;
    await withFetch(async url => url === '/api/auth/csrf'
        ? json({ token: 'token', headerName: 'X-CSRF-TOKEN' })
        : (++writes, json({ code: 'INVALID_CSRF_TOKEN' }, 403)),
    async apiFetch => assert.equal((await apiFetch('/api/auth/login', { method: 'POST' })).status, 403));
    assert.equal(writes, 2);
});

test('rate limits and authorization failures never replay a write', async () => {
    for (const status of [429, 403]) {
        let writes = 0;
        await withFetch(async url => url === '/api/auth/csrf'
            ? json({ token: 'token', headerName: 'X-CSRF-TOKEN' })
            : (++writes, json({ message: 'Denied' }, status)),
        async apiFetch => assert.equal((await apiFetch('/api/teacher/tokens/batch', { method: 'POST' })).status, status));
        assert.equal(writes, 1);
    }
});

test('CSRF failure prevents the write and can recover on a later attempt', async () => {
    let tokens = 0;
    let writes = 0;
    await withFetch(async url => {
        if (url === '/api/auth/csrf') {
            return ++tokens === 1 ? json({}, 503) : json({ token: 'token', headerName: 'X-CSRF-TOKEN' });
        }
        writes++;
        return json({ ok: true });
    }, async apiFetch => {
        await assert.rejects(apiFetch('/api/titles', { method: 'POST' }), /secure session/);
        assert.equal(writes, 0);
        assert.equal((await apiFetch('/api/titles', { method: 'POST' })).status, 200);
    });
    assert.equal(tokens, 2);
    assert.equal(writes, 1);
});
