/**
 * GA148: the `1.41.0` gathering rules upgrade on real Foundry, over Wildwood. The row stores the
 * world as `1.40.0` left it: Wildwood's slice holds no rules, and its places their own event
 * outcome, two new places `failureWithEvent` and Mossback Glade the default. The GM client is
 * reloaded, so the module runs the upgrade on boot. After it Wildwood's rules store
 * `failureWithEvent`, no place keeps a value of its own, a warning toast leads with the notice's
 * words, and the console detail names Mossback Glade alone, with its change in words. The weather is then changed, as the bug in #3867 did when it
 * switched the places' own values off, and each place still resolves `failureWithEvent`.
 *
 * The frame is the toast. The row then hides it, closes the manager, puts back the systems, the
 * gathering config, the places and the version, deletes any chat card, and reloads.
 */

import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { MANAGER, closeApplication } from './nav.mjs';
import { expectFacts } from './rowState.mjs';
import { toastFacts } from './upgradeProbes.mjs';

const PREVIOUS_VERSION = '1.40.0';
const NOTICE_LABEL = '1.41.0 gathering system rules';
const GLADE = 'Mossback Glade';
const PLACES = Object.freeze([
  { id: 'ga148-fen', name: 'GA148 Fen' },
  { id: 'ga148-moor', name: 'GA148 Moor' },
]);
const OWN_KEYS = ['eventSelectionMode', 'eventLimit', 'eventPolicy', 'hazardPolicy'];

/** In-page: the stored settings the row changes, as stored, to put back. */
export function captureRulesWorld() {
  const read = (key) => JSON.parse(JSON.stringify(game.settings.get('fabricate', key) ?? null));
  return {
    migrationVersion: read('migrationVersion'),
    craftingSystems: read('craftingSystems'),
    gatheringConfig: read('gatheringConfig'),
    gatheringEnvironments: read('gatheringEnvironments'),
    messageIds: game.messages.contents.map((message) => message.id),
  };
}

/** In-page: write back what {@link captureRulesWorld} read, the version last, and delete the
 * chat cards posted since. */
export async function restoreRulesWorld({ stored }) {
  const kept = new Set(stored.messageIds);
  const posted = game.messages.contents.filter((message) => !kept.has(message.id));
  await ChatMessage.deleteDocuments(posted.map((message) => message.id));
  await game.settings.set('fabricate', 'craftingSystems', stored.craftingSystems);
  await game.settings.set('fabricate', 'gatheringConfig', stored.gatheringConfig);
  await game.settings.set('fabricate', 'gatheringEnvironments', stored.gatheringEnvironments);
  await game.settings.set('fabricate', 'migrationVersion', stored.migrationVersion);
}

/**
 * In-page: store the world as `version` left it: `systemId`'s slice with no rules, the glade
 * storing the default event outcome and each of `places` `failureWithEvent`, all written raw,
 * as the environment store of that release wrote them.
 */
export async function storePlaceRulesWorld({ systemId, environmentId, places, version }) {
  const config = JSON.parse(JSON.stringify(game.settings.get('fabricate', 'gatheringConfig')));
  delete config.systems[systemId].rules;
  const stored = JSON.parse(
    JSON.stringify(game.settings.get('fabricate', 'gatheringEnvironments'))
  );
  const glade = stored.find((entry) => entry.id === environmentId);
  Object.assign(glade, { eventSelectionMode: 'allDrops', eventPolicy: 'successWithEvent' });
  const added = places.map(({ id, name }) => ({
    ...JSON.parse(JSON.stringify(glade)),
    id,
    name,
    eventPolicy: 'failureWithEvent',
  }));
  await game.settings.set('fabricate', 'gatheringConfig', config);
  await game.settings.set('fabricate', 'gatheringEnvironments', [...stored, ...added]);
  await game.settings.set('fabricate', 'migrationVersion', version);
}

/** In-page: the version, `systemId`'s stored event outcome, each place of `environmentIds` that
 * stores a rule of its own, and the event outcome each resolves under, as composed now. */
