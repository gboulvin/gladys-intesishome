// -----------------------------------------------------------------------------
// Entry point of the Gladys external integration: SDK wiring only. The cloud
// logic lives in src/intesis.js, the devices in src/devices/.
//
// Environment variables provided by the Gladys supervisor (read by the SDK):
//   GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN, GLADYS_INTEGRATION_SELECTOR
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig, readConfig } from './src/config.js';
import { buildDiscoveredDevices, createPoller, setDeviceValue } from './src/devices/index.js';
import { configureFleet, sync } from './src/devices/airConditioner.js';
import { CONNECTION_LOST, msg } from './src/messages.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();

// Current configuration (hot-reloaded via onConfigUpdated).
let config = normalizeConfig();

// Discovery: Gladys asks for the list of devices (the units of the account).
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing discovered devices');
  configureFleet(config);
  await gladys.publishDiscoveredDevices(await buildDiscoveredDevices(gladys));
});

// Command: the user acts on a controllable feature.
gladys.onSetValue(async (device, feature, value) => {
  logger.info(`onSetValue <- ${feature.external_id}`);
  await setDeviceValue(gladys, device, feature, value);
});

// Polling: Gladys polls once a minute, the poller applies the user's interval.
const pollDevice = createPoller();
gladys.onPoll(async (device) => {
  try {
    await pollDevice(gladys, device, config);
    await gladys.setConnectionStatus(true);
  } catch (err) {
    await gladys.setConnectionStatus(false, CONNECTION_LOST).catch(() => {});
    throw err;
  }
});

// Manifest action (Configuration screen): check the account.
gladys.onAction('test_connection', async () => {
  configureFleet(config);
  try {
    const units = await sync(gladys, { force: true });
    await gladys.setConnectionStatus(true);
    return msg(
      `Connected: ${units.length} air conditioner(s) found.`,
      `Connecté : ${units.length} climatiseur(s) trouvé(s).`,
      `Verbunden: ${units.length} Klimaanlage(n) gefunden.`,
      `Conectado: ${units.length} aire(s) acondicionado(s) encontrado(s).`,
    );
  } catch (err) {
    await gladys.setConnectionStatus(false, CONNECTION_LOST).catch(() => {});
    return err.kind === 'auth'
      ? msg(
          'Wrong IntesisHome username or password.',
          "Nom d'utilisateur ou mot de passe IntesisHome incorrect.",
          'Benutzername oder Passwort von IntesisHome ist falsch.',
          'Usuario o contraseña de IntesisHome incorrectos.',
        )
      : CONNECTION_LOST;
  }
});

// Scene actions.
for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields, config }));
}

// Dashboard widgets.
for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, config }));
  if (typeof widget.action === 'function') {
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(gladys, { actionKey, params, settings, config }),
    );
  }
}

// Configuration updated by the user: new credentials, new interval.
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  config = normalizeConfig(newConfig);
  configureFleet(config);
  await initialSync();
});

// Read the account once connected, so devices already created get fresh states
// and the widget knows the units.
async function initialSync() {
  try {
    await sync(gladys, { force: true });
    await gladys.setConnectionStatus(true);
  } catch (err) {
    logger.warn(`Cloud read failed: ${err.message}`);
    await gladys.setConnectionStatus(false, CONNECTION_LOST).catch(() => {});
  }
  refreshWidgets(gladys);
}

// Nobody awaits this listener: an error escaping it would stop the container.
const onConnected = async () => {
  config = await readConfig(gladys);
  configureFleet(config);
  await initialSync();
};
gladys.on('connected', () =>
  onConnected().catch((err) => logger.error(`Start failed: ${err.message}`)),
);

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

logger.info('Starting the IntesisHome integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
