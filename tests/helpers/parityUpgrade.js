/**
 * The upgrade parity suites' shared world: the upgrade seed stored as a 1.37.0 world holds it and
 * run through the module's own 1.38.0 migration in Node, the notice copy as `lang/en.json` holds
 * it, and a scripted page and capture context the upgrade rows are driven against.
 */
import { migrateGatheringProgressiveEvents } from '../../src/migration/migrateGatheringProgressiveEvents.js';
import { migrateGatheringRoutedTierIds } from '../../src/migration/migrateGatheringRoutedTierIds.js';
import { migrateGatheringSystemModes } from '../../src/migration/migrateGatheringSystemModes.js';

export const seed = () => import('../../scripts/foundry-smoke/parity/upgradeSeed.mjs');
export const probes = () => import('../../scripts/foundry-smoke/parity/upgradeProbes.mjs');

/**
 * The world `seedUpgradeWorld` stores for `world` (a spec world), in Node: each system as the
 * manager stores it after the seed's update, each slice with its components named.
 */
export function storedWorld(spec, world, version) {
  const systems = [];
  const slices = {};
  for (const [key, entry] of Object.entries(world)) {
    const id = `sys-${key}`;
    const ids = Object.fromEntries(Object.keys(spec.items).map((item) => [item, `${key}-${item}`]));
    systems.push({
      id,
      name: entry.name,
      features: { gathering: true },
      gatheringCraftingCheck: { enabled: entry.check, routed: spec.routed },
    });
    slices[id] = {
      tasks: entry.tasks.map((task) => ({
        ...task,
        dropRows: (task.dropRows ?? []).map(({ item, ...row }) => ({
          ...row,
          componentId: ids[item],
        })),
        resultGroups: (task.resultGroups ?? []).map((group) => ({
          ...group,
          results: group.results.map(({ item, ...rest }) => ({ ...rest, componentId: ids[item] })),
        })),
      })),
    };
  }
  return { version, systems, gatheringConfig: { systems: slices } };
}

/** `snapshot` after the module's migration, as the reload stores it, and the migration's report. */
export function upgrade(snapshot) {
  const result = migrateGatheringSystemModes({
    systems: snapshot.systems,
    gatheringConfig: snapshot.gatheringConfig,
    environments: [],
  });
  const elected = {
    systems: result.systems ?? snapshot.systems,
    gatheringConfig: result.gatheringConfig ?? snapshot.gatheringConfig,
  };
  // The `1.39.0` pass the same reload runs next.
  const listed = migrateGatheringRoutedTierIds(elected);
  // Then `1.40.0`'s, which keeps Progressive events off where Progressive was already elected.
  const kept = migrateGatheringProgressiveEvents({
    systems: listed.systems ?? elected.systems,
    gatheringConfig: listed.gatheringConfig ?? elected.gatheringConfig,
  });
  const after = {
    version: '1.40.0',
    systems: listed.systems ?? elected.systems,
    gatheringConfig: kept.gatheringConfig ?? listed.gatheringConfig ?? elected.gatheringConfig,
  };
  return {
    after,
    report: result._gatheringModeReport,
    routedReport: listed._gatheringRoutedTierReport,
  };
}

export const english = () => undefined;

/** The notice's copy as `lang/en.json` holds it, which `game.i18n` serves the capture's GM. */
export const LANG = (await import('../../lang/en.json', { with: { type: 'json' } })).default
  .FABRICATE;
export const NOTICE_LANG = LANG.Migration.GatheringSystemModes;
const MODE_LANG = LANG.Admin.Manager.GatheringMode;
const MODE_LABELS = {
  d100: 'D100',
  routed: 'Routed',
  simple: 'Simple',
  progressive: 'Progressive',
};
export const fill = (template, data) =>
  template.replaceAll(/\{(\w+)\}/g, (whole, key) => (key in data ? String(data[key]) : whole));

/** What the in-page `noticeCopy` answers in a GM client running `lang/en.json`. */
export const langCopy = ({ mark, markers = [] }) => ({
  lead: NOTICE_LANG.Lead,
  switchedOff: {
    one: NOTICE_LANG.SwitchedOffOne,
    many: fill(NOTICE_LANG.SwitchedOffMany, { count: mark }),
  },
  converted: {
    one: NOTICE_LANG.ConvertedOne,
    many: fill(NOTICE_LANG.ConvertedMany, { count: mark }),
  },
  reasons: markers.map((marker) =>
    fill(MODE_LANG.SwitchedOff.Reason[marker.reason], {
      old: MODE_LANG[MODE_LABELS[marker.mode]].Label,
    })
  ),
});

/**
 * A page whose evaluated bodies answer from `answers` by name (an arrow body by `''`), a function
 * answer called with its argument; every press, wait and evaluation lands on `events`.
 */
