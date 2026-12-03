import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import { configureFleet, resetFleet, sync } from '../src/devices/airConditioner.js';
import { AC_OVERVIEW_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { normalizeConfig } from '../src/config.js';
import { createFakeClientFactory } from './fakeCloud.js';

const config = normalizeConfig({ username: 'me', password: 'pw' });
const widget = WIDGETS[AC_OVERVIEW_WIDGET];
let gladys;
let cloud;

const getContent = () =>
  widget.get(gladys, { settings: {}, language: 'en', units: 'metric', config });

beforeEach(() => {
  resetFleet();
  gladys = createFakeGladys();
  cloud = createFakeClientFactory();
  configureFleet(config, cloud.factory);
});

test('the content is valid before any unit is known', async () => {
  assert.deepEqual(validateWidgetContent(await getContent()), []);
});

test('the content is valid with units, and its live tiles reference published features', async () => {
  await sync(gladys, { force: true });
  const content = await getContent();
  assert.deepEqual(validateWidgetContent(content), []);
  const featureIds = new Set(
    (await buildDiscoveredDevices(gladys)).flatMap((d) => d.features.map((f) => f.external_id)),
  );
  const tiles = content.components.filter((c) => c.device_feature);
  assert.ok(tiles.length > 0);
  for (const tile of tiles) {
    assert.ok(featureIds.has(tile.device_feature), `unknown feature ${tile.device_feature}`);
  }
});

test('the refresh button re-reads the cloud and answers a short toast', async () => {
  const content = await getContent();
  const button = content.components.find((c) => c.type === 'button');
  const message = await widget.action(gladys, { actionKey: button.action.key, params: {}, config });
  assert.ok(message.en && message.en.length <= 200);
  assert.equal(cloud.fake.reads, 1);
});

test('an unknown widget action fails, so the user sees the error', async () => {
  await assert.rejects(
    widget.action(gladys, { actionKey: 'nope', params: {}, config }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, Object.keys(WIDGETS));
});
