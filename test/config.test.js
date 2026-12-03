import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig keeps the credentials and trims the username', () => {
  const config = normalizeConfig({ username: ' me@example.com ', password: 'pw' });
  assert.equal(config.username, 'me@example.com');
  assert.equal(config.password, 'pw');
});

test('normalizeConfig coerces numeric strings and never polls faster than a minute', () => {
  assert.equal(normalizeConfig({ poll_frequency: '600' }).poll_frequency, 600);
  assert.equal(normalizeConfig({ poll_frequency: 5 }).poll_frequency, 60);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 120);
});