export function placeRulesFacts({ systemId, environmentIds, ownKeys }) {
  const rich = game.fabricate.getGatheringRichStateService();
  const system = game.fabricate.getCraftingSystemManager().getSystem(systemId);
  const raw = game.settings.get('fabricate', 'gatheringEnvironments') ?? [];
  const store = game.fabricate.getGatheringEnvironmentStore();
  return {
    version: game.settings.get('fabricate', 'migrationVersion'),
    stored:
      game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId]?.rules?.eventPolicy ??
      null,
    holdingOwn: raw
      .filter((entry) => environmentIds.includes(entry.id))
      .filter((entry) => ownKeys.some((key) => Object.hasOwn(entry, key)))
      .map((entry) => entry.id),
    resolved: environmentIds.map(
      (id) => rich.composeEnvironment(store.get(id), system)?.rules?.eventPolicy ?? null
    ),
  };
}

/** In-page: set the gathering weather to `weather`, as a GM's weather control does. */
export async function changeWeather({ weather }) {
  await game.fabricate.gathering.setWeather(weather);
  return game.fabricate.gathering.getConditions()?.weather?.current ?? null;
}

/** In-page: the toast's lead and the glade's change, as the loaded language words them. */
export function rulesNoticeWords() {
  const rules = 'FABRICATE.Admin.Manager.Environment.Rules';
  const notice = 'FABRICATE.Migration.GatheringSystemRules';
  return {
    lead: game.i18n.localize(`${notice}.Lead`),
    change: game.i18n.format(`${notice}.Change`, {
      rule: game.i18n.localize(`${rules}.EventOutcome`),
      to: game.i18n.localize(`${rules}.GatheringFails`),
      from: game.i18n.localize(`${rules}.GatheringSucceeds`),
    }),
  };
}

const systemRulesRow = {
  id: 'GA148',
  app: 'gm',
  setup: seeded,
  async drive(c) {
    const { systemId } = await seeded(c);
    await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
    const stored = await c.gm.evaluate(captureRulesWorld);
    const after = async () => {
      await c.hideNotifications();
      await c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });
      await c.gm.evaluate(restoreRulesWorld, { stored });
      await c.reloadGm();
    };
    return restoring(c, after, async () => {
      const environmentIds = [SPEC.environmentId, ...PLACES.map(({ id }) => id)];
      const where = { systemId, environmentIds, ownKeys: OWN_KEYS };
      await c.gm.evaluate(storePlaceRulesWorld, {
        systemId,
        environmentId: SPEC.environmentId,
        places: PLACES,
        version: PREVIOUS_VERSION,
      });
      const before = await c.gm.evaluate(placeRulesFacts, where);
      const mark = c.gmConsole().length;
      await c.reloadGm();
      const toasts = await c.gm.evaluate(toastFacts);
      const words = await c.gm.evaluate(rulesNoticeWords);
      const details = c
        .gmConsole()
        .slice(mark)
        .filter((line) => line.includes(NOTICE_LABEL));
      const upgraded = await c.gm.evaluate(placeRulesFacts, where);
      const weather = await c.gm.evaluate(changeWeather, { weather: 'rain' });
      const rained = await c.gm.evaluate(placeRulesFacts, where);
      const failing = (facts) => facts.resolved.every((policy) => policy === 'failureWithEvent');
      const note = expectFacts(
        { before, toasts, words, details, upgraded, weather, rained },
        {
          'the world was stored at 1.40.0 with no rules and each place its own':
            before.version === PREVIOUS_VERSION &&
            before.stored === null &&
            before.holdingOwn.length === environmentIds.length,
          'the reload moved the stored version past it': upgraded.version !== PREVIOUS_VERSION,
          'Wildwood now stores the outcome most of its places used':
            upgraded.stored === 'failureWithEvent',
          'no place keeps a rule of its own': upgraded.holdingOwn.length === 0,
          'every place resolves it': failing(upgraded),
          'a warning toast leads with the notice’s words': toasts.some(
            (toast) => toast.severity === 'warning' && toast.text.includes(words.lead)
          ),
          'the console names the glade, the one place that changed, and its change in words':
            details.some((line) => line.includes(GLADE) && line.includes(words.change)) &&
            details.every((line) => PLACES.every(({ name }) => !line.includes(name))),
          'the weather changed': weather === 'rain',
          'after it every place still resolves the system’s outcome': failing(rained),
          'and the stored rules are unchanged': rained.stored === 'failureWithEvent',
        },
        'a world of place-own event rules, upgraded, then its weather changed'
      );
      // The frame is the toast the upgrade showed, which is new: Foundry's notification area is
      // no application, so it is recorded where it stands, never resized.
      return { page: c.gm, root: '#notifications', size: null, note };
    });
  },
};

export const SYSTEM_RULES_ROWS = Object.freeze([systemRulesRow]);
