import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createAdminStore } from '../../src/ui/svelte/stores/adminStore.js';
import { createServices, makeSystem } from '../helpers/adminStoreServices.js';
import { defineStructureContract } from '../helpers/structureContract.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');

function read(relPath) {
  return readFileSync(resolve(repoRoot, relPath), 'utf8');
}

// Collapses whitespace so assertions ignore Prettier's line wrapping.
const squish = (value) => value.replace(/\s+/g, ' ');

const systemEditSource = squish(read('src/ui/svelte/apps/manager/SystemEditView.svelte'));
const environmentsBrowserSource = read('src/ui/svelte/apps/manager/EnvironmentsBrowserView.svelte');
const managerRootSource = squish(read('src/ui/svelte/apps/manager/CraftingSystemManagerRoot.svelte'));
const adminStoreSource = read('src/ui/svelte/stores/adminStore.js');
const systemProjectionSource = read('src/ui/svelte/stores/adminSystemInspectorProjection.js');
const lang = JSON.parse(read('lang/en.json'));

describe('Travel & Realms participation toggle', () => {
  // It lives on System Settings beside Currency, because what it says is what Currency's toggle
  // says: whether this crafting system takes part in a WORLD-scope subsystem authored elsewhere.
  it('renders as a System Settings feature tile beside Currency', () => {
    assert.ok(
      systemEditSource.includes('<div class="manager-feature-tile" data-feature-key="gatheringRealms">'),
      'the toggle is a feature tile, structured exactly like the Currency tile'
    );
    assert.ok(systemEditSource.includes('data-gathering-realm-toggle'), 'toggle exposes a data hook');
    // `on=`, not `aria-pressed=`. The tile renders the shared `<StatusToggle>`, which emits
    // `aria-pressed` from that prop — asserting the attribute here would assert on markup this
    // file does not write, and would pass forever if the tile stopped passing the flag at all.
    assert.ok(
      systemEditSource.includes('on={gatheringRealmsEnabled}'),
      'toggle reflects the participation flag through the shared switch'
    );
    assert.ok(
      systemEditSource.includes(
        'const gatheringRealmsEnabled = $derived(selectedSystem?.gatheringRealmSettings?.enabled === true);'
      ),
      'the tile reads participation off the selected crafting system'
    );
    assert.ok(
      systemEditSource.includes('onclick={handleToggleGatheringRealms}'),
      'the tile flips the flag through its own handler'
    );
    assert.ok(
      systemEditSource.includes('{#if gatheringFeatureEnabled}'),
      'the tile is gathering-gated, as it was on the tab it came from'
    );
  });

  it('the Gathering Settings tab carries no realm toggle card', () => {
    assert.equal(environmentsBrowserSource.includes('data-gathering-realm-toggle-panel'), false);
    assert.equal(environmentsBrowserSource.includes('data-gathering-realm-toggle'), false);
    assert.equal(environmentsBrowserSource.includes('onSetGatheringRealmsEnabled'), false);
  });

  it('declares the hint key and leaves the RealmToggle key absent', () => {
    assert.equal(typeof lang.FABRICATE.Admin.Manager.SystemEdit.FeatureHint.GatheringRealms, 'string');
    assert.equal(lang.FABRICATE.Admin.Manager.Environment.RealmToggle, undefined);
  });

  it('wires setGatheringRealmsEnabled to a CRAFTING SYSTEM write, not the world travel config', async () => {
    const system = makeSystem({ id: 'sys1', gatheringRealmSettings: { enabled: false } });
    const systemWrites = [];
    const store = createAdminStore(
      createServices(system, [], [], {
        settings: { lastManagedCraftingSystem: 'sys1' },
        systemWrites,
      })
    );
    assert.equal(await store.setGatheringRealmsEnabled('sys1', true), true);
    assert.deepEqual(systemWrites, [
      { kind: 'updateSystem', id: 'sys1', updates: { gatheringRealmSettings: { enabled: true } } },
    ]);
    assert.deepEqual(system.gatheringRealmSettings, { enabled: true });
    await store.setGatheringRealmsEnabled('sys1', 'yes');
    assert.deepEqual(systemWrites.at(-1).updates, { gatheringRealmSettings: { enabled: false } });
    // Routing it through the realm store would leave the toggle permanently false.
    assert.equal(adminStoreSource.includes('updateRealmSettings(systemId'), false);
    assert.ok(
      managerRootSource.includes(
        'onToggleGatheringRealms={(next) => store.setGatheringRealmsEnabled?.(selectedSystemId, next)}'
      ),
      'root passes the action down to the System Settings page'
    );
    assert.ok(
      systemProjectionSource.includes('gatheringRealmSettings: {\n      enabled: selectedSystem.gatheringRealmSettings?.enabled === true,\n    },'),
      'the selected-system projection carries participation and nothing else'
    );
  });

  it('the travel view-model separates system participation from world realm behaviour', () => {
    assert.ok(adminStoreSource.includes('gatheringRealmSettings: {'), 'travel view-model carries gatheringRealmSettings');
    assert.ok(
      adminStoreSource.includes('enabled: isGatheringRealmsEnabled('),
      'enabled comes from the selected crafting system'
    );
    assert.ok(
      adminStoreSource.includes('? realmStore.getRealmSettings()'),
      'reveal mode and modifier visibility come from the world travel config'
    );
  });
});

