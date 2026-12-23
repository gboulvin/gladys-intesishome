// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the `config_schema` of
// `gladys-assistant-integration.json`. Defaults and normalization live here so
// the rest of the code never has to deal with `undefined`.
// -----------------------------------------------------------------------------

// MUST stay consistent with the `default` values of the manifest.
export const DEFAULT_CONFIG = {
  username: '',
  password: '',
  // Seconds between two cloud reads. Gladys polls at most once a minute:
  // slower intervals are applied by skipping polls (see createPoller).
  poll_frequency: 120,
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const poll = Number(raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency);
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    username: String(raw.username ?? '').trim(),
    password: String(raw.password ?? ''),
    // Form values may arrive as strings; never poll faster than a minute.
    poll_frequency: Number.isFinite(poll) ? Math.max(60, poll) : DEFAULT_CONFIG.poll_frequency,
  };
}

/**
 * Read the configuration on a (re)connection, never throwing: the 'connected'
 * listener is not awaited, so an error escaping it would stop the container.
 * When Gladys refuses the read, the SDK still holds the configuration it read
 * just before emitting 'connected'.
 * @param {{ getConfig(): Promise<Record<string, unknown>>, config?: Record<string, unknown> }} gladys
 */
export async function readConfig(gladys) {
  return normalizeConfig(await gladys.getConfig().catch(() => gladys.config ?? {}));
}
