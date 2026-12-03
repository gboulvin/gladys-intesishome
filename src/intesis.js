// -----------------------------------------------------------------------------
// IntesisHome cloud client.
//
// The cloud speaks two protocols (same as the pyintesishome library that Home
// Assistant uses):
//   - an HTTPS form POST that logs in and returns the units, their last known
//     values and a SINGLE-USE token (reads);
//   - a JSON-over-TCP socket opened with that token, used to send commands
//     (writes) and acknowledged with `set_ack`.
//
// Network access is injected (`fetchImpl`, `connectSocket`) so the tests never
// touch the network.
// -----------------------------------------------------------------------------

import net from 'node:net';

export const API_URL = 'https://user.intesishome.com/api.php/get/control';
const API_VERSION = '3.3.3';
const REQUEST_TIMEOUT_MS = 15_000;
const SET_ACK_TIMEOUT_MS = 5_000;

// Data point ids (`uid`) of an air conditioner.
export const UID = {
  POWER: 1,
  MODE: 2,
  FAN_SPEED: 4,
  SETPOINT: 9,
  AMBIENT: 10,
};

// The cloud sends this value for a data point the unit cannot report.
export const UNAVAILABLE = 32768;

// Intesis mode (uid 2) <-> Gladys air-conditioning mode (AUTO 0, COOL 1,
// HEAT 2, DRY 3, FAN 4).
export const GLADYS_MODE = { AUTO: 0, COOL: 1, HEAT: 2, DRY: 3, FAN: 4 };
const INTESIS_TO_GLADYS_MODE = {
  0: GLADYS_MODE.AUTO,
  1: GLADYS_MODE.HEAT,
  2: GLADYS_MODE.DRY,
  3: GLADYS_MODE.FAN,
  4: GLADYS_MODE.COOL,
};
const GLADYS_TO_INTESIS_MODE = Object.fromEntries(
  Object.entries(INTESIS_TO_GLADYS_MODE).map(([intesis, gladys]) => [gladys, Number(intesis)]),
);

export const toGladysMode = (intesisMode) => INTESIS_TO_GLADYS_MODE[intesisMode];
export const toIntesisMode = (gladysMode) => GLADYS_TO_INTESIS_MODE[gladysMode];

// Temperatures travel in tenths of a degree Celsius.
export const toCelsius = (raw) => (raw === UNAVAILABLE ? undefined : raw / 10);
export const fromCelsius = (celsius) => Math.round(celsius * 10);

export class IntesisError extends Error {
  constructor(message, kind) {
    super(message);
    this.name = 'IntesisError';
    // 'auth' (wrong credentials), 'network' (transient), 'protocol'.
    this.kind = kind;
  }
}

/**
 * Turn the cloud answer into `{ units, token, server }`. `units` maps the
 * unit id to `{ id, name, values }` where `values` maps uid -> raw value.
 */
export function parseStatus(body) {
  if (body?.errorCode !== undefined && body.errorCode !== 0) {
    // 3 = wrong username or password; the others are transient.
    const kind = body.errorCode === 3 ? 'auth' : 'network';
    throw new IntesisError(`IntesisHome error ${body.errorCode}`, kind);
  }
  const units = new Map();
  for (const inst of body?.config?.inst ?? []) {
    for (const device of inst.devices ?? []) {
      units.set(String(device.id), {
        id: String(device.id),
        name: device.name || `Device ${device.id}`,
        values: new Map(),
      });
    }
  }
  for (const { deviceId, uid, value } of body?.status?.status ?? []) {
    const unit = units.get(String(deviceId));
    if (unit) {
      unit.values.set(Number(uid), Number(value));
    }
  }
  const { token, serverIP, serverPort } = body?.config ?? {};
  return { units, token, server: serverIP ? { host: serverIP, port: Number(serverPort) } : null };
}

/** Open a TCP socket to the cloud command server. */
function defaultConnectSocket({ host, port }) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    socket.setTimeout(REQUEST_TIMEOUT_MS, () => socket.destroy(new Error('Socket timeout')));
    socket.once('connect', () => resolve(socket));
    socket.once('error', reject);
  });
}

/**
 * Send ONE command through the socket and resolve once the cloud acks it.
 * Frames are compact JSON objects, possibly several per TCP chunk.
 */
async function sendCommand(connectSocket, server, token, data) {
  const socket = await connectSocket(server);
  const send = (command, payload) => socket.write(JSON.stringify({ command, data: payload }));
  try {
    await new Promise((resolve, reject) => {
      let buffer = '';
      const seqNo = Math.floor(Math.random() * 256);
      const timer = setTimeout(
        () => reject(new IntesisError('No acknowledgement from the cloud', 'network')),
        SET_ACK_TIMEOUT_MS,
      );
      const done = (err) => {
        clearTimeout(timer);
        if (err) reject(err);
        else resolve();
      };
      socket.on('error', (err) => done(new IntesisError(err.message, 'network')));
      socket.on('close', () => done(new IntesisError('Connection closed', 'network')));
      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        // Frames are concatenated JSON objects: split on the closing brace
        // of a top-level object, which our payloads (no nested strings with
        // braces) allow.
        for (const frame of buffer.match(/\{.*?\}\}/g) ?? []) {
          buffer = buffer.slice(buffer.indexOf(frame) + frame.length);
          let message;
          try {
            message = JSON.parse(frame);
          } catch {
            continue;
          }
          if (message.command === 'connect_rsp') {
            if (message.data?.status === 'ok') {
              send('set', { ...data, seqNo });
            } else {
              done(new IntesisError('The cloud refused the token', 'auth'));
            }
          } else if (message.command === 'set_ack' && message.data?.seqNo === seqNo) {
            done();
          }
        }
      });
      send('connect_req', { token });
    });
  } finally {
    socket.destroy();
  }
}

/**
 * Create a client for one account.
 * @param {{ username: string, password: string, fetchImpl?: typeof fetch, connectSocket?: Function }} options
 */
export function createClient({
  username,
  password,
  fetchImpl = fetch,
  connectSocket = defaultConnectSocket,
}) {
  async function fetchStatus() {
    if (!username || !password) {
      throw new IntesisError('Missing credentials', 'auth');
    }
    let response;
    try {
      response = await fetchImpl(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          username,
          password,
          cmd: JSON.stringify({ status: { hash: 'x' }, config: { hash: 'x' } }),
          version: API_VERSION,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new IntesisError(`Cannot reach IntesisHome: ${err.message}`, 'network');
    }
    if (!response.ok) {
      throw new IntesisError(`IntesisHome answered HTTP ${response.status}`, 'network');
    }
    return parseStatus(await response.json());
  }

  // Each status request returns a fresh single-use token: a command always
  // asks for one first.
  async function setValue(deviceId, uid, value) {
    const { token, server } = await fetchStatus();
    if (!token || !server) {
      throw new IntesisError('The cloud gave no command server', 'protocol');
    }
    await sendCommand(connectSocket, server, token, { deviceId: Number(deviceId), uid, value });
  }

  return { fetchStatus, setValue };
}
