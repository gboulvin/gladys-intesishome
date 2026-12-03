// -----------------------------------------------------------------------------
// Dashboard widgets (SDK v0.14+, Gladys 5.1+), declared in the manifest
// `widgets`. The content is DECLARATIVE (no HTML): device-bound tiles follow
// the published states live, the rest is served from the core cache until its
// TTL or a nudge (`refreshWidgets`).
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { FEATURE, listUnits, sync } from './devices/airConditioner.js';
import { UID, toGladysMode } from './intesis.js';
import { msg } from './messages.js';

const logger = createLogger({ name: 'widgets' });

export const AC_OVERVIEW_WIDGET = 'ac_overview';
const ACTIONS = { REFRESH: 'refresh' };

// The content budget is limited: show the first units only.
const MAX_UNITS = 3;

const MODE_LABELS = {
  0: msg('Auto', 'Auto', 'Auto', 'Auto'),
  1: msg('Cool', 'Froid', 'Kühlen', 'Frío'),
  2: msg('Heat', 'Chaud', 'Heizen', 'Calor'),
  3: msg('Dry', 'Déshumidification', 'Entfeuchten', 'Seco'),
  4: msg('Fan', 'Ventilation', 'Lüften', 'Ventilador'),
};
const OFF = msg('Off', 'Éteint', 'Aus', 'Apagado');
const OFFLINE = msg('Offline', 'Hors ligne', 'Offline', 'Sin conexión');

export const WIDGETS = {
  [AC_OVERVIEW_WIDGET]: {
    async get(gladys) {
      logger.debug(`onWidgetGet <- ${AC_OVERVIEW_WIDGET}`);
      const units = listUnits().slice(0, MAX_UNITS);
      const components = [];
      if (units.length === 0) {
        components.push({
          type: 'text',
          text: msg(
            'No air conditioner yet: fill in your IntesisHome account, then scan for devices.',
            "Aucun climatiseur pour l'instant : renseignez votre compte IntesisHome, puis lancez la recherche d'appareils.",
            'Noch keine Klimaanlage: Tragen Sie Ihr IntesisHome-Konto ein und suchen Sie nach Geräten.',
            'Aún no hay aire acondicionado: introduzca su cuenta IntesisHome y busque dispositivos.',
          ),
        });
      }
      const items = [];
      for (const unit of units) {
        const feature = gladys.externalIds('air-conditioner', unit.id).feature;
        const power = unit.values.get(UID.POWER);
        const mode = MODE_LABELS[toGladysMode(unit.values.get(UID.MODE))];
        components.push(
          {
            type: 'value',
            label: unit.name,
            icon: 'thermometer',
            device_feature: feature(FEATURE.AMBIENT),
          },
          {
            type: 'value',
            label: msg('Setpoint', 'Consigne', 'Solltemperatur', 'Consigna'),
            icon: 'target',
            device_feature: feature(FEATURE.SETPOINT),
          },
        );
        items.push({
          label: unit.name,
          icon: 'wind',
          value: !unit.online ? OFFLINE : power === 1 && mode ? mode : OFF,
          color: !unit.online
            ? WIDGET_COLORS.DANGER
            : power === 1
              ? WIDGET_COLORS.SUCCESS
              : WIDGET_COLORS.NEUTRAL,
        });
      }
      if (items.length > 0) {
        components.push({ type: 'status', items });
      }
      components.push({
        type: 'button',
        label: msg('Refresh', 'Rafraîchir', 'Aktualisieren', 'Actualizar'),
        icon: 'refresh-cw',
        style: 'secondary',
        action: { key: ACTIONS.REFRESH, params: {} },
      });
      return { ttl_seconds: 300, components };
    },

    async action(gladys, { actionKey }) {
      logger.info(`onWidgetAction <- ${AC_OVERVIEW_WIDGET}.${actionKey}`);
      if (actionKey === ACTIONS.REFRESH) {
        await sync(gladys, { force: true });
        return msg('Updated.', 'Mis à jour.', 'Aktualisiert.', 'Actualizado.');
      }
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget NOW (e.g. after a
 * config update or a reconnection). Fire-and-forget, rate-limited core-side.
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
