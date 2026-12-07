/**
 * The player check card states a count check's successes needed beside its pool line,
 * by its key and count, and never a DC.
 */
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CHECK_CARD_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CHECK_CARD = 'src/ui/svelte/apps/crafting/detail/CraftingCheckCard.svelte';
const PROMPT = 'FABRICATE.App.RollPrompt';
let restoreI18n;
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-check-card-count-',
  rawModules: [...FOUNDRY_BRIDGE_RAW_MODULES],
  compiledModules: [...CHECK_CARD_COMPILED_MODULES],
  componentPath: CHECK_CARD,
  rootClass: 'fabricate fabricate-app',
});

const card = (extra) => ({
  dc: null,
  rollFormula: '(@skills.smith.rank)d10 · each ≥ 8',
  resolvedFormula: '4d10 · each ≥ 8',
  formulaResolved: true,
  usable: true,
  mandatory: true,
  ...extra,
});

describe('CraftingCheckCard successes needed', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });
  afterEach(harness.remount);

  it('states the count beside the pool line, singular at one, and names no DC', async () => {
    const root = await harness.mount({ check: card({ successesNeeded: 3 }) });
    const needed = root.querySelector('[data-check-successes-needed]');
    assert.equal(needed.textContent.trim(), rendered(`${PROMPT}.CountNeeded`, { count: 3 }));
    assert.equal(needed.dataset.checkSuccessesNeeded, '3');
    assert.equal(
      root.querySelector('[data-check-formula] .fabricate-info-strip-value').textContent,
      card({}).resolvedFormula
    );
    assert.ok(!root.querySelector('[data-check-dc]'), 'a count check has no DC chip');
    harness.remount();
    const one = await harness.mount({ check: card({ successesNeeded: 1 }) });
    assert.equal(
      one.querySelector('[data-check-successes-needed]').textContent.trim(),
      localized(`${PROMPT}.CountNeededOne`)
    );
    harness.remount();
    const zero = await harness.mount({ check: card({ successesNeeded: 0 }) });
    assert.equal(
      zero.querySelector('[data-check-successes-needed]').textContent.trim(),
      rendered(`${PROMPT}.CountNeeded`, { count: 0 })
    );
  });

  it('states nothing where the descriptor names no count', async () => {
    const root = await harness.mount({
      check: card({ dc: 15, rollFormula: '1d20 + 3', resolvedFormula: null }),
    });
    assert.ok(!root.querySelector('[data-check-successes-needed]'));
    assert.ok(Boolean(root.querySelector('[data-check-dc]')), 'positive control: the DC renders');
  });
});
