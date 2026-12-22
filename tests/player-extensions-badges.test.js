/** The player seam's tab badge, its runtime channel, and the `ownsActorSelection` flag. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { createPlayerExtensionsRegistry } from '../src/ui/playerExtensions.js';
import { buildPlayerNavItems, buildPlayerNavTabs } from '../src/ui/playerNavModel.js';

const SURFACE = 'downtime';
const NEED_YOU = Object.freeze({ count: 3, accessibleName: '3 need you' });

function playerProvider({ id = SURFACE, tabs = [{}] } = {}) {
  return {
    apiVersion: 1,
    id,
    tabs: tabs.map((extra, index) => ({
      id: ['board', 'ledger', 'roster'][index],
      label: `Tab ${index}`,
      icon: 'fas fa-hammer',
      ...extra,
    })),
    mount: () => undefined,
  };
}

function quietRegistry(options = {}) {
  return createPlayerExtensionsRegistry({ emitHook: () => {}, ...options });
}

// The registry read the way the player window reads it: one all-surfaces subscription.
function badgeHarness() {
  const registry = quietRegistry();
  const published = [];
  registry.subscribeAllNavTabBadges((badges) => {
    published.push(badges);
  });
  return {
    registry,
    published,
    register: (provider) => registry.publicApi.registerPlayerNavProvider(provider),
    setBadge: (...args) => registry.publicApi.setPlayerNavTabBadge(...args),
    latest: () => published.at(-1),
  };
}

function railTabs(registry) {
  const surfaces = registry
    .listPlayerNavSurfaceIds()
    .map((surfaceId) => ({ surfaceId, provider: registry.getPlayerNavProvider(surfaceId) }));
  return buildPlayerNavTabs({
    extensionSurfaces: surfaces,
    extensionNavTabBadges: registry.allNavTabBadges(),
    localize: (key) => key,
  });
}

test('a tab may declare a badge, which is frozen in place and reaches the rail entry', () => {
  const registry = quietRegistry();
  const provider = playerProvider({ tabs: [{ badge: { ...NEED_YOU } }] });
  registry.publicApi.registerPlayerNavProvider(provider);

  assert.ok(Object.isFrozen(provider.tabs[0].badge), 'the registered badge cannot be rewritten');
  assert.deepEqual(railTabs(registry)[0].badge, NEED_YOU);
});

test('a malformed badge or a non-boolean ownsActorSelection is refused at registration', () => {
  const refused = [
    [{ badge: { count: 3 } }, 'accessibleName'],
    [{ badge: { count: 3, accessibleName: '' } }, 'accessibleName'],
    [{ badge: { count: -1, accessibleName: 'x' } }, 'count'],
    [{ badge: { count: 1.5, accessibleName: 'x' } }, 'count'],
    [{ badge: { count: 2, accessibleName: 'x', tone: 'danger' } }, '"tone"'],
    [{ badge: 3 }, 'object'],
    [{ ownsActorSelection: 'yes' }, 'ownsActorSelection'],
  ];
  for (const [extra, cited] of refused) {
    const registry = quietRegistry();
    assert.throws(
      () => registry.publicApi.registerPlayerNavProvider(playerProvider({ tabs: [extra] })),
      (error) =>
        error instanceof TypeError &&
        error.message.includes('"board"') &&
        error.message.includes(cited),
      JSON.stringify(extra)
    );
    assert.ok(!registry.getPlayerNavProvider(SURFACE), 'a refused provider is not held');
  }
});

test('a count of 0, or no badge, draws none on the player rail', () => {
  const registry = quietRegistry();
  registry.publicApi.registerPlayerNavProvider(
    playerProvider({ tabs: [{ badge: { count: 0, accessibleName: 'Nothing waiting' } }, {}] })
  );
  const [zero, none] = railTabs(registry);
  assert.equal(zero.badge, null, 'a stated zero is suppressed');
  assert.equal(none.badge, null);
  assert.ok(
    buildPlayerNavItems([zero, none], null).every((item) => item.markers.length === 0),
    'neither draws a marker'
  );
});

test('setPlayerNavTabBadge sets a badge at runtime through the three layers', () => {
  const harness = badgeHarness();
  harness.register(
    playerProvider({ tabs: [{ badge: { count: 1, accessibleName: '1 need you' } }] })
  );

  assert.equal(harness.setBadge(SURFACE, 'board', NEED_YOU), true);
  assert.deepEqual(harness.latest()[SURFACE].board, NEED_YOU, 'the runtime layer is published');
  assert.deepEqual(railTabs(harness.registry)[0].badge, NEED_YOU, 'and it wins over registration');

  assert.equal(harness.setBadge(SURFACE, 'board', { count: 0, accessibleName: 'none' }), true);
  assert.equal(railTabs(harness.registry)[0].badge, null, 'a runtime zero is suppressed too');

  assert.equal(harness.setBadge(SURFACE, 'board', null), true);
  assert.equal(railTabs(harness.registry)[0].badge.count, 1, 'null falls back to registration');
});

test('setPlayerNavTabBadge refuses an undeclared tab and throws on a malformed badge', () => {
  const harness = badgeHarness();
  assert.equal(harness.setBadge(SURFACE, 'board', NEED_YOU), false, 'no provider holds it');
  harness.register(playerProvider());
  assert.equal(harness.setBadge(SURFACE, 'ledger', NEED_YOU), false, 'the tab is not declared');
  assert.throws(
    () => harness.setBadge(SURFACE, 'board', { count: 2 }),
    (error) => error instanceof TypeError && error.message.includes('accessibleName')
  );
  assert.deepEqual(Object.keys(harness.latest()), [], 'nothing was stored');
});

test('a runtime badge is dropped with its provider', () => {
  const harness = badgeHarness();
  const unregister = harness.register(playerProvider());
  harness.setBadge(SURFACE, 'board', NEED_YOU);
  unregister();
  assert.deepEqual(Object.keys(harness.latest()), [], 'the surface left with its badge');
  harness.register(playerProvider());
  assert.equal(railTabs(harness.registry)[0].badge, null, 're-registration starts clean');
});

test('a badged rail item is named by its label and described by its badge', () => {
  const registry = quietRegistry();
  registry.publicApi.registerPlayerNavProvider(
    playerProvider({ tabs: [{ badge: { ...NEED_YOU }, tooltip: 'Downtime work' }] })
  );
  const [item] = buildPlayerNavItems(railTabs(registry), 'ext:downtime:board');
  assert.equal(item.ariaLabel, 'Tab 0', 'the badge never joins the tab name');
  assert.deepEqual(item.markers, [
    {
      kind: 'count',
      value: 3,
      name: '3 need you',
      domId: 'player-nav-badge-ext:downtime:board',
      hooks: { 'data-player-nav-badge': 'ext:downtime:board' },
    },
  ]);
});

test('ownsActorSelection reaches the rail entry only as a boolean true', () => {
  const registry = quietRegistry();
  registry.publicApi.registerPlayerNavProvider(
    playerProvider({ tabs: [{ ownsActorSelection: true }, { ownsActorSelection: false }, {}] })
  );
  assert.deepEqual(
    railTabs(registry).map((tab) => tab.ownsActorSelection),
    [true, false, false]
  );
});

test('a throwing badge subscriber is reported and the companion call still succeeds', () => {
  const reported = [];
  const registry = quietRegistry({
    reportError: (...args) => {
      reported.push(args);
    },
  });
  registry.publicApi.registerPlayerNavProvider(playerProvider());
  registry.subscribeAllNavTabBadges((badges) => {
    if (Object.keys(badges).length > 0) throw new Error('subscriber exploded');
  });
  assert.equal(registry.publicApi.setPlayerNavTabBadge(SURFACE, 'board', NEED_YOU), true);
  assert.equal(reported[0][0], 'Fabricate | Player nav badge subscriber failed:');
});
