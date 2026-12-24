import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach, beforeEach } from 'node:test';

import {
  APP_LOCALIZER_RAW_MODULES,
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { installMacroHooks } from '../helpers/macroHooksFake.js';
import { defineStructureContract } from '../helpers/structureContract.js';
import {
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const currencyCopy = (name) => localized(`FABRICATE.Admin.Manager.CurrencyUnits.${name}`);

/** World > Currency with its macro branch, mounted on its own. */
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-world-currency-macros-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/actions/dragDrop.js',
    'src/ui/svelte/util/dropUtils.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/util/overlayBounds.js',
    'src/ui/svelte/util/essenceIcons.js',
    'src/ui/labelInName.js',
    'src/ui/svelte/util/foundryIconVocabulary.js',
    'src/ui/svelte/util/foundryIconCatalogue.js',
    'src/ui/svelte/util/foundryIconCatalogue.json',
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/pickerOptionModel.js',
    ...APP_LOCALIZER_RAW_MODULES,
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/model/macroReference.js',
  ],
  compiledModules: [
    // The app's one select and its whole compiled closure, spread rather than copied.
    ...SELECT_COMPILED_MODULES,
    // A `.svelte` the tree renders but the harness omits HANGS the suite (# cancelled) rather
    // than failing it, so every one is named.
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/IconPicker.svelte',
    'src/ui/svelte/components/SearchablePopover.svelte',
    'src/ui/svelte/components/SearchablePopoverPanel.svelte',
    'src/ui/svelte/components/Field.svelte',
    // The manager's labelled push-button, which the currency card header and each unit render.
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/Callout.svelte',
    'src/ui/svelte/apps/manager/world/WorldCurrencyMacros.svelte',
    'src/ui/svelte/apps/manager/world/WorldCurrencyTab.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/world/WorldCurrencyTab.svelte',
});

function flushRender() {
  return new Promise((resolveTick) => setTimeout(resolveTick, 0));
}

const UNITS = Object.freeze([
  { id: 'gp', label: 'Gold', abbreviation: 'gp', actorPath: 'system.currency.gp', contains: [] },
  { id: 'sp', label: 'Silver', abbreviation: 'sp', actorPath: 'system.currency.sp', contains: [] },
]);

const PROVIDERS = Object.freeze([{ id: 'dnd5e-inventory', label: 'D&D 5e actor inventory' }]);

const hook = (root, selector) => root.querySelector(selector);

function assertHooks(root, selectors, present) {
  for (const selector of selectors) {
    assert.equal(Boolean(hook(root, selector)), present, `${selector} rendered=${present}`);
  }
}

let restoreCopy;
before(async () => {
  await harness.setup();
  restoreCopy = installKeyedI18n();
});
after(() => {
  restoreCopy();
  harness.teardown();
});
afterEach(() => harness.remount());

defineStructureContract(
  'drops a macro through the shared drop pipeline',
  'src/ui/svelte/apps/manager/world/WorldCurrencyMacros.svelte',
  { names: ['dragDrop'], calls: ['resolveDropData'], compares: ['Macro'] }
);

describe('World > Currency macro warning (mounted)', () => {
  it('warns above the zones that the Increment macro may run twice', async () => {
    const root = await harness.mount({ currencyUnits: UNITS, currencySpendStrategy: 'macro' });

    const warning = hook(root, '[data-world-currency-macro-warning]');
    const zones = hook(root, '[data-world-currency-macros]');
    assert.ok(warning, 'the warning renders under the macro strategy');
    assert.equal(warning.getAttribute('role'), 'note');
    assert.equal(warning.getAttribute('data-callout-tone'), 'warning');
    assert.ok(
      warning.compareDocumentPosition(zones) & 4,
      'the warning comes before the macro zones'
    );
    assert.equal(
      warning.querySelector('.manager-callout-title').textContent.trim(),
      currencyCopy('MacroReplayWarningTitle')
    );
    assert.equal(
      warning.querySelector('.manager-callout-text').textContent.trim(),
      currencyCopy('MacroReplayWarning')
    );
    assert.ok(
      !warning.querySelector(
        'a, button, input, select, textarea, [tabindex], [aria-live], [role="alert"]'
      ),
      'it holds no focusable element or live region'
    );
  });

  it('shows no macro warning under the other strategies', async () => {
    for (const [strategy, providers] of [
      ['actorProperty', []],
      ['actorInventory', []],
      ['actorInventory', PROVIDERS],
    ]) {
      const root = await harness.mount({
        currencyUnits: UNITS,
        currencySpendStrategy: strategy,
        currencyProviderOptions: providers,
      });
      assertHooks(
        root,
        ['[data-world-currency-macro-warning]', '[data-world-currency-macros]'],
        false
      );
    }
  });

  it('asks the macros to stay pure and Increment to return true, through shipped keys', () => {
    const shipped = JSON.parse(readFileSync(resolve(repoRoot, 'lang/en.json'), 'utf8')).FABRICATE
      .Admin.Manager.CurrencyUnits;
    for (const leaf of ['MacroCanAffordHint', 'MacroBalanceHint']) {
      assert.ok(shipped[leaf].endsWith('It must not change anything.'), `${leaf} asks for purity`);
    }
    assert.match(
      shipped.MacroIncrementHint,
      /Return true once the coins are added\. Optional — [^.]*\.$/,
      'the Optional sentence stays last'
    );
  });
});

