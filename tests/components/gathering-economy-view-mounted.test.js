import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { flushSync, mount, tick, unmount } from '../../node_modules/svelte/src/index-client.js';
import { setupDOM, teardownDOM } from '../helpers/svelte-dom.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SELECT_COMPILED_MODULES,
  createSvelteCompiler,
} from '../helpers/svelte-component-harness.js';
import { stepMigratedNumberField } from '../helpers/numericKeyboardStep.js';
import {
  assertSelectHasResolvedName,
  chooseSelectOption,
  closeSelectPanel,
  selectOptionLabels,
  selectOptionValues,
  selectTriggerText,
} from '../helpers/select-control.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { IMPLIED_MODULES } from '../helpers/impliedComponentModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const ECONOMY = 'FABRICATE.Admin.Manager.Economy';
let restoreI18n;

let tempRoot;
let GatheringEconomyView;
let mounted;
let target;

// This suite predates `createMountedComponentHarness` and still drives its own temp tree.
const { writeCompiledSvelte, writeRawModule, writeCompiledModule } = createSvelteCompiler(
  repoRoot,
  () => tempRoot
);

/**
 * A rolled economy actor row, spelling out only what a case actually varies.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
function actor(overrides = {}) {
  return {
    actorId: 'a1',
    name: 'Aria',
    img: '',
    current: 3,
    max: 10,
    rolledMax: 10,
    maxOverride: null,
    maxReadOnly: false,
    ...overrides,
  };
}

function makeServices(initialEconomy, actors = []) {
  const calls = { setEconomy: [], setStamina: [], adjustStamina: [], roll: [], getStamina: 0 };
  let economy = initialEconomy;
  const services = {
    getGatheringEconomy: () => economy,
    setGatheringEconomy: (opts) => {
      calls.setEconomy.push(opts);
      economy = opts.economy;
      return Promise.resolve(opts.economy);
    },
    getGatheringStaminaState: () => {
      calls.getStamina += 1;
      return actors;
    },
    setGatheringStamina: (opts) => {
      calls.setStamina.push(opts);
      return Promise.resolve({});
    },
    adjustGatheringStamina: (opts) => {
      calls.adjustStamina.push(opts);
      return Promise.resolve({});
    },
    rollGatheringStamina: (opts) => {
      calls.roll.push(opts);
      return Promise.resolve({});
    },
  };
  return { services, calls };
}

async function mountView(props) {
  target = document.createElement('div');
  // THE APPLICATION ROOT, and it is load-bearing.
  // The regeneration controls are the shared `<Select>`, and
  // `SearchablePopover` PORTALS its panel to the nearest `.fabricate-manager` or
  // `.fabricate-app` — falling back to `<body>` with a console error when it finds neither. This
  // view's production host is the manager, so the mount target says so; without the class every
  // panel lookup in this file would miss and the failure would read as "opened no panel".
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(GatheringEconomyView, { target, props });
  flushSync();
  await tick();
  flushSync();
}

describe('GatheringEconomyView (GM economy panel) mounted behavior', () => {
  before(async () => {
    setupDOM();
    globalThis.Text = document.createTextNode('').constructor;
    globalThis.Comment = document.createComment('').constructor;
    globalThis.game = {
      i18n: { localize: (key) => key, format: (key, data) => `${key}:${JSON.stringify(data)}` },
    };
    restoreI18n = installKeyedI18n();

    tempRoot = mkdtempSync(join(tmpdir(), 'fabricate-economy-view-'));
    symlinkSync(resolve(repoRoot, 'node_modules'), join(tempRoot, 'node_modules'), 'junction');

    // `stepperLabels.js` is the shared adjunct-name derivation the view's Steppers import;
    // omitting it leaves the compiled component with an unresolvable import.
    for (const modulePath of [
      ...FOUNDRY_BRIDGE_RAW_MODULES,
      ...LOCALIZE_OR_RAW_MODULES,
      'src/ui/svelte/util/listReorderAnnouncement.js',
      'src/ui/svelte/components/stepperLabels.js',
    ]) {
      writeRawModule(modulePath);
    }
    // The raw closure the shared `<Select>` reaches through `SearchablePopover`.
    for (const modulePath of SEARCHABLE_POPOVER_RAW_MODULES) writeRawModule(modulePath);

    for (const paginationModule of PAGINATION_COMPILED_MODULES) {
      writeCompiledSvelte(paginationModule);
    }
    // The shared `<Select>`'s whole compiled closure, spread rather than copied.
    for (const selectModule of SELECT_COMPILED_MODULES) {
      writeCompiledSvelte(selectModule);
    }
    writeCompiledSvelte('src/ui/svelte/components/Stepper.svelte');
    writeCompiledSvelte('src/ui/svelte/components/Chip.svelte');
    writeCompiledSvelte('src/ui/svelte/components/RadioCardGroup.svelte');
    writeCompiledSvelte('src/ui/svelte/components/Medallion.svelte');
    for (const module of ['InspectorCard', 'Kicker', 'SearchField', 'Well']) {
      writeCompiledSvelte(`src/ui/svelte/components/${module}.svelte`);
    }
    // The manager's ONE labelled push-button.
    writeCompiledSvelte('src/ui/svelte/components/IconButton.svelte');
    // The mode cards' closure, which the view's implied-module entry names.
    for (const module of IMPLIED_MODULES.get(
      'src/ui/svelte/apps/manager/GatheringEconomyView.svelte'
    )) {
      if (module.endsWith('.svelte.js')) writeCompiledModule(module);
      else if (module.endsWith('.svelte')) writeCompiledSvelte(module);
      else writeRawModule(module);
    }
    writeCompiledSvelte('src/ui/svelte/apps/manager/GatheringEconomyView.svelte');
    const mod = await import(
      pathToFileURL(join(tempRoot, 'src/ui/svelte/apps/manager/GatheringEconomyView.svelte.js'))
        .href
    );
    GatheringEconomyView = mod.default;
  });

  after(() => {
    restoreI18n?.();
    if (mounted) unmount(mounted);
    target?.remove();
    teardownDOM();
    if (tempRoot) rmSync(tempRoot, { recursive: true, force: true });
  });

  it('shows two toggle pills; neither active = no limit (with an empty-state hint)', async () => {
    const { services } = makeServices({
      stamina: { enabled: false, regen: { policy: 'none' } },
      nodes: { enabled: false },
    });
    await mountView({ services, systemId: 'sys-1' });
    const options = target.querySelectorAll('[data-economy-mode-option]');
    assert.equal(options.length, 2); // stamina + nodes only — no explicit "none"
    const values = Array.from(options)
      .map((o) => o.getAttribute('data-economy-mode-option'))
      .sort();
    assert.deepEqual(values, ['nodes', 'stamina']);
    // No pill active and the muted no-limit hint is shown.
    assert.ok(target.querySelector('[data-economy-mode-option].is-active') === null);
    options.forEach((o) => assert.equal(o.getAttribute('aria-pressed'), 'false'));
    assert.ok(target.querySelector('[data-economy-no-limit-hint]'));
    unmount(mounted);
    mounted = null;
    target.remove();
  });

  it('writes no economy resolution mode while persisting unrelated economy edits', async () => {
    const { services, calls } = makeServices({
      resolutionMode: 'progressive',
      stamina: { enabled: false, regen: { policy: 'none' } },
      nodes: { enabled: false },
    });
    await mountView({ services, systemId: 'sys-1' });

    assert.ok(target.querySelector('[data-gathering-resolution-mode]') === null);
    assert.ok(target.querySelector('[data-economy-mode-card]'));

    target.querySelector('[data-economy-mode-option="nodes"]').click();
    flushSync();
    assert.equal(
      Object.hasOwn(calls.setEconomy.at(-1).economy, 'resolutionMode'),
      false,
      'the service keeps a legacy slice its stored value; the panel sends none'
    );
    assert.equal(calls.setEconomy.at(-1).economy.nodes.enabled, true);
    unmount(mounted);
    mounted = null;
    target.remove();
  });

  it('marks both pills active when both flags are on (anti-dogpiling combination)', async () => {
    const { services } = makeServices({
      stamina: { enabled: true, regen: { policy: 'none' } },
      nodes: { enabled: true },
    });
    await mountView({ services, systemId: 'sys-1' });
    const stamina = target.querySelector('[data-economy-mode-option="stamina"]');
    const nodes = target.querySelector('[data-economy-mode-option="nodes"]');
    assert.ok(stamina.classList.contains('is-active'));
    assert.ok(nodes.classList.contains('is-active'));
    assert.equal(stamina.getAttribute('aria-pressed'), 'true');
    assert.equal(nodes.getAttribute('aria-pressed'), 'true');
    // Both sub-blocks render at once.
    assert.ok(target.querySelector('[data-economy-regen-card]'));
    assert.ok(target.querySelector('[data-economy-nodes-note]'));
    // No empty-state hint when at least one is on.
    assert.ok(target.querySelector('[data-economy-no-limit-hint]') === null);
    unmount(mounted);
    mounted = null;
    target.remove();
  });

  it('toggles each flag independently and persists via setStamina/setNodes', async () => {
    const { services, calls } = makeServices({
      stamina: { enabled: false, regen: { policy: 'none' } },
      nodes: { enabled: false },
    });
    await mountView({ services, systemId: 'sys-1' });

    // Turn stamina on: persists stamina.enabled = true, nodes still off.
    target.querySelector('[data-economy-mode-option="stamina"]').click();
    flushSync();
    assert.equal(calls.setEconomy.at(-1).economy.stamina.enabled, true);
    assert.equal(calls.setEconomy.at(-1).economy.nodes.enabled, false);

    // Turn nodes on too: both now enabled.
    target.querySelector('[data-economy-mode-option="nodes"]').click();
    flushSync();
    assert.equal(calls.setEconomy.at(-1).economy.stamina.enabled, true);
    assert.equal(calls.setEconomy.at(-1).economy.nodes.enabled, true);

    // Toggle stamina back off: nodes stays on (independent toggles).
    target.querySelector('[data-economy-mode-option="stamina"]').click();
    flushSync();
    assert.equal(calls.setEconomy.at(-1).economy.stamina.enabled, false);
    assert.equal(calls.setEconomy.at(-1).economy.nodes.enabled, true);
    // No legacy `mode` key is ever written.
    assert.equal('mode' in calls.setEconomy.at(-1).economy, false);
    unmount(mounted);
    mounted = null;
    target.remove();
  });

  it('persists config edits and reveals regen + actor controls when stamina is enabled', async () => {
    const actors = [actor()];
    const { services, calls } = makeServices(
      {
        stamina: { enabled: true, regen: { policy: 'overTime', unit: 'hours', amount: '2' } },
        nodes: { enabled: false },
      },
      actors
    );
    await mountView({ services, systemId: 'sys-1' });

    // Stamina mode reveals the regen card and the actor list.
    assert.ok(target.querySelector('[data-economy-regen-card]'));
    const amountInput = target.querySelector('[data-economy-regen-amount]');
    assert.ok(amountInput);
    assert.equal(amountInput.getAttribute('type'), 'text'); // single number-or-formula expression
    assert.ok(target.querySelector('[data-economy-regen-formula]') === null); // separate formula field removed
    assert.equal(target.querySelectorAll('[data-economy-actor-id]').length, 1);

    // The amount field accepts a formula expression and persists it verbatim.
    amountInput.value = '1 + @abilities.con.mod';
    amountInput.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
    assert.equal(calls.setEconomy.at(-1).economy.stamina.regen.amount, '1 + @abilities.con.mod');

    // Max + starting stamina are expression text fields that persist verbatim.
    const maxInput = target.querySelector('[data-economy-stamina-max]');
    assert.ok(maxInput);
    assert.equal(maxInput.getAttribute('type'), 'text');
    maxInput.value = '4 * @abilities.con.mod';
    maxInput.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
    assert.equal(calls.setEconomy.at(-1).economy.stamina.max, '4 * @abilities.con.mod');

    const startInput = target.querySelector('[data-economy-stamina-start]');
    assert.ok(startInput);
    startInput.value = '@abilities.con.mod';
    startInput.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
    assert.equal(calls.setEconomy.at(-1).economy.stamina.start, '@abilities.con.mod');

    // The per-character Roll button (re)rolls that character's pool.
    target.querySelector('[data-economy-actor-id="a1"] [data-economy-actor-roll]').click();
    flushSync();
    assert.equal(calls.roll.at(-1).actorId, 'a1');
    assert.equal(calls.roll.at(-1).systemId, 'sys-1');

    // Enabling the nodes pill (with stamina still on) persists both flags on.
    target.querySelector('[data-economy-mode-option="nodes"]').click();
    flushSync();
    assert.equal(calls.setEconomy.at(-1).economy.nodes.enabled, true);
    assert.equal(calls.setEconomy.at(-1).economy.stamina.enabled, true);
    unmount(mounted);
    mounted = null;
    target.remove();
  });

  it('bulk-saves rolled characters (current + max override) from the header Save', async () => {
    const actors = [
      actor(),
      actor({ actorId: 'a2', name: 'Borin', current: null, max: null, rolledMax: null }), // un-rolled
    ];
    const { services, calls } = makeServices(
      { stamina: { enabled: true, regen: { policy: 'none' } }, nodes: { enabled: false } },
      actors
    );
    await mountView({ services, systemId: 'sys-1' });

    // Set an override on the rolled character, then bulk-save from the header.
    const override = target.querySelector('[data-economy-actor-id="a1"] [data-economy-actor-max]');
    // With no override set, the placeholder shows the base (rolled) max so the GM
    // sees the value they would be overriding.
    assert.equal(
      override.getAttribute('placeholder'),
      '10',
      'max-override placeholder shows the un-overridden rolled max'
    );
    override.value = '15';
    override.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();

    target.querySelector('[data-economy-bulk-save]').click();
    flushSync();
    // Only the rolled character is persisted; the un-rolled one is skipped.
    assert.equal(calls.setStamina.length, 1);
    assert.equal(calls.setStamina[0].actorId, 'a1');
    assert.equal(calls.setStamina[0].maxOverride, 15);
    assert.equal(calls.setStamina[0].current, 3);
    // No per-row save buttons remain.
    assert.ok(
      target.querySelector('[data-economy-actor-id="a1"] .manager-economy-actor-save') === null
    );
    unmount(mounted);
    mounted = null;
    target.remove();
  });

  it('disables the max-override cell for a rolled character whose max is read-only', async () => {
    const actors = [
      actor({ current: 6, maxReadOnly: true }), // rolled, read-only max
      actor({ actorId: 'a2', name: 'Borin', current: 4, max: 8, rolledMax: 8 }), // rolled, writable max
    ];
    const { services } = makeServices(
      { stamina: { enabled: true, regen: { policy: 'none' } }, nodes: { enabled: false } },
      actors
    );
    await mountView({ services, systemId: 'sys-1' });

    const readOnlyMax = target.querySelector(
      '[data-economy-actor-id="a1"] [data-economy-actor-max]'
    );
    assert.equal(readOnlyMax.disabled, true, 'read-only max-override cell is disabled');
    const writableMax = target.querySelector(
      '[data-economy-actor-id="a2"] [data-economy-actor-max]'
    );
    assert.equal(writableMax.disabled, false, 'writable max-override cell is enabled');
    unmount(mounted);
    mounted = null;
    target.remove();
  });

  it('shows un-rolled characters as disabled with an emphasised dice button; rolled get a reset button', async () => {
    const actors = [
      actor({ current: 6 }), // rolled
      actor({ actorId: 'a2', name: 'Borin', current: null, max: null, rolledMax: null }), // un-rolled
    ];
    const { services } = makeServices(
      { stamina: { enabled: true, regen: { policy: 'none' } }, nodes: { enabled: false } },
      actors
    );
    await mountView({ services, systemId: 'sys-1' });

    // Un-rolled: inputs disabled, dice button emphasised.
    const unrolledCurrent = target.querySelector(
      '[data-economy-actor-id="a2"] [data-economy-actor-current]'
    );
    assert.equal(unrolledCurrent.disabled, true);
    const unrolledRoll = target.querySelector(
      '[data-economy-actor-id="a2"] [data-economy-actor-roll]'
    );
    assert.ok(unrolledRoll.classList.contains('is-roll-needed'));
    assert.ok(unrolledRoll.querySelector('.fa-dice-d20'));
    // Its hint, not its name, is the tooltip: the name says the verb, the hint how.
    assert.equal(unrolledRoll.getAttribute('data-tooltip-text'), localized(`${ECONOMY}.RollHint`));
    assert.ok(!unrolledRoll.hasAttribute('title'), 'and no native title stacks a second');

    // Rolled: inputs enabled, the button is a reset (arrows-rotate), not emphasised.
    const rolledCurrent = target.querySelector(
      '[data-economy-actor-id="a1"] [data-economy-actor-current]'
    );
    assert.equal(rolledCurrent.disabled, false);
    const rolledRoll = target.querySelector(
      '[data-economy-actor-id="a1"] [data-economy-actor-roll]'
    );
    assert.equal(rolledRoll.classList.contains('is-roll-needed'), false);
    assert.ok(rolledRoll.querySelector('.fa-arrows-rotate'));
    assert.equal(rolledRoll.getAttribute('data-tooltip-text'), localized(`${ECONOMY}.ResetHint`));
    unmount(mounted);
    mounted = null;
    target.remove();
  });

  it('draws the economy as one card holding a well per character', async () => {
    const { services } = makeServices(
      { stamina: { enabled: true, regen: { policy: 'none' } }, nodes: { enabled: false } },
      [actor(), actor({ actorId: 'a2', name: 'Borin' })]
    );
    await mountView({ services, systemId: 'sys-1' });
    const card = target.querySelector('[data-economy-mode-card]');
    assert.ok(card.classList.contains('fabricate-card'), 'the economy is a card');
    assert.ok(!card.parentElement.closest('.fabricate-card'), 'a card never holds a card');
    const rows = card.querySelectorAll('[data-economy-actor-id]');
    assert.equal(rows.length, 2);
    for (const row of rows) {
      assert.ok(row.classList.contains('fab-well'), 'each character is a well');
      assert.ok(!row.parentElement.closest('.fab-well'), 'a well never holds a well');
    }
    assert.ok(
      Boolean(card.querySelector('[data-economy-actor-search]')?.closest('.fabricate-search')),
      'the character search is the shared search field'
    );
    unmount(mounted);
    mounted = null;
    target.remove();
  });

  it('filters the character list by the search box', async () => {
    const actors = [
      actor({ current: 1, max: 5, rolledMax: 5 }),
      actor({ actorId: 'a2', name: 'Borin', current: 2, max: 8, rolledMax: 8 }),
    ];
    const { services } = makeServices(
      { stamina: { enabled: true, regen: { policy: 'none' } }, nodes: { enabled: false } },
      actors
    );
    await mountView({ services, systemId: 'sys-1' });
    assert.equal(target.querySelectorAll('[data-economy-actor-id]').length, 2);

    const search = target.querySelector('[data-economy-actor-search]');
    search.value = 'bor';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
    const rows = target.querySelectorAll('[data-economy-actor-id]');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].getAttribute('data-economy-actor-id'), 'a2');
    unmount(mounted);
    mounted = null;
    target.remove();
  });
  // ── The two stepper cells ──────────────────────────────────────────────────────
  it('clears the max override to null, never hands Current a null, and still steps from the keyboard', async () => {
    const actors = [actor({ max: 5, maxOverride: 5 })];
    const { services, calls } = makeServices(
      { stamina: { enabled: true, regen: { policy: 'none' } }, nodes: { enabled: false } },
      actors
    );
    await mountView({ services, systemId: 'sys-1' });

    const row = '[data-economy-actor-id="a1"] ';
    const current = target.querySelector(`${row}[data-economy-actor-current]`);
    const override = target.querySelector(`${row}[data-economy-actor-max]`);

    // Native `<input type="number">` stepping, which is the only keyboard path `Stepper` offers:
    // it owns no keydown handler, so `stepUp()` plus the `input` event the browser fires is the
    // faithful simulation. The shared helper also asserts the hook landed on the real `<input>`
    // and that it is still a number input, so a drift to `type="text"` fails here rather than
    // silently losing the arrows.
    assert.equal(
      stepMigratedNumberField(current, 'up', 'the Current cell'),
      '4',
      'ArrowUp steps the Current cell'
    );
    flushSync();

    // Clearing the override is a real edit on a field whose domain admits absence.
    override.value = '';
    override.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
    // Clearing Current is NOT: `allowUnset={false}` makes `onInput` return early on ''.
    current.value = '';
    current.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();

    target.querySelector('[data-economy-bulk-save]').click();
    flushSync();

    assert.equal(calls.setStamina.length, 1);
    assert.equal(
      calls.setStamina[0].maxOverride,
      null,
      'clearing the override persists absence, so the rolled max applies again'
    );
    assert.equal(
      calls.setStamina[0].current,
      4,
      'and Current keeps the keyboard-stepped value rather than being nulled'
    );
    assert.notEqual(calls.setStamina[0].current, null, 'a cosmetic-zero field never persists null');
    unmount(mounted);
    mounted = null;
    target.remove();
  });

  it('offers the regeneration policy and unit as the app’s own lists, named by their captions', async () => {
    // BOTH REGEN SELECTS. `[data-economy-regen-policy]` and `[data-economy-regen-unit]` sit
    // beside the regen card's amount field, and are asserted here so a conversion cannot
    // reorder, relabel or unname either of them without a failure.
    const { services } = makeServices(
      {
        stamina: { enabled: true, regen: { policy: 'overTime', unit: 'hours', amount: '2' } },
        nodes: { enabled: false },
      },
      []
    );
    await mountView({ services, systemId: 'sys-1' });

    const policy = '[data-economy-regen-policy]';
    const unit = '[data-economy-regen-unit]';
    assert.deepEqual(selectOptionValues(target, policy), ['none', 'overTime']);
    assert.deepEqual(selectOptionLabels(target, policy), [
      localized(`${ECONOMY}.RegenPolicyNone`),
      localized(`${ECONOMY}.RegenPolicyElapsed`),
    ]);
    // CLOSE IT BEFORE OPENING THE NEXT. Nothing dismisses a panel in a mounted suite.
    closeSelectPanel(target, policy);
    assert.deepEqual(selectOptionValues(target, unit), ['minutes', 'hours', 'days', 'weeks']);
    // THE LABEL IS THE `<option>`'s OWN TEXT.
    const unitLabels = ['minutes', 'hours', 'days', 'weeks'].map((name) =>
      localized(`${ECONOMY}.Unit.${name}`)
    );
    assert.deepEqual(selectOptionLabels(target, unit), unitLabels);

    // Both wrappers were deleted rather than demoted: each existed only to caption its select.
    closeSelectPanel(target, unit);
    assert.equal(assertSelectHasResolvedName(target, policy), localized(`${ECONOMY}.RegenPolicy`));
    assert.equal(assertSelectHasResolvedName(target, unit), localized(`${ECONOMY}.RegenPer`));
    assert.equal(selectTriggerText(target, unit), unitLabels[1]);

    unmount(mounted);
    mounted = null;
    target.remove();
  });

  it('routes a regeneration unit change through the caller’s own typed value', async () => {
    const { services, calls } = makeServices(
      {
        stamina: { enabled: true, regen: { policy: 'overTime', unit: 'hours', amount: '2' } },
        nodes: { enabled: false },
      },
      []
    );
    await mountView({ services, systemId: 'sys-1' });

    chooseSelectOption(target, '[data-economy-regen-unit]', 'days');
    flushSync();
    assert.equal(
      calls.setEconomy.at(-1).economy.stamina.regen.unit,
      'days',
      '`onChange` hands back the caller’s OWN value, so no call site coerces a string'
    );

    // And the policy control still gates the branch its sibling renders in.
    chooseSelectOption(target, '[data-economy-regen-policy]', 'none');
    flushSync();
    assert.equal(calls.setEconomy.at(-1).economy.stamina.regen.policy, 'none');
    assert.ok(
      !target.querySelector('[data-economy-regen-unit]'),
      'the unit control belongs to the over-time branch and leaves with it'
    );

    unmount(mounted);
    mounted = null;
    target.remove();
  });
});
