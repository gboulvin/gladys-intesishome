// Shared fixtures: a fake IntesisHome cloud client (no network).
import { UID } from '../src/intesis.js';

export const BODY = {
  config: {
    token: 'tok',
    serverIP: '10.0.0.1',
    serverPort: 8210,
    inst: [
      {
        devices: [
          { id: 111, name: 'Living room' },
          { id: 222, name: 'Bedroom' },
        ],
      },
    ],
  },
  status: {
    status: [
      { deviceId: 111, uid: UID.POWER, value: 1 },
      { deviceId: 111, uid: UID.MODE, value: 4 },
      { deviceId: 111, uid: UID.SETPOINT, value: 215 },
      { deviceId: 111, uid: UID.AMBIENT, value: 232 },
      { deviceId: 111, uid: UID.FAN_SPEED, value: 2 },
      { deviceId: 222, uid: UID.POWER, value: 0 },
      { deviceId: 222, uid: UID.MODE, value: 1 },
      { deviceId: 222, uid: UID.SETPOINT, value: 32768 },
    ],
  },
};

/** A scripted client: `fake.body` is what the cloud answers, `fake.sets` logs commands. */
export function createFakeClientFactory() {
  const fake = { body: structuredClone(BODY), sets: [], fail: null, reads: 0 };
  const factory = () => ({
    async fetchStatus() {
      fake.reads += 1;
      if (fake.fail) throw fake.fail;
      const units = new Map();
      for (const device of fake.body.config.inst[0].devices) {
        units.set(String(device.id), {
          id: String(device.id),
          name: device.name,
          values: new Map(),
        });
      }
      for (const { deviceId, uid, value } of fake.body.status.status) {
        units.get(String(deviceId))?.values.set(uid, value);
      }
      return { units, token: 't', server: null };
    },
    async setValue(deviceId, uid, value) {
      if (fake.fail) throw fake.fail;
      fake.sets.push({ deviceId, uid, value });
    },
  });
  return { fake, factory };
}

export const setStatus = (fake, deviceId, uid, value) => {
  const entry = fake.body.status.status.find((s) => s.deviceId === deviceId && s.uid === uid);
  if (entry) entry.value = value;
  else fake.body.status.status.push({ deviceId, uid, value });
};
