/** The functional prototype: Fabricate's own player and GM windows over one world, one shown at a time. */
import { mount as svelteMount } from 'svelte';
import strings from '../../../lang/en.json';
import { mountWithLocalizer } from '../../../src/ui/svelte/util/appLocalizer.js';
import { foundryTooltips, localize } from '../../../src/ui/svelte/util/foundryBridge.js';
import { buildAppWindow, configureLabPage } from '../foundryFrame.js';
import { settingsKey } from '../foundry/installFoundryShim.js';
import { createLocalizer, toI18nStub } from '../labI18n.js';
import { buildCastActors, buildDocumentIndex } from '../world/labActors.js';
import { bootLabRuntime, LAB_WORLD_TIME } from '../world/labWorld.js';
import { switchableTabs } from '../demo/demoTabs.svelte.js';
import { ACTORS, buildContent, PARTY_IDS, PARTY_NAME, seedStats, SYS } from './protoContent.js';
import { startViewer } from './viewer.svelte.js';
import { connect, seedGroupSettings } from '../../../src/ui/svelte/gc/group.svelte.js';

globalThis.__STRINGS = strings;
const mount = mountWithLocalizer(svelteMount, localize, foundryTooltips);
const borrow = (Class, fields) => Object.assign(Object.create(Class.prototype), fields);

async function buildWorld() {
  const content = buildContent();
  const actors = buildCastActors(content, ACTORS);
  seedStats(actors);
  const settings = new Map();
  const put = (key, value) => settings.set(settingsKey('fabricate', key), value);
  put('craftingSystems', content.systems);
  put('recipes', content.recipes);
  put('gatheringEnvironments', []);
  put('gatheringConfig', content.gatheringConfig);
  put('gatheringParties', [{ id: 'px-party', name: PARTY_NAME, enabled: true, memberActorUuids: PARTY_IDS.map((id) => `Actor.${id}`), travelActorUuid: `Actor.${PARTY_IDS[2]}` }]);
  for (const key of ['lastCraftingActor', 'lastGatheringActor']) put(key, actors[0].id);
  put('lastComponentSources', [actors[0].id]);
  put('lastManagedCraftingSystem', SYS.RUNE);
  put('managerRailCollapsed', false);
  put('experimentalFeatures', false);
  const say = await createLocalizer();
  const world = { seed: crypto.getRandomValues(new Uint32Array(1))[0], content, settings, documents: buildDocumentIndex(content, actors), actorList: actors, macros: [], scenes: [], worldTime: LAB_WORLD_TIME, i18n: toI18nStub(say), localize: say };
  await bootLabRuntime(world);
  // Real hooks, so passing time reaches the windows.
  const heard = [];
  Object.assign(globalThis.Hooks, { on: (name, fn) => heard.push({ name, fn }), off: (name, id) => { if (heard[id - 1]) heard[id - 1].name = null; }, callAll: (name, ...a) => { for (const h of heard) if (h.name === name) h.fn(...a); return true; } });
  return world;
}

async function mountPlayer(content) {
  const [{ SvelteFabricateApp }, { default: Root }, { playerExtensions }, { deriveExtensionSurfaces }] = await Promise.all([
    import('../../../src/ui/SvelteFabricateApp.svelte.js'), import('../../../src/ui/svelte/apps/FabricateAppRoot.svelte'),
    import('../../../src/ui/playerExtensions.js'), import('../../../src/ui/playerNavModel.js'),
  ]);
  const app = borrow(SvelteFabricateApp, { _activeTab: 'crafting', _services: null, _activeCanvasTool: null, _scopedInteractableRef: null, _scopedEnvironmentId: null, _scopedTaskId: null, _scopedActorId: null, _hookIds: null, render() {} });
  const services = app._buildServices();
  const props = switchableTabs({
    activeTab: 'crafting', showAlchemy: false, services, activeCanvasTool: null, scopedEnvironmentId: null, scopedTaskId: null, scopedActorId: null,
    extensionSurfaces: deriveExtensionSurfaces(playerExtensions), extensionNavTabBadges: playerExtensions.allNavTabBadges(), playerExtensions,
  }, app);
  mount(Root, { target: content, props });
  return { app, services, props };
}

async function mountManager(content) {
  const [{ SvelteCraftingSystemManagerApp }, { default: Root }] = await Promise.all([
    import('../../../src/ui/SvelteCraftingSystemManagerApp.svelte.js'), import('../../../src/ui/svelte/apps/manager/CraftingSystemManagerRoot.svelte'),
  ]);
  const app = borrow(SvelteCraftingSystemManagerApp, { _adminStore: null, _services: null, _confirmDiscardDirtyEssenceDraft: null, _confirmDiscardDirtyToolDraft: null, _userHooks: null, render() {} });
  const props = app._prepareSvelteProps();
  mount(Root, { target: content, props });
  return { app, props, store: props.store };
}

async function boot() {
  const world = await buildWorld();
  configureLabPage({ colorScheme: 'dark' });
  document.body.classList.add('gcv');
  const frames = {};
  const build = (appId, size) => {
    const w = buildAppWindow({ appId, localize: world.localize, position: size });
    Object.assign(w.frame.style, { width: `${size.width}px`, height: `${size.height}px`, maxWidth: 'none', maxHeight: 'none' });
    document.getElementById('fit').append(w.frame);
    return w;
  };
  world.shim.setDialogAnswer('open');
  seedGroupSettings(SYS);
  world.shim.setViewer('gm');
  frames.gm = build('fabricate-crafting-system-manager', { width: 1280, height: 940 });
  const gm = await mountManager(frames.gm.content);
  world.shim.setViewer('player');
  frames.player = build('fabricate-app', { width: 1280, height: 860 });
  const player = await mountPlayer(frames.player.content);
  const api = { world, gm, player, frames };
  connect(api);
  globalThis.__PROTO = api;
  await startViewer(api);
  document.body.dataset.ready = '1';
}
boot().catch((error) => { console.error(error); document.body.dataset.error = String(error?.message ?? error); });