export function scriptedPage(answers = {}, { disabled = () => false } = {}) {
  const events = [];
  const note = (event) => {
    events.push(event);
  };
  const locator = (selector) => {
    const handle = {
      first: () => handle,
      locator: (inner) => locator(`${selector} ${inner}`),
      count: async () => 1,
      isVisible: async () => true,
      isDisabled: async () => disabled(selector),
      getAttribute: async () => 'It is switched off.',
      click: async () => note({ kind: 'click', selector }),
      check: async () => note({ kind: 'check', selector }),
      fill: async () => {},
      hover: async () => {},
      scrollIntoViewIfNeeded: async () => {},
      press: async () => {},
      setInputFiles: async (file) => note({ kind: 'file', selector, file }),
      waitFor: async () => note({ kind: 'wait', selector }),
    };
    return handle;
  };
  const page = {
    locator,
    async evaluate(fn, arg) {
      events.push({ kind: 'evaluate', name: fn.name, arg });
      // A task editor's Overview draws no mode picker, and an absence check finds nothing, unless
      // `answers` says otherwise.
      const value = { overviewModePickers: [], matching: [], ...answers }[fn.name];
      return typeof value === 'function' ? value(arg, events) : value;
    },
    bringToFront: async () => {},
    // A wait on an in-page state, answered by name as `evaluate` is: met when truthy, else timed
    // out. The finish button is pressable unless `disabled`, and a finish lands at once.
    async waitForFunction(fn, arg) {
      events.push({ kind: 'waitForFunction', name: fn.name, arg });
      const value = {
        pressable: (selector) => !disabled(selector),
        finishedOrPrompted: 'finished',
        ...answers,
      }[fn.name];
      const met = typeof value === 'function' ? value(arg, events) : (value ?? true);
      if (!met) throw new Error(`timed out waiting for ${fn.name}`);
      return { jsonValue: async () => met };
    },
    setViewportSize: async () => {},
    waitForTimeout: async () => {},
  };
  return { page, events };
}

/** The scripted world: the mixed systems' ids, and a snapshot before and after each reload. */
export async function world() {
  const { upgradeSeedSpec } = await seed();
  const spec = upgradeSeedSpec();
  const mixed = storedWorld(spec, spec.mixed, '1.37.0');
  const d100 = storedWorld(spec, spec.d100, '1.37.0');
  return { spec, mixed, d100, mixedAfter: upgrade(mixed).after, d100After: upgrade(d100).after };
}

export const NOTICE = 'Fabricate | migration notice detail: 1.38.0 gathering system modes\n';

/** A capture context over `page` whose reloads run `onReload` and log `lines` to the console. */
export function context(page, { reloads = [], lines = [] } = {}) {
  const console = [];
  return {
    gm: page,
    player: page,
    ids: { actorId: 'akra' },
    awaitGm: async () => {},
    gathering: Promise.resolve({ systemId: 'wild', legacyId: 'hedge' }),
    gmConsole: () => [...console],
    hideNotifications: async () => {},
    reloadGm: async () => {
      reloads.push('reload');
      console.push(...(lines.shift() ?? []));
    },
  };
}

/** The spec's item ids by key. */
export const SPEC_ITEMS = (await seed()).upgradeSeedSpec().items;

/** Each spec system's key by its name, as `storedWorld` ids it. */
const KEY_OF = await (async () => {
  const spec = (await seed()).upgradeSeedSpec();
  return Object.fromEntries(
    Object.entries({ ...spec.d100, ...spec.mixed }).map(([key, entry]) => [entry.name, key])
  );
})();

/** The start snapshot 1.38.0 stores for a run started under its task's own mode. */
export const STARTED = {
  task: { id: 'parity-fen-eels', resolutionMode: 'd100', checkEnabled: true },
  check: {},
  events: [],
  rules: {},
  useLegacyTaskItemSelectionMode: false,
  eventSelectionMode: null,
  eventLimit: undefined,
  eventPolicy: null,
  conditions: {},
};

/** Answers for a walk whose reloads store `snapshots` in turn. */
export function answering(snapshots, extra = {}) {
  const queue = [...snapshots];
  return {
    createParityItems: [],
    createGatheringSystem: ({ name }) => ({ id: `sys-${KEY_OF[name]}`, name, components: {} }),
    storedRunSnapshot: structuredClone(STARTED),
    storeRunSnapshot: ({ snapshot }) => snapshot,
    worldSnapshot: () => queue.shift(),
    toastFacts: [],
    noticeCopy: langCopy,
    noticeFrame: { frame: { width: 360, height: 120 }, warnings: [] },
    startTimedRun: 'run-1',
    storeMigrationVersion: '1.37.0',
    ...extra,
  };
}

export const rowsOf = async () => {
  const { GATHERING_ROWS } = await import('../../scripts/foundry-smoke/parity/gatheringRows.mjs');
  return (id) => GATHERING_ROWS.find((row) => row.id === id);
};
