// -----------------------------------------------------------------------------
// Device type: AIR CONDITIONER (one Gladys device per Intesis unit).
//
// The units come from the IntesisHome cloud account: the `platformId` of the
// external ids is the unit id the cloud gives, never its (editable) name.
// Gladys polls each unit once a minute; every poll shares ONE cloud request
// (see `sync`), which publishes the states of the whole fleet and fires the
// scene triggers when a unit changed or went offline.
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import {
  UID,
  UNAVAILABLE,
  createClient,
  fromCelsius,
  toCelsius,
  toGladysMode,
  toIntesisMode,
} from '../intesis.js';

const DEVICE_TYPE = 'air-conditioner';

const logger = createLogger({ name: DEVICE_TYPE });

export const FEATURE = {
  POWER: 'power',
  MODE: 'mode',
  SETPOINT: 'setpoint',
  FAN_SPEED: 'fan-speed',
  AMBIENT: 'ambient-temperature',
};

// Scene trigger keys, as declared in the manifest `scene_triggers` field.
export const AC_STATE_CHANGED_TRIGGER = 'ac_state_changed';
export const AC_UNREACHABLE_TRIGGER = 'ac_unreachable';

// Gladys mode value -> the word shown to scene authors (trigger options).
export const MODE_NAMES = { 0: 'auto', 1: 'cool', 2: 'heat', 3: 'dry', 4: 'fan' };

export const SETPOINT_MIN = 10;
export const SETPOINT_MAX = 35;
const FAN_SPEED_MAX = 10;

// Two polls within this window share the same cloud answer.
const CACHE_MS = 10_000;

// ---------------------------------------------------------------------------
// Fleet: what the cloud last told us (in memory, rebuilt on every start).
// ---------------------------------------------------------------------------
let client = null;
let clientKey = '';
const units = new Map(); // unit id -> { id, name, values: Map<uid, raw>, online }
let lastSyncAt = 0;
let pending = null;

/** (Re)create the cloud client when the credentials changed. */
export function configureFleet(config, factory = createClient) {
  const key = `${config.username}\n${config.password}`;
  if (key !== clientKey || !client) {
    client = factory({ username: config.username, password: config.password });
    clientKey = key;
    lastSyncAt = 0;
  }
}

/** Test helper: forget everything. */
export function resetFleet() {
  client = null;
  clientKey = '';
  units.clear();
  lastSyncAt = 0;
  pending = null;
}

export const listUnits = () => [...units.values()];

function snapshot(unit) {
  const rawMode = unit.values.get(UID.MODE);
  return {
    power: unit.values.get(UID.POWER),
    mode: rawMode === undefined ? undefined : toGladysMode(rawMode),
    setpoint: toCelsius(unit.values.get(UID.SETPOINT) ?? UNAVAILABLE),
    ambient: toCelsius(unit.values.get(UID.AMBIENT) ?? UNAVAILABLE),
    fanSpeed: unit.values.get(UID.FAN_SPEED),
  };
}
export const unitSnapshot = snapshot;

function ids(gladys, unitId) {
  return gladys.externalIds(DEVICE_TYPE, unitId);
}

/** The unit behind a Gladys device external_id, if we know it. */
export function findUnit(gladys, externalId) {
  return listUnits().find((unit) => ids(gladys, unit.id).device === externalId);
}

/**
 * Read the cloud (at most once per CACHE_MS unless forced), publish the
 * states of every unit and fire the scene triggers for what changed.
 * Rejects when the cloud cannot be read.
 */
export function sync(gladys, { force = false } = {}) {
  if (!force && Date.now() - lastSyncAt < CACHE_MS) {
    return Promise.resolve(listUnits());
  }
  pending ??= doSync(gladys).finally(() => {
    pending = null;
  });
  return pending;
}

async function doSync(gladys) {
  if (!client) {
    throw new Error('IntesisHome is not configured');
  }
  const { units: fresh } = await client.fetchStatus();
  lastSyncAt = Date.now();
  const states = [];
  for (const [id, update] of fresh) {
    const known = units.get(id);
    const before = known ? snapshot(known) : null;
    const wasOnline = known?.online;
    const unit = { ...update, online: update.values.size > 0 };
    units.set(id, unit);
    const after = snapshot(unit);
    states.push(...stateEntries(gladys, id, after));
    if (before && wasOnline && !unit.online) {
      await fireTrigger(gladys, AC_UNREACHABLE_TRIGGER, {
        device: ids(gladys, id).device,
        name: unit.name,
      });
    } else if (before && wasOnline && unit.online && changed(before, after)) {
      await fireTrigger(gladys, AC_STATE_CHANGED_TRIGGER, triggerData(gladys, unit, after));
    }
  }
  if (states.length > 0) {
    await gladys.publishChangedStates(states, { heartbeat: 30 * 60 * 1000 });
  }
  return listUnits();
}

const changed = (a, b) => a.power !== b.power || a.mode !== b.mode;

function triggerData(gladys, unit, state) {
  return {
    device: ids(gladys, unit.id).device,
    name: unit.name,
    power: state.power === 1 ? 'on' : 'off',
    mode: MODE_NAMES[state.mode] ?? 'auto',
    setpoint: state.setpoint ?? null,
  };
}

