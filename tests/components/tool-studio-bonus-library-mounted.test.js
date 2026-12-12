/**
 * The Tool editor's bonus section, the world modifier library, with its copy asserted by key under
 * the app root's localizer as the manager mounts it.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { TOOL_STUDIO_MODULES, modifiers, props, tool } from '../helpers/toolStudioFixtures.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-tool-bonus-library-',
  ...TOOL_STUDIO_MODULES,
});

const EDITOR = 'FABRICATE.Admin.Manager.Tools.Editor';
let restoreI18n;
let mountAsRoot;

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
  const { mountWithLocalizer } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
  const bridge = await harness.loadRawModule('src/ui/svelte/util/foundryBridge.js');
  mountAsRoot = mountWithLocalizer(
    (overrides, options) => harness.mount(overrides, options),
    bridge.localize,
    bridge.foundryTooltips
  );
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

describe('Tool Studio editor: the bonus is the world modifier library', () => {
  // ── THE BONUS SECTION IS THE WORLD MODIFIER LIBRARY ──────
  it('draws the world modifier library as a single-select ROW list, one row per entry', async () => {
    const root = await mountAsRoot(props({ activeTab: 'requirements' }));

    const rows = [...root.querySelectorAll('[data-tool-bonus-modifier]')];
    assert.deepEqual(
      rows.map((row) => row.dataset.toolBonusModifier),
      ['mod-prof', 'mod-int', 'mod-guidance'],
      'one row per library entry, in library order'
    );
    assert.deepEqual(
      rows.map((row) => row.classList.contains('manager-modifier-readonly-row')),
      [true, true, true],
      'each entry is the Checks Studio modifier ROW'
    );
    const bonusCard = root.querySelector('[data-tool-rule-card="bonus"]');
    assert.ok(
      !bonusCard.querySelector('.manager-resolution-option'),
      'and no option-card markup survives in the bonus section'
    );
    assert.ok(
      !bonusCard.querySelector('[data-radio-card-group]'),
      'nor the option-card group that wrapped them'
    );
    assert.deepEqual(
      rows.map((row) => row.querySelector('.manager-modifier-readonly-label').textContent.trim()),
      modifiers.map((modifier) => modifier.label),
      'the row carries the entry’s name'
    );
    assert.deepEqual(
      rows.map((row) =>
        row.querySelector('.manager-modifier-readonly-expression').textContent.trim()
      ),
      modifiers.map((modifier) => modifier.expression),
      'and its expression, in the row’s own mono cell'
    );
    assert.deepEqual(
      rows.map((row) => row.querySelector('input[type="radio"]').checked),
      [true, false, false],
      '`@prof` selects the entry whose expression it is'
    );
    assert.deepEqual(
      [...new Set(rows.map((row) => row.querySelector('input[type="radio"]').name))],
      ['tool-bonus-modifier'],
      'one radio group name across the rows, so arrow keys traverse it as one control'
    );
    // No third line: the expression follows the name directly.
    assert.equal(
      rows[0].querySelector('.manager-modifier-readonly-label').nextElementSibling.tagName,
      'CODE',
      'the expression follows the name directly, with no description between them'
    );
    assert.equal(
      root.querySelector('[data-tool-bonus-note]').textContent.trim(),
      rendered(`${EDITOR}.BonusApplied`, { expression: tool().bonus.expression }),
      'the bonus note states the picked expression'
    );
  });

  it('states that nothing is added until a modifier is picked', async () => {
    const root = await mountAsRoot(
      props({ activeTab: 'requirements', tool: tool({ bonus: { enabled: true, expression: '' } }) })
    );

    assert.deepEqual(
      [...root.querySelectorAll(':scope [data-tool-bonus-modifier] input[type="radio"]')].map(
        (radio) => radio.checked
      ),
      [false, false, false]
    );
    assert.equal(
      root.querySelector('[data-tool-bonus-note]').textContent.trim(),
      localized(`${EDITOR}.BonusUnset`),
      'the bonus note states that nothing is added'
    );
  });

  // ── WHERE THE BONUS LANDS: a benefit, per kind of check ───────────────────────
  it('previews the bonus as a benefit for each kind of check, and updates with the pick', async () => {
    const rows = (root) =>
      [...root.querySelectorAll('[data-tool-bonus-behaviour-row]')].map((row) => [
        row.dataset.toolBonusBehaviourRow,
        row.querySelector('dt').textContent.trim(),
        row.querySelector('dd').textContent.trim(),
      ]);
    const root = await mountAsRoot(
      props({
        activeTab: 'requirements',
        tool: tool({ bonus: { enabled: true, expression: '2' } }),
      })
    );
    // A bare number reads signed on the summed rows and unsigned on the count row.
    const behaviour = (expressions) =>
      [
        ['sum-over', 'BehaviourSumOver', expressions[0]],
        ['sum-under', 'BehaviourSumUnder', expressions[0]],
        ['count', 'BehaviourCount', expressions[1]],
      ].map(([id, name, expression]) => [
        id,
        localized(`${EDITOR}.${name}`),
        rendered(`${EDITOR}.${name}Value`, { expression }),
      ]);
    assert.deepEqual(rows(root), behaviour(['+2', '2']));

    await harness.setProps({ tool: tool({ bonus: { enabled: true, expression: '@prof' } }) });
    assert.deepEqual(
      rows(root),
      behaviour(['@prof', '@prof']),
      'an expression is named as written'
    );

    await harness.setProps({ tool: tool({ bonus: { enabled: true, expression: '' } }) });
    assert.ok(!root.querySelector('[data-tool-bonus-behaviour]'), 'no bonus, no preview');
  });

  // ── AN EXPRESSION THE LIBRARY DOES NOT CONTAIN IS NOT DISCARDED ──────────────────────────
  it('keeps a hand-typed expression as its own row and lets a library entry replace it', async () => {
    const patches = [];
    const typed = '@abilities.str.mod + 2';
    const root = await mountAsRoot(
      props({
        activeTab: 'requirements',
        tool: tool({ bonus: { enabled: true, expression: typed } }),
        onPatch: (patch) => {
          patches.push(patch);
        },
      })
    );

    const rows = [...root.querySelectorAll('[data-tool-bonus-modifier]')];
    assert.equal(rows.length, 4, 'the authored value joins the three library entries');
    const custom = rows[0];
    assert.equal(
      custom.dataset.toolBonusModifier,
      'fabricate:tool-bonus-custom',
      'and it is FIRST, because it is the answer the record currently holds'
    );
    assert.equal(
      custom.querySelector('.manager-modifier-readonly-label').textContent.trim(),
      localized(`${EDITOR}.BonusCustom`)
    );
    assert.equal(
      custom.querySelector('.manager-modifier-readonly-expression').textContent.trim(),
      typed
    );
    assert.equal(custom.querySelector('input[type="radio"]').checked, true);
    // THE SENTENCE IS A SIBLING OF THE ROW.
    const hint = root.querySelector('[data-tool-bonus-custom-hint]');
    assert.equal(
      hint.textContent.trim(),
      localized(`${EDITOR}.BonusCustomHint`),
      'the row says why it is not in the library'
    );
    assert.equal(
      custom.querySelector('input[type="radio"]').getAttribute('aria-describedby'),
      hint.id,
      'and the sentence is announced with the option it explains'
    );
    assert.deepEqual(
      rows.slice(1).map((row) => row.querySelector('input[type="radio"]').checked),
      [false, false, false]
    );

    rows[2].querySelector('input[type="radio"]').click();
    assert.deepEqual(
      patches.map((patch) => patch.bonus?.expression),
      [modifiers[1].expression],
      'picking a library entry replaces the typed value'
    );
  });

  // ── AND THE LIBRARY CAN BE EMPTY ─────────────────────────────────────────────────────────
  it('states the empty world modifier library the way the prerequisite list does', async () => {
    const root = await mountAsRoot(
      props({
        activeTab: 'requirements',
        modifierOptions: [],
        tool: tool({ bonus: { enabled: true, expression: '' } }),
      })
    );

    assert.equal(
      root.querySelector('[data-tool-bonus-empty]').textContent.trim(),
      localized(`${EDITOR}.NoModifiers`)
    );
    assert.ok(
      !root.querySelector('[data-tool-bonus-list]'),
      'and no empty list frame around nothing'
    );
    assert.equal(
      root.querySelector('[data-tool-bonus-note]').textContent.trim(),
      localized(`${EDITOR}.BonusUnset`),
      'and the standing note still says what the section resolves to'
    );
  });
});
