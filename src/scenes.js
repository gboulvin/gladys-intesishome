// -----------------------------------------------------------------------------
// Scene actions (SDK v0.14+, Gladys 5.1+), declared in the manifest
// `scene_actions` and registered per key by index.js.
//
//   - `fields` arrive RESOLVED (variables substituted, defaults applied); a
//     `"source": "devices"` field is the chosen device external_id;
//   - resolve an object of the declared scalar `outputs`;
//   - throwing fails THIS action only, the scene continues;
//   - never fire a scene event as a consequence of an action (loop risk): the
//     commands below update the memory of the unit, so the next poll does not
//     report them as an external change.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { FEATURE, MODE_NAMES, findUnit, sendCommand, sync } from './devices/airConditioner.js';

const logger = createLogger({ name: 'scenes' });

const MODE_VALUES = Object.fromEntries(
  Object.entries(MODE_NAMES).map(([v, name]) => [name, Number(v)]),
);

async function unitOf(gladys, externalId) {
  let unit = findUnit(gladys, externalId);
  if (!unit) {
    await sync(gladys, { force: true });
    unit = findUnit(gladys, externalId);
  }
  if (!unit) {
    throw new Error(`Unknown air conditioner ${externalId}`);
  }
  return unit;
}

export const SCENE_ACTIONS = {
  // `mode` is one of off, auto, cool, heat, dry, fan.
  async set_mode(gladys, { fields }) {
    logger.info(`Scene action set_mode <- ${fields.mode}`);
    const unit = await unitOf(gladys, fields.device);
    if (fields.mode === 'off') {
      await sendCommand(gladys, unit, FEATURE.POWER, 0);
    } else {
      if (!(fields.mode in MODE_VALUES)) {
        throw new Error(`Unknown mode ${fields.mode}`);
      }
      await sendCommand(gladys, unit, FEATURE.MODE, MODE_VALUES[fields.mode]);
      await sendCommand(gladys, unit, FEATURE.POWER, 1);
    }
    return { mode: fields.mode };
  },

  async set_temperature(gladys, { fields }) {
    logger.info('Scene action set_temperature');
    const unit = await unitOf(gladys, fields.device);
    const setpoint = await sendCommand(gladys, unit, FEATURE.SETPOINT, Number(fields.temperature));
    return { setpoint };
  },

  // Re-read the cloud now, outside the regular poll.
  async refresh_units(gladys) {
    logger.info('Scene action refresh_units');
    const units = await sync(gladys, { force: true });
    return { units: units.length };
  },
};
