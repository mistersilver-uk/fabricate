/**
 * The shared harnesses take a localizer as an option: the keyed stand-in renders `localized(key,
 * data)` tokens through each seam, and the default or the restore thunk leaves the stub in place.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { startDryRunStep } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';

import {
  disposeManagerSuite,
  managerComponents,
  settleBetweenTests,
  useKeyedLocalization,
} from './components/manager-mounted-shared.js';
import { installPreviewSuite } from './components/recipe-preview-iterative-harness.js';
import { createRecordingServices } from './helpers/adminSectionCorpus.js';
import { createServices } from './helpers/adminStoreServices.js';
import { withProductionApplication } from './helpers/extension-composition-harness.js';
import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { createActionEditorHarness } from './helpers/iterativeActionEditorHarness.js';
import { iterativeCommandWorld } from './helpers/iterativeCommandWorld.js';
import { installWorkpieceEnv, workpieceModel } from './helpers/iterativeJournalListing.js';
import { oneStep, preview } from './helpers/iterativePreviewWorld.js';
import { createKeyedI18n, localized, localizedIn } from './helpers/localizedCopy.js';
import { swapI18n } from './helpers/manager/managerLocalization.js';
import { installComponentTestGlobals } from './helpers/svelte-component-harness.js';
import { setupDOM, teardownDOM } from './helpers/svelte-dom.js';

const KEY = 'FABRICATE.App.Crafting.Detail.Duration';
const DATA_KEY = 'FABRICATE.Admin.Manager.World.Downtime.Tablist';
const keyed = createKeyedI18n();
const GLOBALS = [
  'game',
  'foundry',
  'Hooks',
  'ui',
  'fromUuid',
  'fromUuidSync',
  'ChatMessage',
  'Roll',
  'Text',
  'Comment',
];

/** Hold the ambient globals the harness installs, and return the thunk that puts them back. */
function holdGlobals() {
  const held = GLOBALS.map((name) => [name, Object.hasOwn(globalThis, name), globalThis[name]]);
  return () => {
    for (const [name, present, value] of held) {
      if (present) globalThis[name] = value;
      else delete globalThis[name];
    }
  };
}

/** Run `body` and put the ambient globals the harness installs back as they were. */
async function withGlobalsRestored(body) {
  const restore = holdGlobals();
  try {
    return await body();
  } finally {
    restore();
  }
}

/** A localizer that remembers the keys it was asked for without data, and answers as `i18n`. */
function spyOn(i18n) {
  const keys = [];
  const localize = (key, data) => {
    if (!data) keys.push(key);
    return data ? i18n.format(key, data) : i18n.localize(key);
  };
  return { keys, localize };
}

describe('the keyed stand-in is one injected i18n', () => {
  it('renders a key and its data as the tokens the helper builds', () => {
    assert.equal(keyed.localize(KEY), localized(KEY));
    assert.equal(keyed.format(DATA_KEY, { n: 2 }), localized(DATA_KEY, { n: 2 }));
    assert.deepEqual(localizedIn(keyed.format(DATA_KEY, { n: 2 })), [
      { key: DATA_KEY, data: { n: 2 } },
    ]);
  });
});

describe('installComponentTestGlobals', () => {
  afterEach(() => teardownDOM());

  it('installs the injected i18n, and the default stub without one', () =>
    withGlobalsRestored(() => {
      setupDOM();
      installComponentTestGlobals({ i18n: keyed });
      assert.equal(globalThis.game.i18n.localize(KEY), localized(KEY));
      assert.equal(globalThis.game.i18n.format(DATA_KEY, { n: 2 }), localized(DATA_KEY, { n: 2 }));
      assert.equal(globalThis.game.i18n.has(KEY), true);
      installComponentTestGlobals();
      assert.notEqual(globalThis.game.i18n.localize(KEY), localized(KEY));
      assert.equal(globalThis.game.i18n.localize('not.a.key'), 'not.a.key');
      assert.equal(globalThis.game.i18n.has, undefined);
    }));
});

describe('iterativeCommandWorld', () => {
  it('installs the injected i18n, and the identity stub without one', () =>
    withGlobalsRestored(() => {
      iterativeCommandWorld({ i18n: keyed });
      assert.equal(globalThis.game.i18n.localize(KEY), localized(KEY));
      iterativeCommandWorld();
      assert.equal(globalThis.game.i18n.localize(KEY), KEY);
      assert.equal(globalThis.game.i18n.format(KEY, { n: 1 }), KEY);
    }));
});

describe('the admin services doubles', () => {
  it('createServices localizes through the injected i18n, and by identity without one', () => {
    const system = { id: 'sys1' };
    assert.equal(createServices(system, [], [], { i18n: keyed }).localize(KEY), localized(KEY));
    assert.equal(createServices(system).localize(KEY), KEY);
  });

  it('createRecordingServices localizes through the injected i18n, and by identity without one', () => {
    assert.equal(createRecordingServices({ i18n: keyed }).services.localize(KEY), localized(KEY));
    assert.equal(createRecordingServices().services.localize(KEY), KEY);
  });
});

