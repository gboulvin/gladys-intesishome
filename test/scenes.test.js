import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { SCENE_TRIGGER_KEYS } from '../src/devices/index.js';
import { UID } from '../src/intesis.js';
import { configureFleet, resetFleet, sync } from '../src/devices/airConditioner.js';
import { normalizeConfig } from '../src/config.js';
import { createFakeClientFactory } from './fakeCloud.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const config = normalizeConfig({ username: 'me', password: 'pw' });
const declaration = (key) => manifest.scene_actions.find((a) => a.key === key);
let gladys;
let cloud;
let device;

beforeEach(async () => {
  resetFleet();
  gladys = createFakeGladys();
  cloud = createFakeClientFactory();
  configureFleet(config, cloud.factory);
  await sync(gladys, { force: true });
  device = gladys.externalIds('air-conditioner', '111').device;
});

function assertOutputsDeclared(key, outputs) {
  const declared = declaration(key).outputs.map((o) => o.key);
  for (const name of Object.keys(outputs)) {
    assert.ok(declared.includes(name), `output "${name}" is not declared, the core would drop it`);
  }
}

test('set_mode switches on and sets the mode', async () => {
  const outputs = await SCENE_ACTIONS.set_mode(gladys, {
    fields: { device, mode: 'heat' },
    config,
  });
  assert.deepEqual(outputs, { mode: 'heat' });
  assertOutputsDeclared('set_mode', outputs);
  assert.deepEqual(cloud.fake.sets, [
    { deviceId: '111', uid: UID.MODE, value: 1 },
    { deviceId: '111', uid: UID.POWER, value: 1 },
  ]);
});

test('set_mode off switches the unit off', async () => {
  await SCENE_ACTIONS.set_mode(gladys, { fields: { device, mode: 'off' }, config });
  assert.deepEqual(cloud.fake.sets, [{ deviceId: '111', uid: UID.POWER, value: 0 }]);
});

test('set_mode rejects an unknown mode and an unknown device', async () => {
  await assert.rejects(
    SCENE_ACTIONS.set_mode(gladys, { fields: { device, mode: 'x' }, config }),
    /Unknown mode/,
  );
  await assert.rejects(
    SCENE_ACTIONS.set_mode(gladys, { fields: { device: 'ext:none', mode: 'cool' }, config }),
    /Unknown air conditioner/,
  );
});

test('set_temperature sets the setpoint and returns it', async () => {
  const outputs = await SCENE_ACTIONS.set_temperature(gladys, {
    fields: { device, temperature: 22 },
    config,
  });
  assert.deepEqual(outputs, { setpoint: 22 });
  assertOutputsDeclared('set_temperature', outputs);
  assert.deepEqual(cloud.fake.sets, [{ deviceId: '111', uid: UID.SETPOINT, value: 220 }]);
});

test('refresh_units reads the cloud and counts the units', async () => {
  const outputs = await SCENE_ACTIONS.refresh_units(gladys, { fields: {}, config });
  assert.deepEqual(outputs, { units: 2 });
  assertOutputsDeclared('refresh_units', outputs);
});

test('trigger data only carries keys the trigger declares', async () => {
  const { setStatus } = await import('./fakeCloud.js');
  setStatus(cloud.fake, 111, UID.POWER, 0);
  await sync(gladys, { force: true });
  const [{ key, data }] = gladys.fake.sceneEvents;
  const trigger = manifest.scene_triggers.find((t) => t.key === key);
  const declared = [...trigger.fields, ...trigger.variables].map((f) => f.key);
  for (const [name, value] of Object.entries(data)) {
    assert.ok(declared.includes(name), `data.${name} is not declared, the core would drop it`);
    assert.ok(value === null || typeof value !== 'object');
  }
  assert.equal(data.device, device);
  assert.ok(SCENE_TRIGGER_KEYS.includes(key));
});
