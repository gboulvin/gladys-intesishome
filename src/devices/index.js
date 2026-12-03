// -----------------------------------------------------------------------------
// Device registry: the dispatch helpers between the SDK handlers (index.js)
// and the air conditioner module. The devices are not static: they are the
// units of the IntesisHome account, discovered through the cloud.
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import {
  airConditioner,
  buildDevice,
  featureKeyOf,
  findUnit,
  listUnits,
  sendCommand,
  sync,
} from './airConditioner.js';

export const DEVICE_BLUEPRINTS = [airConditioner];

// Every scene trigger key the devices fire: each one must be declared in the
// manifest `scene_triggers` field, or the core answers 404 (see the tests).
export const SCENE_TRIGGER_KEYS = DEVICE_BLUEPRINTS.flatMap((bp) => bp.sceneTriggers ?? []);

/** Ask the cloud for the units, and build the discovery payload. */
export async function buildDiscoveredDevices(gladys) {
  await sync(gladys, { force: true });
  return listUnits().map((unit) => buildDevice(gladys, unit));
}

/** Run a Gladys command (`onSetValue`) on the unit that owns the feature. */
export async function setDeviceValue(gladys, device, feature, value) {
  if (!findUnit(gladys, device.external_id)) {
    await sync(gladys, { force: true });
  }
  const unit = findUnit(gladys, device.external_id);
  const featureKey = unit && featureKeyOf(gladys, unit, feature.external_id);
  if (!unit || !featureKey) {
    throw new Error(`Unknown device or feature ${feature.external_id}`);
  }
  return sendCommand(gladys, unit, featureKey, value);
}

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 120 s interval does not slip to 180 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

/**
 * Create the `onPoll` dispatcher. Gladys polls a device at most once a minute;
 * the slower interval the user chose (`poll_frequency`, seconds) is applied by
 * skipping the polls in between. One cloud read serves every unit.
 * Resolves `true` when the cloud was read, `false` when the poll was skipped.
 */
export function createPoller() {
  let lastRead;
  return async function pollDevice(gladys, device, config) {
    const now = Date.now();
    if (
      lastRead !== undefined &&
      now - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await sync(gladys, { force: true });
    lastRead = now;
    return true;
  };
}