describe('World > Currency linked macro zones follow a rename (mounted)', () => {
  const FIELDS = ['canAfford', 'increment', 'decrement', 'balance'];
  const NO_LINKS = { canAfford: '', increment: '', decrement: '', balance: '' };
  let hooks;
  let docs;
  let asked;
  let previousFromUuid;

  const doc = (uuid, name, img = `${name}.png`) => ({ uuid, name, img });
  const links = (extra) => ({ ...NO_LINKS, ...extra });
  const zone = (root, key) => root.querySelector(`[data-world-currency-macro="${key}"]`);
  const nameOf = (root, key) => zone(root, key).querySelector('.manager-environment-scene-name');
  const imgOf = (root, key) => zone(root, key).querySelector('img')?.getAttribute('src') ?? '';
  const isMissing = (root, key) =>
    Boolean(zone(root, key).querySelector('[data-world-currency-macro-missing]'));

  async function settle() {
    for (let index = 0; index < 6; index += 1) await Promise.resolve();
    await flushRender();
  }

  async function mountLinked(currencyMacros, extra = {}) {
    const calls = { set: [], clear: [] };
    const root = await harness.mount({
      currencyUnits: UNITS,
      currencySpendStrategy: 'macro',
      currencyMacros,
      onSetCurrencyMacro: async (...args) => {
        calls.set.push(args);
      },
      onClearCurrencyMacro: async (key) => {
        calls.clear.push(key);
      },
      ...extra,
    });
    await settle();
    return { root, calls };
  }

  async function rename(uuid, changes) {
    docs.set(uuid, { ...docs.get(uuid), ...changes });
    globalThis.Hooks.callAll('updateMacro', docs.get(uuid), changes);
    await settle();
  }

  let restoreMacroCopy;
  before(() => (restoreMacroCopy = installKeyedI18n()));
  after(() => restoreMacroCopy());
  beforeEach(() => {
    hooks = installMacroHooks();
    docs = new Map([
      ['Macro.a', doc('Macro.a', 'Alpha')],
      ['Macro.b', doc('Macro.b', 'Beta')],
      ['Macro.c', doc('Macro.c', 'Gamma')],
    ]);
    asked = [];
    previousFromUuid = globalThis.fromUuid;
    Object.assign(globalThis, {
      fromUuid: async (uuid) => {
        asked.push(uuid);
        return docs.get(uuid) ?? null;
      },
    });
  });

  afterEach(() => {
    hooks.restore();
    if (previousFromUuid) Object.assign(globalThis, { fromUuid: previousFromUuid });
    else delete globalThis.fromUuid;
  });

  it('shows the renamed macro, and an img-only update changes the thumbnail', async () => {
    const { root, calls } = await mountLinked(links({ canAfford: 'Macro.a' }));
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Alpha');
    await rename('Macro.a', { name: 'Alpha 2' });
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Alpha 2');
    assert.equal(imgOf(root, 'canAfford'), 'Alpha.png');
    await rename('Macro.a', { img: 'new.png' });
    assert.equal(imgOf(root, 'canAfford'), 'new.png');
    assert.deepEqual(calls, { set: [], clear: [] }, 'a rename writes and unlinks nothing');
  });

  it('reads a deleted macro as missing, and a late rename does not revive it', async () => {
    const { root, calls } = await mountLinked(links({ canAfford: 'Macro.a' }));
    const gone = docs.get('Macro.a');
    docs.delete('Macro.a');
    globalThis.Hooks.callAll('deleteMacro', gone);
    await settle();
    assert.ok(isMissing(root, 'canAfford'), 'a deleted macro reads missing');
    globalThis.Hooks.callAll('updateMacro', { ...gone, name: 'Late' }, { name: 'Late' });
    await settle();
    assert.ok(isMissing(root, 'canAfford'), 'still missing after a late rename');
    assert.ok(!zone(root, 'canAfford').textContent.includes('Alpha'));
    assert.ok(!zone(root, 'canAfford').textContent.includes('Late'));
    assert.deepEqual(calls.clear, [], 'a delete never auto-unlinks');
  });

  it('follows no macro outside macro mode, and resolves names again on entering it', async () => {
    const root = await harness.mount({
      currencyUnits: UNITS,
      currencySpendStrategy: 'actorProperty',
      currencyMacros: links({ canAfford: 'Macro.a' }),
    });
    await settle();
    assert.equal(hooks.live(), 0, 'no macro document is watched');
    assert.deepEqual(asked, []);
    await harness.setProps({ currencySpendStrategy: 'macro' });
    await settle();
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Alpha');
    assert.equal(hooks.live(), 2);
    await harness.setProps({ currencySpendStrategy: 'actorProperty' });
    await settle();
    assert.equal(hooks.live(), 0, 'leaving macro mode stops the watch');
  });

  it('removes its subscriptions on unmount, so a later rename changes nothing', async () => {
    const { root } = await mountLinked(links({ canAfford: 'Macro.a' }));
    assert.equal(hooks.live(), 2);
    harness.remount();
    assert.equal(hooks.live(), 0);
    globalThis.Hooks.callAll('updateMacro', docs.get('Macro.a'), { name: 'Gone' });
    await settle();
    assert.ok(!root.textContent.includes('Gone'));
  });

  it('re-reads nothing for an unrelated prop edit or an equal-valued links object', async () => {
    const { root } = await mountLinked(links({ canAfford: 'Macro.a' }));
    assert.deepEqual(asked, ['Macro.a']);
    await harness.setProps({ currencyValidationErrors: ['x'] });
    await settle();
    await harness.setProps({ currencyMacros: links({ canAfford: 'Macro.a' }) });
    await settle();
    assert.deepEqual(asked, ['Macro.a'], 'no second read');
    assert.equal(hooks.live(), 2);
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Alpha');
  });

  it('keeps "Macro unresolved" with no fromUuid, holding two subscriptions per linked field', async () => {
    delete globalThis.fromUuid;
    const { root } = await mountLinked(links({ canAfford: 'Macro.a' }));
    assert.ok(isMissing(root, 'canAfford'));
    assert.equal(
      zone(root, 'canAfford').querySelector('[data-world-currency-macro-missing]').textContent,
      currencyCopy('MacroMissing')
    );
    assert.equal(hooks.live(), 2);
  });

  it('never shows the old macro name or icon under a relinked uuid', async () => {
    const { root } = await mountLinked(links({ canAfford: 'Macro.a', increment: 'Macro.b' }));
    let release;
    Object.assign(globalThis, {
      fromUuid: (uuid) =>
        new Promise((done) => {
          if (uuid === 'Macro.c') release = () => done(docs.get(uuid));
          else done(docs.get(uuid) ?? null);
        }),
    });
    await harness.setProps({
      currencyMacros: links({ canAfford: 'Macro.c', increment: 'Macro.b' }),
    });
    await settle();
    const pending = zone(root, 'canAfford');
    assert.ok(
      !pending.textContent.includes('Alpha'),
      'the old name is gone while the new read waits'
    );
    assert.ok(!pending.querySelector('img'), 'and so is the old icon');
    assert.equal(
      nameOf(root, 'increment').textContent.trim(),
      'Beta',
      'the other field keeps its name'
    );
    release();
    await settle();
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Gamma');
    assert.equal(imgOf(root, 'canAfford'), 'Gamma.png');
    for (const key of ['canAfford', 'increment']) {
      assert.notEqual(nameOf(root, key).textContent.trim(), docs.get('Macro.c').uuid);
      assert.ok(!nameOf(root, key).textContent.includes('Macro.'), 'no zone prints a uuid');
    }
  });

  it('keeps the new name through an unrelated edit and linking a second field', async () => {
    const { root } = await mountLinked(links({ canAfford: 'Macro.a' }));
    await rename('Macro.a', { name: 'Alpha 2' });
    await harness.setProps({ currencyValidationErrors: ['x'] });
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Alpha 2');
    await settle();
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Alpha 2');
    const held = [];
    Object.assign(globalThis, {
      fromUuid: (uuid) =>
        new Promise((done) => {
          held.push(() => done(docs.get(uuid)));
        }),
    });
    await harness.setProps({
      currencyMacros: links({ canAfford: 'Macro.a', increment: 'Macro.b' }),
    });
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Alpha 2', 'kept while reads wait');
    for (const release of held) release();
    await settle();
    assert.equal(nameOf(root, 'canAfford').textContent.trim(), 'Alpha 2', 'settled');
    assert.equal(nameOf(root, 'increment').textContent.trim(), 'Beta');
  });

  it('holds two subscriptions per linked field, shared uuids included, and drops all on unmount', async () => {
    await mountLinked(
      links({
        canAfford: 'Macro.a',
        increment: 'Macro.b',
        decrement: 'Macro.c',
        balance: 'Macro.a',
      })
    );
    assert.equal(hooks.live(), FIELDS.length * 2);
    assert.equal(hooks.live('updateMacro'), 4);
    harness.remount();
    assert.equal(hooks.live(), 0);
  });
});
