/**
 * `Add from catalogue to {system}`.
 * The suite pins the four claims a picker has to make good on, not "the dialog renders". Each of
 * them is unobservable from a rendered tree that nobody acts on: it offers the
 * records this system does NOT hold, it adopts each ticked one through the composed write, it
 * does so SEQUENTIALLY behind one in-flight flag, and it leaves no selection behind.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { resolve } from 'node:path';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import {
  COMPONENT_SYSTEMS,
  componentCorpus,
  createComponentScopeHarness,
  drainMicrotasks,
} from '../helpers/componentScopeMountModules.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';
import { assertTrapsFocus } from '../helpers/modalTrapContract.js';
import { projectWorldScopeEntity } from '../../src/ui/svelte/stores/worldScopeProjection.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const ADD = 'FABRICATE.Admin.Manager.Component.AddFrom';
let restoreI18n;
const FORGE = { id: 'sys-forge', name: 'Forge' };
const ALCHEMY = 'Alchemy';
const selected = (count) => rendered(`${ADD}.SelectedCount`, { count });

const dialog = createComponentScopeHarness({
  repoRoot,
  tmpPrefix: 'fabricate-component-add-from-',
  componentPath: 'src/ui/svelte/apps/manager/scoped/ComponentAddFromCatalogueDialog.svelte',
  // `Modal`'s own three leaves. A `.svelte` (or a module it transitively imports) the tree
  // renders and the manifest omits HANGS this suite as `# cancelled` rather than failing it.
  rawExtras: [
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/util/modalFocus.js',
    'src/ui/svelte/actions/scrim.js',
    'src/ui/svelte/util/overlayHost.js',
  ],
  compiledExtras: [
    'src/ui/svelte/components/Modal.svelte',
    'src/ui/svelte/components/Well.svelte',
    'src/ui/svelte/components/Kicker.svelte',
  ],
});

/** A world corpus in which `sys-forge` holds EXACTLY ONE of the four records. */
function offerScope() {
  return projectWorldScopeEntity({
    entityType: 'component',
    corpus: componentCorpus({
      membership: [
        { entityId: 'ingot', systemId: 'sys-forge', inherit: { category: true } },
        // `coal` IS held by the other system.
        { entityId: 'coal', systemId: 'sys-alchemy', inherit: { category: false } },
      ],
    }),
    systems: COMPONENT_SYSTEMS,
  });
}

/** The portaled dialog root. `Modal` portals out of the mount point. */
function panel() {
  return document.querySelector('[data-component-add-from-catalogue-dialog]');
}

function rowIds() {
  return [...document.querySelectorAll('[data-component-add-from-catalogue-row]')].map((row) =>
    row.getAttribute('data-component-add-from-catalogue-row')
  );
}

/** Tick one offered row through its real `<input type="checkbox">`. */
function tick(entityId) {
  const box = document.querySelector(`[data-component-add-from-catalogue-select="${entityId}"]`);
  assert.ok(Boolean(box), `the offer holds a row for ${entityId}`);
  box.checked = true;
  box.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
  flushSync();
}

function applyButton() {
  return document.querySelector('[data-component-add-from-catalogue-apply]');
}

function cancelButton() {
  return document.querySelector('[data-component-add-from-catalogue-cancel]');
}

function countText() {
  return document.querySelector('[data-component-add-from-catalogue-count]').textContent;
}

function pickedRowIds() {
  const picked = '.fab-well.is-tone-accent > [data-component-add-from-catalogue-row]';
  return [...document.querySelectorAll(picked)].map(
    (row) => row.getAttribute('data-component-add-from-catalogue-row')
  );
}

/** An `onAdd` that REFUSES the ids it is given and accepts the rest. */
function refusingAdd(refusedIds) {
  const calls = [];
  return {
    calls,
    onAdd: async (entityId) => {
      calls.push(entityId);
      await Promise.resolve();
      return !refusedIds.includes(entityId);
    },
  };
}