describe('the iterative model worlds', () => {
  let restoreGlobals;
  before(() => {
    restoreGlobals = holdGlobals();
    installFoundryUtilsEnv();
    installWorkpieceEnv();
  });
  after(() => restoreGlobals());

  it('preview renders the injected localizer into the model, and the lang-backed one by default', () => {
    const modelWith = (options) => {
      const world = preview(oneStep(), options);
      return JSON.stringify(world.model(startDryRunStep(world.dryRun)));
    };
    const spy = spyOn(keyed);
    const injected = modelWith({ localize: spy.localize });
    assert.ok(spy.keys.length > 0, 'the model localized at least one key');
    assert.ok(
      spy.keys.some((key) => injected.includes(localized(key))),
      'a keyed token reached the model'
    );
    assert.deepEqual(localizedIn(modelWith({})), []);
  });

  it('workpieceListing renders the injected localizer into the run, and the lang-backed one by default', () => {
    const spy = spyOn(keyed);
    const injected = JSON.stringify(workpieceModel('iterative-record', { localize: spy.localize }));
    assert.ok(spy.keys.length > 0, 'the listing localized at least one key');
    assert.ok(
      spy.keys.some((key) => injected.includes(localized(key))),
      'a keyed token reached the run'
    );
    assert.deepEqual(localizedIn(JSON.stringify(workpieceModel('iterative-record'))), []);
  });
});

describe('withProductionApplication', () => {
  const application = {
    modulePath: '/src/ui/SvelteCraftingSystemManagerApp.svelte.js',
    exportName: 'SvelteCraftingSystemManagerApp',
    ApplicationV2: class {},
    hooks: { on: () => 1, off: () => {}, once: () => 1 },
  };

  it('installs the injected i18n for the run, and the identity stub without one', async () => {
    await withProductionApplication({ ...application, i18n: keyed }, () => {
      assert.equal(globalThis.game.i18n.localize(KEY), localized(KEY));
    });
    await withProductionApplication(application, () => {
      assert.equal(globalThis.game.i18n.localize(KEY), KEY);
    });
  });
});

describe('the manager harness swaps', () => {
  before(() => managerComponents());
  afterEach(() => settleBetweenTests());

  it('useKeyedLocalization swaps localize, format and has, and its thunk puts all three back', () => {
    const { i18n } = globalThis.game;
    const before = { localize: i18n.localize, format: i18n.format, has: i18n.has };
    const restore = useKeyedLocalization();
    assert.equal(i18n.localize(KEY), localized(KEY));
    assert.equal(i18n.format(DATA_KEY, { n: 1 }), localized(DATA_KEY, { n: 1 }));
    assert.equal(i18n.has(KEY), true);
    restore();
    assert.deepEqual({ localize: i18n.localize, format: i18n.format, has: i18n.has }, before);
    assert.equal(Object.hasOwn(i18n, 'has'), false);
  });

  it('settleBetweenTests restores localize, format and has after a swap that was never undone', async () => {
    const { i18n } = globalThis.game;
    useKeyedLocalization();
    swapI18n({ has: () => true });
    await settleBetweenTests();
    assert.equal(i18n.localize(KEY), KEY);
    assert.equal(i18n.format(KEY, { n: 1 }), KEY);
    assert.equal(Object.hasOwn(i18n, 'has'), false);
  });

  it('a shared keyed instance survives settleBetweenTests unchanged', () =>
    withGlobalsRestored(async () => {
      const shared = createKeyedI18n();
      const before = { ...shared };
      installComponentTestGlobals({ i18n: shared });
      await settleBetweenTests();
      assert.deepEqual({ ...shared }, before);
      assert.equal(shared.localize(KEY), localized(KEY));
      assert.equal(Object.hasOwn(shared, 'has'), true);
    }));

  it('the Action editor harness draws the injected text lookup, and the shipped one by default', async () => {
    const world = { library: { version: 2, counters: [], actions: [] }, routed: null, recipes: [] };
    const text = (key, fallback) => (keyed.has(key) ? keyed.localize(key) : fallback);
    const draw = async (options) => {
      const editor = createActionEditorHarness(world, options);
      await editor.load();
      await editor.open(null);
      const drawn = localizedIn(editor.target.textContent);
      await editor.close();
      return drawn;
    };
    assert.ok((await draw({ text })).length > 0, 'the editor drew a keyed token');
    assert.deepEqual(await draw({}), []);
  });
});

describe('installPreviewSuite', () => {
  installPreviewSuite({ useLocalization: useKeyedLocalization });
  const SEAM = { ran: 0 };
  beforeEach(() => {
    SEAM.ran += 1;
  });
  afterEach(() => {
    const { i18n } = globalThis.game;
    assert.equal(i18n.localize(KEY), KEY, 'the suite hook restored the localizer');
    assert.equal(Object.hasOwn(i18n, 'has'), false, 'the suite hook restored has');
  });
  after(() => assert.ok(SEAM.ran > 0));

  it('installs the injected localization for each test', () => {
    assert.equal(globalThis.game.i18n.localize(KEY), localized(KEY));
    assert.equal(globalThis.game.i18n.has(KEY), true);
  });
});

after(() => disposeManagerSuite());
