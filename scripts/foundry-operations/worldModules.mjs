/**
 * The modules a run enables in the world: the public fixture module and any sibling's. A GM's
 * page sets them active in the world's module configuration and reloads, before any other session
 * joins, so every page that opens afterwards loads them.
 */

import { waitForGameReady } from '../lib/foundrySessions.js';

/** The ids `session`'s world has not yet enabled, after enabling them; reloads the page when any. */
export async function enableWorldModules(session, ids) {
  const enabled = await session.page.evaluate(async (wanted) => {
    const key = 'moduleConfiguration';
    const config = { ...game.settings.get('core', key) };
    const missing = wanted.filter((id) => config[id] !== true);
    if (missing.length === 0) return [];
    for (const id of missing) config[id] = true;
    await game.settings.set('core', key, config);
    return missing;
  }, ids);
  if (enabled.length > 0) {
    await session.page.reload({ waitUntil: 'domcontentloaded' });
    await waitForGameReady(session.page);
  }
  return enabled;
}