/** An `onAdd` fake that records the ORDER of every write and, optionally, holds each one open. */
function recordingAdd({ gated = false, withSystem = false } = {}) {
  const events = [];
  let release = () => {};
  const gate = new Promise((resolve_) => {
    release = resolve_;
  });
  // `withSystem` records the second argument too.
  const label = (entityId, system) => (withSystem ? `${entityId}->${system}` : entityId);
  return {
    events,
    release,
    onAdd: async (entityId, system) => {
      events.push(`start:${label(entityId, system)}`);
      if (gated) await gate;
      else await Promise.resolve();
      events.push(`end:${label(entityId, system)}`);
      return true;
    },
  };
}

async function open(props = {}) {
  // DESTROY THE PREVIOUS TREE FIRST. `mount()` does not, and this dialog PORTALS its panel.
  dialog.remount();
  const closed = [];
  const recorder = props.recorder ?? recordingAdd();
  await dialog.mount({
    open: true,
    systemId: 'sys-forge',
    systemName: FORGE.name,
    entries: offerScope().entries,
    onAdd: recorder.onAdd,
    onClose: () => closed.push(true),
    ...props,
  });
  return { closed, recorder };
}

describe('ComponentAddFromCatalogueDialog (mounted)', () => {
  before(async () => {
    await dialog.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });

  after(() => {
    restoreI18n();
    dialog.teardown();
  });

  it('renders nothing at all while closed', async () => {
    await open({ open: false });
    assert.ok(!panel(), 'a picker with no subject draws no chrome');
  });

  it('offers the catalogue records this system does NOT hold, and only those', async () => {
    // The reference filters with `CAT.filter(c => !this.has(c.id, S.sysId))`. The filter is over
    // the world corpus against THIS system's membership — not over what the list behind the
    // dialog happens to be showing — so a record the system holds is absent however the list
    // is filtered.
    await open();
    assert.ok(Boolean(panel()), 'the dialog renders');
    assert.deepEqual(
      rowIds(),
      ['coal', 'orphan', 'resin'],
      'the three records Forge has no rules for, in name order'
    );
    // THE NEGATIVE HALF IS THE ASSERTION. Without it a dialog listing everything passes the
    // deepEqual above the moment the fixture's held record sorts last.
    assert.ok(
      !document.querySelector('[data-component-add-from-catalogue-row="ingot"]'),
      'Iron Ingot is already in Forge, so adopting it again is not on offer'
    );
  });

  it('and the membership it reads is THIS system’s, not any system’s', async () => {
    // The positive control for the filter above.
    await open({ systemId: 'sys-alchemy', systemName: ALCHEMY });
    assert.deepEqual(rowIds(), ['ingot', 'orphan', 'resin']);
  });

  it('states how much of the world already holds each offered record', async () => {
    await open();
    const coal = document.querySelector('[data-component-add-from-catalogue-row="coal"]');
    assert.ok(
      coal.textContent.includes(rendered(`${ADD}.MemberCountOne`, { count: 1 })),
      'singular, for the one system that has it'
    );
    const resin = document.querySelector('[data-component-add-from-catalogue-row="resin"]');
    assert.ok(
      resin.textContent.includes(rendered(`${ADD}.MemberCount`, { count: 0 })),
      'and plural at zero'
    );
    assert.ok(coal.parentElement.matches('.fab-well.is-flush'), 'a row is a flush well');
  });

  it('states each offered record’s SOURCE under its name, as the reference does', async () => {
    // The reference maps each row's second line to `c.src`.
    await open();
    const metaOf = (id) =>
      document.querySelector(`[data-component-add-from-catalogue-row="${id}"]`).textContent;
    assert.ok(
      mentions(metaOf('coal'), 'FABRICATE.Admin.Manager.Scoped.Component.SourceWorld'),
      'a record naming a world Item'
    );
    assert.ok(
      mentions(metaOf('orphan'), 'FABRICATE.Admin.Manager.Scoped.Component.SourceNone'),
      'and one naming none, which is a real state'
    );
    // The Compendium branch needs a `Compendium.`-prefixed uuid.
  });

  it('adopts every ticked record through the composed write, in offer order', async () => {
    const { recorder } = await open();
    // TICKED OUT OF ORDER, so the assertion below is about the DIALOG's ordering rather than
    // about the order a test happened to click in.
    tick('resin');
    tick('coal');
    applyButton().click();
    await drainMicrotasks();
    assert.deepEqual(recorder.events, [
      'start:coal',
      'end:coal',
      'start:resin',
      'end:resin',
    ]);
  });

  it('and the writes are SEQUENTIAL, which is what one shared settings key requires', async () => {
    // Every world-scope action loads the persisted payload, edits it and writes it back.
    const { recorder } = await open();
    tick('coal');
    tick('orphan');
    applyButton().click();
    await drainMicrotasks();
    assert.deepEqual(recorder.events.slice(0, 3), ['start:coal', 'end:coal', 'start:orphan']);
  });

  it('refuses a second Apply while one is in flight, and says so on the control', async () => {
    const recorder = recordingAdd({ gated: true });
    await open({ recorder });
    tick('coal');
    tick('orphan');
    applyButton().click();
    await drainMicrotasks();
    assert.deepEqual(recorder.events, ['start:coal'], 'the first write is open');
    assert.equal(applyButton().getAttribute('aria-disabled'), 'true', 'and the control is inert');
    // …and the busy press is swallowed, so a second Apply starts no second run.
    applyButton().click();
    await drainMicrotasks();
    assert.deepEqual(recorder.events, ['start:coal'], 'a second Apply adds no second run');
    recorder.release();
    await drainMicrotasks();
    assert.deepEqual(recorder.events, [
      'start:coal',
      'end:coal',
      'start:orphan',
      'end:orphan',
    ]);
  });

  it('closes and clears the selection once the run lands', async () => {
    const { closed } = await open();
    tick('coal');
    assert.ok(
      document
        .querySelector('[data-component-add-from-catalogue-count]')
        .textContent.includes(selected(1))
    );
    applyButton().click();
    await drainMicrotasks();
    assert.deepEqual(closed, [true], 'the picker dismisses itself rather than sitting there');
    assert.ok(
      document
        .querySelector('[data-component-add-from-catalogue-count]')
        .textContent.includes(selected(0)),
      'and the selection is cleared IN PLACE, so a picker reopened on the same instance does ' +
        'not re-offer a selection that has already been written'
    );
  });

  it('the Apply is inert with nothing ticked, and reads the reference’s `Create rules` when it is not', async () => {
    // The reference's `applyLabel` is the bare `Create rules`, drawn alone with no glyph. A
    // `+ Add {n} to {system}` label would restate two facts the dialog already draws — the count
    // is the foot note (`{n} selected`) and the system is the title — so the action names the act.
    await open();
    assert.equal(applyButton().disabled, true, 'nothing ticked writes nothing');
    tick('coal');
    tick('resin');
    assert.equal(applyButton().disabled, false);
    assert.equal(applyButton().textContent.trim(), localized(`${ADD}.Apply`));
    assert.ok(
      !applyButton().querySelector('i'),
      'and at rest it draws no leading glyph, as the reference draws none'
    );
    assert.ok(countText().includes(selected(2)), 'the count is the foot note’s, not the action’s');
  });

  it('search narrows the offer without dropping a row the GM already ticked', async () => {
    // The search is this dialog's one licensed departure from the reference.
    const { recorder } = await open();
    tick('coal');
    const search = document.querySelector('[data-component-add-from-catalogue-search]');
    search.value = 'resin';
    search.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    flushSync();
    assert.deepEqual(rowIds(), ['resin'], 'the offer narrows to the match');
    assert.ok(
      document
        .querySelector('[data-component-add-from-catalogue-count]')
        .textContent.includes(selected(1)),
      'and the hidden tick survives'
    );
    tick('resin');
    applyButton().click();
    await drainMicrotasks();
    assert.deepEqual(
      recorder.events.filter((event) => event.startsWith('start:')),
      ['start:coal', 'start:resin'],
      'so Apply writes both, including the one the search hid'
    );
  });

  it('names the GM’s own search when that is what emptied the offer', async () => {
    // An offer emptied by a SEARCH and an offer that was empty to begin with are different facts,
    // and only one of them is about the GM's own typing.
    // The two offer-empty states are the case below.
    await open();
    const search = document.querySelector('[data-component-add-from-catalogue-search]');
    search.value = 'nothing matches this';
    search.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    flushSync();
    assert.equal(
      document.querySelector('[data-component-add-from-catalogue-empty]').textContent.trim(),
      localized(`${ADD}.EmptySearch`)
    );

    // The by-search state is this test's subject.
    assert.deepEqual(rowIds(), [], 'and no row survives the search that matched nothing');
  });

  it('the subtitle states what the seed DOES, rather than denying it', async () => {
    // A subtitle saying "Nothing is inherited from the catalogue." would be false at the write:
    // `worldScopeActions.addToSystem` stamps `inherit: {}`, and
    // `isSectionInherited` reads an ABSENT `inherit.category` as TRUE — so a newly adopted record
    // inherits the one section the world scope turns on, and the adoption seed copies the
    // world identity besides. `ui-world-scope/spec.md`'s `## GM World Component Screens`
    // requirement 1 forbids a surface asserting a reach that does not exist; a surface DENYING a
    // reach that does is the same defect run backwards, and its harm is the same shape — a GM
    // reads it and overrides the category locally instead of leaving it inheriting.
    await open();
    assert.equal(
      panel().querySelector('.manager-modal-subtitle').textContent.trim(),
      localized(`${ADD}.Subtitle`),
      'the subtitle is the one that names what the adoption seed leaves inheriting'
    );
  });

  it('Cancel dismisses and writes NOTHING, which is the half apply cannot prove', async () => {
    // The dismiss path is covered here, as `apply` cannot reach it.
    const recorder = refusingAdd([]);
    const { closed } = await open({ onAdd: recorder.onAdd });
    tick('coal');
    cancelButton().click();
    await drainMicrotasks();
    assert.deepEqual(closed, [true], 'the picker dismisses');
    assert.deepEqual(recorder.calls, [], 'and a cancelled picker adopts nothing at all');
  });

  it('re-seeds itself on the open transition, so a cancelled tick cannot re-arm on another system', async () => {
    // The root mounts this dialog unconditionally and passes `open` as a prop,
    // and `Modal` gates only its chrome behind `{#if open}` — so the component instance,
    // and with it `query`/`selectedIds`/`applying`, lives for the whole manager session. A
    // dismiss must clear the selection too: tick two rows in Forge, Cancel, select
    // Alchemy, reopen, and neither row may still be ticked or the primary armed, one click
    // from writing rules into a system nobody chose them for.
    const { closed } = await open();
    tick('coal');
    tick('resin');
    assert.deepEqual(pickedRowIds(), ['coal', 'resin'], 'two rows are ticked in Forge');
    assert.ok(countText().includes(selected(2)));

    cancelButton().click();
    await drainMicrotasks();
    assert.deepEqual(closed, [true], 'and the GM cancels');

    await dialog.setProps({ open: false });
    await dialog.setProps({ open: true, systemId: 'sys-alchemy', systemName: ALCHEMY });

    assert.deepEqual(pickedRowIds(), [], 'the reopened picker carries no tick from the last one');
    assert.ok(countText().includes(selected(0)));
    assert.equal(applyButton().disabled, true, 'and its Apply is inert rather than armed');
    // The action does not name the system; the title is where that fact is drawn.
    assert.equal(
      panel().querySelector('h3').textContent.trim(),
      rendered(`${ADD}.Title`, { system: ALCHEMY }),
      'against the system now chosen'
    );
  });

  it('and the re-seed is keyed on the SYSTEM too, not on the open flag alone', async () => {
    // The positive control for the key. A dialog re-seeded on `open` alone passes the case above,
    // because that one closes in between. This one never closes: the root can change
    // `selectedSystemId` under an open picker, and the offer and the selection must not be able
    // to disagree about which system is being added to.
    await open();
    tick('resin');
    assert.ok(countText().includes(selected(1)));
    await dialog.setProps({ systemId: 'sys-alchemy', systemName: ALCHEMY });
    assert.ok(
      rowIds().includes('resin'),
      'the record is still on offer under the new system, so the count below is about the SEED'
    );
    assert.ok(countText().includes(selected(0)), 'changing the subject re-seeds the selection');
    assert.deepEqual(pickedRowIds(), []);
  });

  it('and it puts the caret inside the dialog, rather than leaving it on the button behind', async () => {
    // The dialog survives a route change, so it has to take the caret on open.
    await open();
    await drainMicrotasks();
    const focused = document.activeElement;
    assert.ok(
      Boolean(focused?.hasAttribute?.('data-component-add-from-catalogue-search')),
      `focus lands on the picker's search field; it was on <${focused?.tagName}>`
    );
  });

  it('counts several refusals in the plural form', async () => {
    const recorder = refusingAdd(['coal', 'orphan']);
    await open({ onAdd: recorder.onAdd });
    tick('coal');
    tick('orphan');
    tick('resin');
    applyButton().click();
    await drainMicrotasks();

    assert.equal(
      document.querySelector('[data-component-add-from-catalogue-refused]').textContent.trim(),
      rendered(`${ADD}.Refused`, { count: 2 })
    );
    assert.deepEqual(pickedRowIds(), ['coal', 'orphan'], 'both refused records stay ticked');
  });

  it('reports a refusal and carries on, instead of abandoning the run at the first one', async () => {
    // `ui-world-scope/spec.md` `## GM World Component Screens` requirement 6
    // states the rule for this exact composed write: the refusal is REPORTED rather than thrown,
    // the verb answers `false` and notifies, and a bulk apply continues through its remaining
    // pairs, as `WorldComponentCataloguePage.applyBulk` does. A GM ticking eight rows and
    // hitting one collision gets seven adoptions and one notification, with no row silently skipped.
    const recorder = refusingAdd(['orphan']);
    const { closed } = await open({ onAdd: recorder.onAdd });
    tick('coal');
    tick('orphan');
    tick('resin');
    applyButton().click();
    await drainMicrotasks();

    assert.deepEqual(
      recorder.calls,
      ['coal', 'orphan', 'resin'],
      'every ticked record is attempted; the refusal in the middle does not end the run'
    );
    assert.deepEqual(closed, [], 'and a partly-refused run leaves the picker open');
    assert.equal(
      document.querySelector('[data-component-add-from-catalogue-refused]').textContent.trim(),
      rendered(`${ADD}.RefusedOne`, { count: 1 }),
      'with the refusals counted rather than left to a toast that has already gone'
    );
    assert.deepEqual(
      pickedRowIds(),
      ['orphan'],
      'the refused record stays ticked and the adopted ones do not'
    );
    assert.ok(countText().includes(selected(1)));
  });

  it('keeps focus on Apply through a refused run, so the trap still holds it', async () => {
    const recorder = recordingAdd({ gated: true });
    await open({ recorder });
    tick('coal');
    applyButton().focus();
    applyButton().click();
    await drainMicrotasks();
    assert.equal(applyButton().disabled, false, 'busy, never disabled, so focus is not dropped');
    assert.equal(applyButton().getAttribute('aria-busy'), 'true');
    assert.equal(applyButton().getAttribute('aria-disabled'), 'true');
    recorder.release();
    await drainMicrotasks();
    const refusal = refusingAdd(['orphan']);
    await dialog.setProps({ onAdd: refusal.onAdd });
    tick('orphan');
    applyButton().focus();
    applyButton().click();
    await drainMicrotasks();
    assert.deepEqual(refusal.calls, ['orphan'], 'the refused run ran');
    assert.ok(document.activeElement === applyButton(), 'focus is still on Apply');
  });

  it('and the adopted rows leave the offer while the refused one stays put', async () => {
    // The other half of the same run, driven the way the live root drives it.
    const recorder = refusingAdd(['orphan']);
    await open({ onAdd: recorder.onAdd });
    tick('coal');
    tick('orphan');
    applyButton().click();
    await drainMicrotasks();

    await dialog.setProps({
      entries: projectWorldScopeEntity({
        entityType: 'component',
        corpus: componentCorpus({
          membership: [
            { entityId: 'ingot', systemId: 'sys-forge', inherit: { category: true } },
            { entityId: 'coal', systemId: 'sys-forge', inherit: {} },
            { entityId: 'coal', systemId: 'sys-alchemy', inherit: { category: false } },
          ],
        }),
        systems: COMPONENT_SYSTEMS,
      }).entries,
    });

    assert.deepEqual(rowIds(), ['orphan', 'resin'], 'the adopted record has left the offer');
    assert.deepEqual(pickedRowIds(), ['orphan'], 'and the refused one is still ticked');
  });

  it('treats an unwired seam as a refusal rather than as a silent success', async () => {
    // The root's wire is an optional chain, which answers `undefined` — not `false`.
    const calls = [];
    const { closed } = await open({
      onAdd: (entityId) => {
        calls.push(entityId);
        return undefined;
      },
    });
    tick('coal');
    applyButton().click();
    await drainMicrotasks();
    assert.deepEqual(calls, ['coal']);
    assert.deepEqual(closed, [], 'nothing was written, so the picker does not report success');
    assert.deepEqual(pickedRowIds(), ['coal'], 'and the record is still selected');
  });

  it('says which of the THREE empty states it is in', async () => {
    // `EmptyAll` must not answer for two different worlds.
    await open({ entries: [] });
    assert.equal(
      document.querySelector('[data-component-add-from-catalogue-empty]').textContent.trim(),
      localized(`${ADD}.EmptyCatalogue`),
      'an empty catalogue is a fact about the WORLD'
    );

    // Every record held here: the offer is exhausted, and that IS about this system.
    await open({
      entries: projectWorldScopeEntity({
        entityType: 'component',
        corpus: componentCorpus({
          membership: ['ingot', 'coal', 'orphan', 'resin'].map((entityId) => ({
            entityId,
            systemId: 'sys-forge',
            inherit: {},
          })),
        }),
        systems: COMPONENT_SYSTEMS,
      }).entries,
    });
    assert.equal(
      document.querySelector('[data-component-add-from-catalogue-empty]').textContent.trim(),
      rendered(`${ADD}.EmptyAll`, { system: FORGE.name }),
      'an exhausted offer is a fact about this system'
    );
  });

  // ── Runs pinned to their system ────────────────────────────────────────────────────────────
  it('pins a run to the system it started against, and holds the re-seed until the run lands', async () => {
    // `Modal` draws no backdrop.
    const recorder = recordingAdd({ gated: true, withSystem: true });
    const { closed } = await open({ recorder });
    tick('orphan');
    tick('resin');
    applyButton().click();
    await drainMicrotasks();
    assert.deepEqual(recorder.events, ['start:orphan->sys-forge'], 'the first write is open');

    await dialog.setProps({ systemId: 'sys-alchemy', systemName: ALCHEMY });
    await drainMicrotasks();

    assert.equal(cancelButton().disabled, true, 'Cancel stays inert under the run');
    assert.equal(applyButton().getAttribute('aria-busy'), 'true', 'and Apply stays busy');
    assert.ok(
      [...document.querySelectorAll('[data-component-add-from-catalogue-select]')].every(
        (box) => box.disabled
      ),
      'and every row: the subject changed, but the run has not finished, so nothing re-arms'
    );
    assert.ok(
      countText().includes(selected(2)),
      'the selection is NOT re-seeded while a run is open'
    );

    applyButton().click();
    await drainMicrotasks();
    assert.deepEqual(
      recorder.events,
      ['start:orphan->sys-forge'],
      'a second Apply issues no second `start:` — one run, one writer, one setting'
    );

    recorder.release();
    await drainMicrotasks();
    assert.deepEqual(
      recorder.events,
      [
        'start:orphan->sys-forge',
        'end:orphan->sys-forge',
        'start:resin->sys-forge',
        'end:resin->sys-forge',
      ],
      'every write carries the system captured at run START, never the one the root moved to'
    );
    assert.deepEqual(closed, [true], 'and the run closes the picker exactly once');

    // AND ONLY THEN does the deferred re-seed fire, for the system now chosen.
    assert.ok(countText().includes(selected(0)), 'the re-seed landed once the run fell');
    assert.deepEqual(pickedRowIds(), []);
    assert.equal(applyButton().disabled, true);
    assert.equal(
      panel().querySelector('h3').textContent.trim(),
      rendered(`${ADD}.Title`, { system: ALCHEMY })
    );
  });

  it('wears the shared modal chrome rather than a hand-rolled overlay', async () => {
    // The manager has one modal-dialog chrome. A third implementation of "centred
    // panel with a title, a scrolling body and a footer rail" is what this assertion is against.
    await open();
    const root = panel();
    assert.ok(root.hasAttribute('data-manager-modal'), 'it IS the shared chrome');
    // Modal draws one frame, the library's banded Modal.
    assert.ok(root.querySelector('.manager-modal-body [data-component-add-from-catalogue-search]'));
    assert.ok(
      document.querySelector('[data-manager-modal-close]').classList.contains('is-size-26'),
      'with the banded frame’s 26px close'
    );
    assert.equal(root.getAttribute('role'), 'dialog');
    assert.equal(root.getAttribute('aria-modal'), 'true', 'it traps focus, so it is modal');
    assert.equal(
      root.querySelector('h3').textContent.trim(),
      rendered(`${ADD}.Title`, { system: FORGE.name })
    );
    assert.ok(
      Boolean(document.querySelector('[data-manager-modal-close]')),
      'and keeps the chrome’s own close control'
    );
  });

  it('traps focus: in on open at the search field, Tab wraps, Escape closes, focus returns', async () => {
    await assertTrapsFocus({
      open: (onClose) => open({ onClose }),
      close: () => dialog.setProps({ open: false }),
      dialog: '[data-component-add-from-catalogue-dialog]',
      landing: '[data-component-add-from-catalogue-search]',
      last: '[data-component-add-from-catalogue-cancel]',
    });
  });

  it('closes once on Escape in the search field, claims the key and keeps it from the window', async () => {
    // The dialog stops Escape at itself and default-prevents it. happy-dom shows
    // `defaultPrevented`; in Chromium that also keeps the search field from clearing.
    const { closed } = await open();
    const search = document.querySelector('[data-component-add-from-catalogue-search]');
    const heard = [];
    const onWindowKey = (event) => {
      heard.push(event.key);
    };
    document.defaultView.addEventListener('keydown', onWindowKey);
    const event = new document.defaultView.KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    try {
      search.dispatchEvent(event);
    } finally {
      document.defaultView.removeEventListener('keydown', onWindowKey);
    }
    assert.deepEqual(closed, [true], 'the dialog’s close is called once');
    assert.equal(event.defaultPrevented, true);
    assert.deepEqual(heard, [], 'and no window bubbling listener hears it');
  });
});