async function fireTrigger(gladys, key, data) {
  try {
    await gladys.publishSceneEvent(key, data);
  } catch (err) {
    // A refused event must never break the poll.
    logger.warn(`Scene event ${key} refused: ${err.message}`);
  }
}

function stateEntries(gladys, unitId, state) {
  const feature = ids(gladys, unitId).feature;
  const entries = [
    [FEATURE.POWER, state.power],
    [FEATURE.MODE, state.mode],
    [FEATURE.SETPOINT, state.setpoint],
    [FEATURE.AMBIENT, state.ambient],
    [FEATURE.FAN_SPEED, state.fanSpeed],
  ];
  return entries
    .filter(([, value]) => value !== undefined && Number.isFinite(value))
    .map(([key, value]) => ({ device_feature_external_id: feature(key), state: value }));
}

// ---------------------------------------------------------------------------
// Blueprint-like surface used by src/devices/index.js
// ---------------------------------------------------------------------------

export function buildDevice(gladys, unit) {
  const id = ids(gladys, unit.id);
  const feature = (key, name, category, type, extra) => ({
    name,
    external_id: id.feature(key),
    category,
    type,
    keep_history: true,
    ...extra,
  });
  return {
    name: unit.name,
    external_id: id.device,
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features: [
      feature(
        FEATURE.POWER,
        'Power',
        DEVICE_FEATURE_CATEGORIES.AIR_CONDITIONING,
        DEVICE_FEATURE_TYPES.AIR_CONDITIONING.BINARY,
        { min: 0, max: 1, read_only: false, has_feedback: true },
      ),
      feature(
        FEATURE.MODE,
        'Mode',
        DEVICE_FEATURE_CATEGORIES.AIR_CONDITIONING,
        DEVICE_FEATURE_TYPES.AIR_CONDITIONING.MODE,
        { min: 0, max: 4, read_only: false, has_feedback: true },
      ),
      feature(
        FEATURE.SETPOINT,
        'Setpoint',
        DEVICE_FEATURE_CATEGORIES.AIR_CONDITIONING,
        DEVICE_FEATURE_TYPES.AIR_CONDITIONING.TARGET_TEMPERATURE,
        {
          unit: DEVICE_FEATURE_UNITS.CELSIUS,
          min: SETPOINT_MIN,
          max: SETPOINT_MAX,
          read_only: false,
          has_feedback: true,
        },
      ),
      feature(
        FEATURE.FAN_SPEED,
        'Fan speed',
        DEVICE_FEATURE_CATEGORIES.AIR_CONDITIONING,
        DEVICE_FEATURE_TYPES.AIR_CONDITIONING.FAN_SPEED,
        { min: 0, max: FAN_SPEED_MAX, read_only: false, has_feedback: true },
      ),
      feature(
        FEATURE.AMBIENT,
        'Room temperature',
        DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
        DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
        {
          unit: DEVICE_FEATURE_UNITS.CELSIUS,
          min: -20,
          max: 60,
          read_only: true,
          has_feedback: false,
        },
      ),
    ],
  };
}

/** Which cloud data point and raw value a Gladys command translates to. */
export function commandFor(featureKey, value) {
  switch (featureKey) {
    case FEATURE.POWER:
      return { uid: UID.POWER, raw: value ? 1 : 0, state: value ? 1 : 0 };
    case FEATURE.MODE: {
      const raw = toIntesisMode(value);
      if (raw === undefined) throw new Error(`Unknown mode ${value}`);
      return { uid: UID.MODE, raw, state: value };
    }
    case FEATURE.SETPOINT: {
      if (!Number.isFinite(value) || value < SETPOINT_MIN || value > SETPOINT_MAX) {
        throw new Error(`Setpoint out of range (${SETPOINT_MIN}-${SETPOINT_MAX} °C)`);
      }
      return { uid: UID.SETPOINT, raw: fromCelsius(value), state: value };
    }
    case FEATURE.FAN_SPEED:
      if (!Number.isInteger(value) || value < 0 || value > FAN_SPEED_MAX) {
        throw new Error(`Fan speed out of range (0-${FAN_SPEED_MAX})`);
      }
      return { uid: UID.FAN_SPEED, raw: value, state: value };
    default:
      throw new Error(`Feature ${featureKey} is read-only`);
  }
}

/** Send a command for a unit feature, then reflect it in Gladys. */
export async function sendCommand(gladys, unit, featureKey, value) {
  if (!client) throw new Error('IntesisHome is not configured');
  const { uid, raw, state } = commandFor(featureKey, value);
  logger.info(`Command ${featureKey} on unit ${unit.id}`);
  await client.setValue(unit.id, uid, raw);
  // Update our memory first: the next poll must not read our own command as
  // an external change and fire a scene trigger.
  unit.values.set(uid, raw);
  await gladys.publishState(ids(gladys, unit.id).feature(featureKey), state);
  return state;
}

/** Feature key of a Gladys feature external_id, for a unit. */
export function featureKeyOf(gladys, unit, featureExternalId) {
  return Object.values(FEATURE).find(
    (key) => ids(gladys, unit.id).feature(key) === featureExternalId,
  );
}

export const airConditioner = {
  key: DEVICE_TYPE,
  sceneTriggers: [AC_STATE_CHANGED_TRIGGER, AC_UNREACHABLE_TRIGGER],
};