describe('World and Travel navigation', () => {
  // The rail markup (`#manager-world-nav-travel`, its `data-world-nav-item`,
  // `#manager-world-nav-parties` and the absence of `#manager-nav-travel`) is recorded by the
  // rail census in `tests/components/manager-rail-mounted.js`, which pins the complete element
  // list, so an added or renamed entry is a moved row. What this file covers is the half the
  // shell owns: the route token, and that nothing about the selected system gates it.
  it('exposes World > Travel as an ungated world route', () => {
    assert.ok(
      managerRootSource.includes("const isWorldTravelRoute = $derived(currentView === 'world-travel')"),
      'the route is its own view token'
    );
    // Ungated: nothing about the selected system may decide whether the route exists.
    assert.equal(managerRootSource.includes('canShowSystemTravel'), false);
    assert.equal(managerRootSource.includes('manager-system-travel-group'), false);
  });

  it('gives World > Travel its own tab state so Parties cannot move it', () => {
    assert.ok(
      managerRootSource.includes("let worldTravelTab = $state('realms')"),
      'the World > Travel destination is its own state'
    );
    // Entering Parties sets `activeTravelTab` alone and never `activeGatheringTab`.
    assert.ok(
      managerRootSource.includes(
        "function openWorldParties() { return afterTruthyResult(confirmRouteExit('world'), () => { activeTravelTab = 'parties'; activeView = 'world'; }); }"
      ),
      'entering Parties does not reach into the gathering tab state'
    );
  });

  // Read off the whole entry, so a write through the gathering route model's setter is caught too.
  defineStructureContract(
    'entering Parties leaves the gathering tab alone',
    { file: 'src/ui/svelte/apps/manager/CraftingSystemManagerRoot.svelte', fn: 'openWorldParties' },
    { namesNo: ['activeGatheringTab'] }
  );

  it('renders the World > Travel route from the root, keeping its inspector', () => {
    assert.ok(
      managerRootSource.includes('{:else if isWorldTravelRoute} <!--'),
      'the route renders its own manager-main straight from the root'
    );
    assert.ok(managerRootSource.includes('<GatheringRealmsTab realms={worldRealms}'), 'Realms destination');
    assert.ok(managerRootSource.includes('<GatheringMapLinksTab sceneRegions={mapCurrentSceneRegions}'), 'Map destination');
    // Unlike World > Currency it keeps the right-hand inspector. Its markup lives in
    // `world/TravelInspector.svelte` and the arm that selects it in
    // `environment/GatheringInspectorRail.svelte`, so neither is root source text:
    // `manager-world-scope-mounted.js` asserts the realms route reaches
    // `.manager-travel-inspector` through the root, and the card is pinned by count in
    // `inspector-card-source-contract.test.js`.
    assert.equal(managerRootSource.includes('!isWorldTravelRoute && !isWorldDowntimeRoute'), false);
  });

});
