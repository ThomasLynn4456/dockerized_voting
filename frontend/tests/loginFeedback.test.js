import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOGIN_COOLDOWN_KEY, loginErrorMessage, loginRetryDelay, loginWaitLabel,
    readLoginCooldown, saveLoginCooldown } from '../src/utils/loginFeedback.js';

function limited(header, retryAfter) {
    return { response: { status: 429, data: { retryAfter },
        headers: new Headers(header === undefined ? {} : { 'Retry-After': header }) } };
}

test('login uses the server retry header before JSON and supports HTTP dates', () => {
    assert.equal(loginRetryDelay(limited('900', 60)), 900_000);
    const now = Date.UTC(2026, 11, 13, 10, 0, 0);
    assert.equal(loginRetryDelay(limited(new Date(now + 60_000).toUTCString(), 900), now), 60_000);
    assert.equal(loginRetryDelay(limited(new Date(now - 1000).toUTCString(), 900), now), 0);
    assert.equal(loginRetryDelay(limited('0', 900)), 0);
});

test('login safely handles missing or malformed retry information', () => {
    assert.equal(loginRetryDelay(limited(undefined, 120)), 120_000);
    assert.equal(loginRetryDelay(limited('invalid', '30')), 30_000);
    for (const value of [undefined, null, '', -1, 'invalid', Infinity]) {
        assert.equal(loginRetryDelay(limited(undefined, value)), 60_000);
    }
    assert.equal(loginRetryDelay({ response: { status: 401 } }), 0);
    assert.equal(loginRetryDelay(new Error('offline')), 0);
});

test('cooldown survives refresh, expires, and ignores invalid stored values', () => {
    const items = new Map();
    const storage = {
        getItem: key => items.get(key) ?? null,
        setItem: (key, value) => items.set(key, value),
        removeItem: key => items.delete(key),
    };
    saveLoginCooldown(storage, 901_000);
    assert.equal(readLoginCooldown(storage, 1000), 901_000);
    assert.equal(readLoginCooldown(storage, 901_000), 0);
    for (const value of ['invalid', 'Infinity', '-1', '']) {
        items.set(LOGIN_COOLDOWN_KEY, value);
        assert.equal(readLoginCooldown(storage, 1000), 0);
    }
    saveLoginCooldown(storage, 0);
    assert.equal(items.has(LOGIN_COOLDOWN_KEY), false);
});

test('disabled browser storage does not prevent login', () => {
    const storage = {
        getItem() { throw new Error('disabled'); },
        setItem() { throw new Error('disabled'); },
        removeItem() { throw new Error('disabled'); },
    };
    assert.equal(readLoginCooldown(storage), 0);
    assert.doesNotThrow(() => saveLoginCooldown(storage, 123));
    assert.doesNotThrow(() => saveLoginCooldown(storage, 0));
});

test('login feedback keeps credentials generic and formats the countdown', () => {
    assert.match(loginErrorMessage({ response: { status: 401 } }), /Incorrect username or password/);
    assert.match(loginErrorMessage({ response: { status: 429 } }), /Too many login attempts/);
    assert.match(loginErrorMessage({ response: { status: 503 } }), /temporarily unavailable/);
    assert.match(loginErrorMessage(new Error('offline')), /Could not connect/);
    assert.equal(loginWaitLabel(900), '15:00');
    assert.equal(loginWaitLabel(61), '1:01');
    assert.equal(loginWaitLabel(9), '0:09');
    assert.equal(loginWaitLabel(0), '0:00');
});
