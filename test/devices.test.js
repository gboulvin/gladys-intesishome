import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { UID } from '../src/intesis.js';
import {
  AC_STATE_CHANGED_TRIGGER,
  AC_UNREACHABLE_TRIGGER,
  FEATURE,
  buildDevice,
  commandFor,
  configureFleet,
  listUnits,
  resetFleet,
  sync,
} from '../src/devices/airConditioner.js';
import { buildDiscoveredDevices, createPoller, setDeviceValue } from '../src/devices/index.js';
import { normalizeConfig } from '../src/config.js';
import { createFakeClientFactory, setStatus } from './fakeCloud.js';

const config = normalizeConfig({ username: 'me', password: 'pw' });
let gladys;
let cloud;

beforeEach(() => {
  resetFleet();
  gladys = createFakeGladys();
  cloud = createFakeClientFactory();
  configureFleet(config, cloud.factory);
});

test('discovery offers one device per unit, accepted by Gladys', async () => {
  const devices = await buildDiscoveredDevices(gladys);
  assert.equal(devices.length, 2);
  await gladys.publishDiscoveredDevices(devices);
  assert.equal(gladys.fake.discoveredDevices.length, 2);
  assert.equal(devices[0].external_id, gladys.externalIds('air-conditioner', '111').device);
});

test('every feature carries the columns Gladys needs to create it', () => {
  const device = buildDevice(gladys, { id: '111', name: 'Living room' });
  for (const feature of device.features) {
    const where = feature.name;
    assert.ok(feature.name, `${where}: name`);
    assert.ok(Number.isFinite(feature.min) && Number.isFinite(feature.max), `${where}: range`);
    assert.ok(feature.min <= feature.max, `${where}: min <= max`);
    assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
    assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
  }
});

test('a poll publishes the state of every unit, converted for Gladys', async () => {
  await sync(gladys, { force: true });
  const feature = gladys.externalIds('air-conditioner', '111').feature;
  assert.equal(gladys.fake.lastState(feature(FEATURE.POWER)), 1);
  assert.equal(gladys.fake.lastState(feature(FEATURE.MODE)), 1, 'cool');
  assert.equal(gladys.fake.lastState(feature(FEATURE.SETPOINT)), 21.5);
  assert.equal(gladys.fake.lastState(feature(FEATURE.AMBIENT)), 23.2);
  const other = gladys.externalIds('air-conditioner', '222').feature;
  assert.equal(gladys.fake.lastState(other(FEATURE.SETPOINT)), undefined, 'unavailable skipped');
});

test('two polls within seconds share one cloud read', async () => {
  await sync(gladys);
  await sync(gladys);
  assert.equal(cloud.fake.reads, 1);
});

test('a change of power or mode fires ac_state_changed, a setpoint change does not', async () => {
  await sync(gladys, { force: true });
  assert.equal(gladys.fake.sceneEvents.length, 0, 'first read is a baseline');
  setStatus(cloud.fake, 111, UID.SETPOINT, 230);
  await sync(gladys, { force: true });
  assert.equal(gladys.fake.sceneEvents.length, 0);
  setStatus(cloud.fake, 111, UID.MODE, 1);
  await sync(gladys, { force: true });
  assert.equal(gladys.fake.sceneEvents.length, 1);
  const [{ key, data }] = gladys.fake.sceneEvents;
  assert.equal(key, AC_STATE_CHANGED_TRIGGER);
  assert.deepEqual(data, {
    device: gladys.externalIds('air-conditioner', '111').device,
    name: 'Living room',
    power: 'on',
    mode: 'heat',
    setpoint: 23,
  });
});

test('a unit that stops reporting fires ac_unreachable once', async () => {
  await sync(gladys, { force: true });
  cloud.fake.body.status.status = cloud.fake.body.status.status.filter((s) => s.deviceId !== 222);
  await sync(gladys, { force: true });
  await sync(gladys, { force: true });
  const events = gladys.fake.sceneEvents.filter((e) => e.key === AC_UNREACHABLE_TRIGGER);
  assert.equal(events.length, 1);
  assert.equal(events[0].data.name, 'Bedroom');
});

test('a failing cloud read rejects, so the poll is reported as failed', async () => {
  cloud.fake.fail = new Error('down');
  await assert.rejects(sync(gladys, { force: true }), /down/);
});

test('commands translate to cloud data points', () => {
  assert.deepEqual(commandFor(FEATURE.POWER, 1), { uid: UID.POWER, raw: 1, state: 1 });
  assert.deepEqual(commandFor(FEATURE.MODE, 2), { uid: UID.MODE, raw: 1, state: 2 });
  assert.equal(commandFor(FEATURE.SETPOINT, 22.5).raw, 225);
  assert.equal(commandFor(FEATURE.FAN_SPEED, 3).raw, 3);
  assert.throws(() => commandFor(FEATURE.SETPOINT, 50), /out of range/);
  assert.throws(() => commandFor(FEATURE.MODE, 9), /Unknown mode/);
  assert.throws(() => commandFor(FEATURE.AMBIENT, 1), /read-only/);
});

test('onSetValue sends the command, publishes the state and fires no trigger', async () => {
  await sync(gladys, { force: true });
  const ids = gladys.externalIds('air-conditioner', '111');
  await setDeviceValue(
    gladys,
    { external_id: ids.device },
    { external_id: ids.feature(FEATURE.POWER) },
    0,
  );
  assert.deepEqual(cloud.fake.sets, [{ deviceId: '111', uid: UID.POWER, value: 0 }]);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.POWER)), 0);
  // The cloud now reports our own command: not an external change.
  setStatus(cloud.fake, 111, UID.POWER, 0);
  await sync(gladys, { force: true });
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('onSetValue refuses an unknown device and propagates cloud failures', async () => {
  await assert.rejects(
    setDeviceValue(gladys, { external_id: 'ext:x:air-conditioner:999' }, { external_id: 'x' }, 1),
    /Unknown device/,
  );
  const ids = gladys.externalIds('air-conditioner', '111');
  await sync(gladys, { force: true });
  cloud.fake.fail = new Error('cloud down');
  await assert.rejects(
    setDeviceValue(
      gladys,
      { external_id: ids.device },
      { external_id: ids.feature(FEATURE.POWER) },
      1,
    ),
    /cloud down/,
  );
});

test('the poller reads the cloud at the refresh interval of the config', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const poll = createPoller();
  const device = { external_id: 'x' };
  assert.equal(await poll(gladys, device, config), true);
  t.mock.timers.tick(60_000);
  assert.equal(await poll(gladys, device, config), false, 'before the 120 s interval');
  t.mock.timers.tick(60_000);
  assert.equal(await poll(gladys, device, config), true);
});

test('the poller retries a failed read at the next poll', async () => {
  const poll = createPoller();
  cloud.fake.fail = new Error('down');
  await assert.rejects(poll(gladys, { external_id: 'x' }, config));
  cloud.fake.fail = null;
  assert.equal(await poll(gladys, { external_id: 'x' }, config), true);
  assert.equal(listUnits().length, 2);
});
