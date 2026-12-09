/**
 * Runs `act` with `game.i18n` swapped for a recorder that echoes each key, restoring it after, and
 * resolves to every key `localize` or `format` was asked for, in order.
 */
export async function i18nKeysAsked(act) {
  const { game } = globalThis;
  const saved = game.i18n;
  const asked = [];
  const record = (key) => {
    asked.push(key);
    return key;
  };
  game.i18n = { localize: record, format: record, has: () => true };
  try {
    await act();
  } finally {
    game.i18n = saved;
  }
  return asked;
}
