import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import {
  IntesisError,
  UID,
  UNAVAILABLE,
  createClient,
  fromCelsius,
  parseStatus,
  toCelsius,
  toGladysMode,
  toIntesisMode,
} from '../src/intesis.js';
import { BODY } from './fakeCloud.js';

test('temperatures travel in tenths of a degree, 32768 means unavailable', () => {
  assert.equal(toCelsius(215), 21.5);
  assert.equal(toCelsius(UNAVAILABLE), undefined);
  assert.equal(fromCelsius(21.5), 215);
});

test('the Intesis modes map to the Gladys ones and back', () => {
  assert.equal(toGladysMode(4), 1, 'cool');
  assert.equal(toGladysMode(1), 2, 'heat');
  for (const gladysMode of [0, 1, 2, 3, 4]) {
    assert.equal(toGladysMode(toIntesisMode(gladysMode)), gladysMode);
  }
  assert.equal(toIntesisMode(9), undefined);
});

test('parseStatus lists the units with their values and the command server', () => {
  const { units, token, server } = parseStatus(BODY);
  assert.equal(units.size, 2);
  assert.equal(units.get('111').name, 'Living room');
  assert.equal(units.get('111').values.get(UID.AMBIENT), 232);
  assert.equal(token, 'tok');
  assert.deepEqual(server, { host: '10.0.0.1', port: 8210 });
});

test('parseStatus tells wrong credentials from a transient error', () => {
  assert.throws(() => parseStatus({ errorCode: 3 }), { kind: 'auth' });
  assert.throws(() => parseStatus({ errorCode: 7 }), { kind: 'network' });
});

test('fetchStatus posts the credentials and parses the answer', async () => {
  let request;
  const client = createClient({
    username: 'me',
    password: 'secret',
    fetchImpl: async (url, init) => {
      request = { url, body: init.body.toString() };
      return { ok: true, json: async () => BODY };
    },
  });
  const { units } = await client.fetchStatus();
  assert.equal(units.size, 2);
  assert.match(request.url, /intesishome\.com/);
  assert.match(request.body, /username=me/);
});

test('fetchStatus fails without credentials, on HTTP errors and on network errors', async () => {
  await assert.rejects(createClient({ username: '', password: '' }).fetchStatus(), {
    kind: 'auth',
  });
  const http = createClient({
    username: 'a',
    password: 'b',
    fetchImpl: async () => ({ ok: false, status: 500 }),
  });
  await assert.rejects(http.fetchStatus(), IntesisError);
  const down = createClient({
    username: 'a',
    password: 'b',
    fetchImpl: async () => {
      throw new Error('offline');
    },
  });
  await assert.rejects(down.fetchStatus(), { kind: 'network' });
});

// A scripted socket: acks the token, then acks the set it receives.
function fakeSocket({ ackSet = true } = {}) {
  const socket = new EventEmitter();
  socket.written = [];
  socket.destroyed = false;
  socket.destroy = () => {
    socket.destroyed = true;
  };
  socket.write = (text) => {
    const frame = JSON.parse(text);
    socket.written.push(frame);
    setImmediate(() => {
      if (frame.command === 'connect_req') {
        socket.emit('data', Buffer.from('{"command":"connect_rsp","data":{"status":"ok"}}'));
      } else if (frame.command === 'set' && ackSet) {
        const { seqNo } = frame.data;
        socket.emit('data', Buffer.from(`{"command":"set_ack","data":{"seqNo":${seqNo}}}`));
      }
    });
  };
  return socket;
}

test('setValue authenticates with the token, sends the command and waits for the ack', async () => {
  const socket = fakeSocket();
  const client = createClient({
    username: 'a',
    password: 'b',
    fetchImpl: async () => ({ ok: true, json: async () => BODY }),
    connectSocket: async (server) => {
      assert.deepEqual(server, { host: '10.0.0.1', port: 8210 });
      return socket;
    },
  });
  await client.setValue(111, UID.SETPOINT, 220);
  assert.deepEqual(socket.written[0], { command: 'connect_req', data: { token: 'tok' } });
  assert.equal(socket.written[1].command, 'set');
  assert.deepEqual(
    { ...socket.written[1].data, seqNo: undefined },
    { deviceId: 111, uid: UID.SETPOINT, value: 220, seqNo: undefined },
  );
  assert.ok(socket.destroyed, 'the socket is closed');
});

test('setValue fails when the cloud refuses the token', async () => {
  const socket = fakeSocket();
  socket.write = () =>
    setImmediate(() =>
      socket.emit('data', Buffer.from('{"command":"connect_rsp","data":{"status":"error"}}')),
    );
  const client = createClient({
    username: 'a',
    password: 'b',
    fetchImpl: async () => ({ ok: true, json: async () => BODY }),
    connectSocket: async () => socket,
  });
  await assert.rejects(client.setValue(111, UID.POWER, 1), { kind: 'auth' });
});
