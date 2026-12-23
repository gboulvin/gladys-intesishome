import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, readConfig, DEFAULT_CONFIG } from '../src/config.js';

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

test('readConfig keeps the configuration of the connection when Gladys refuses the read', async () => {
  const { createFakeGladys } = await import('@gladysassistant/integration-sdk/testing');
  const gladys = createFakeGladys({ config: { username: 'user@example.com' } });
  const read = gladys.getConfig.bind(gladys);
  let reads = 0;
  gladys.getConfig = async () => {
    reads += 1;
    if (reads > 1) {
      throw new Error('GET /config failed (503)');
    }
    return read();
  };
  await gladys.connect();
  const config = await readConfig(gladys);
  assert.equal(reads, 2);
  assert.equal(config.username, 'user@example.com');
});
