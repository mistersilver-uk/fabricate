/** The mounted Preview's outcome chooser: each click, a hand-edited step card, popup attributes. */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';

import { mount, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

import { mentions, rendered } from '../helpers/localizedCopy.js';

import { managerComponent, managerModule } from './manager-mounted-shared.js';
import {
  $,
  BRENNA,
  cardOf,
  CASE,
  click,
  countedController,
  dom,
  draftOf,
  DRY_RUN,
  foundryTooltips,
  hook,
  installPreviewSuite,
  ironworks,
  openButton,
  openPreview,
  PREVIEW_CHECK,
  projectedSystem,
  running,
  segment,
  settle,
  tierButton,
  tierButtons,
} from './recipe-preview-iterative-harness.js';

installPreviewSuite();

const PREVIEW = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview';
/**
 * The outcome a tier button's `EffectOutcome` token names. Its `changes` slot holds a nested raw
 * token, which `localizedIn` cannot parse, so the outcome is read from the token's closing slot.
 */
function tierOutcome(text) {
  const shown = text.trim();
  assert.ok(mentions(shown, `${PREVIEW}.EffectOutcome`), 'the tier reads as an outcome token');
  return /"outcome":"([^"]*)"\}⟧$/u.exec(shown)?.[1];
}
const chooser = () => document.querySelector('.fabricate-popover');

/** One `setImmediate` macrotask, which is when happy-dom runs the `requestAnimationFrame` that returns focus. */
async function nextFrame() {
  await new Promise((resolve) => setImmediate(resolve));
  await settle();
}

describe('choosing the outcome on each click', () => {
  /** Heavy Hinge over the count check: `strike` takes three tiers, `stoke` two and `pin` one. */
  const hinge = () => ironworks('checkPerActionTiers', null);
  const TIERS = ['great', 'pass', 'short'];
  const idsOf = () => tierButtons().map((entry) => entry.dataset.iterativePreviewOutcome);

  async function chooseRun({ edit, ...extra } = {}) {
    const { controller } = countedController(extra);
    await openPreview('iw-r-hinge', { controller, world: hinge(), edit });
    await click($('[data-iterative-preview-start]'), 'Start');
    await segment('data-iterative-preview-mode-option', 'choose');
    return controller;
  }
  const taken = (controller) => [
    controller.dryRun.state.log.length,
    controller.dryRun.requestCount,
  ];
  const lastText = () => $('[data-iterative-preview-last]').textContent;
  const escape = (node) =>
    node.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  const key = (node, init) =>
    node.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
  /** The step ends once heat reaches 4, so `pin` (heat +1 from 3) ends it. */
  const endsAtFour = (draft) => {
    draft.iterative.step.success = [{ source: 'counter', counterId: 'heat', op: '>=', value: 4 }];
  };

  it('lists the pressed action’s own tiers and takes the one picked', async () => {
    const controller = await chooseRun();
    await click(openButton('strike'), 'the strike card');
    assert.ok(Boolean(chooser()), 'a dialog opens');
    assert.ok(
      Boolean(document.querySelector(CASE('choose-own-tier'))),
      'the frame’s selector holds'
    );
    assert.equal(chooser().getAttribute('role'), 'dialog');
    const heading = chooser().querySelector(`[id="${chooser().getAttribute('aria-labelledby')}"]`);
    assert.equal(
      heading.textContent.trim(),
      rendered(`${PREVIEW}.ChooseTitle`, { action: 'Strike' })
    );
    assert.deepEqual(idsOf(), TIERS);
    assert.deepEqual(
      tierButtons().map((entry) => tierOutcome(entry.textContent)),
      ['Great', 'Pass', 'Short']
    );
    await click(tierButton('short'), 'the Short tier');
    assert.ok(!chooser(), 'the dialog closes');
    assert.ok(lastText().includes(rendered(`${PREVIEW}.OutcomeChosen`, { outcome: 'Short' })));
    assert.equal(controller.dryRun.last.entry.check.outcomeId, 'short');
  });

  it('asks again on the next press and takes nothing on Escape', async () => {
    const controller = await chooseRun();
    await click(openButton('strike'), 'the strike card');
    await click(tierButton('short'), 'the Short tier');
    const before = taken(controller);
    await click(openButton('strike'), 'the strike card again');
    assert.deepEqual(idsOf(), TIERS, 'the dialog opens again');
    assert.deepEqual(taken(controller), before, 'nothing is taken until a pick');
    escape(chooser());
    await nextFrame();
    assert.ok(!chooser(), 'Escape closes it');
    assert.deepEqual(taken(controller), before, 'Escape takes nothing');
    await nextFrame();
    assert.ok(
      document.activeElement === openButton('strike'),
      `focus returns to the card, not ${document.activeElement?.tagName}`
    );
    await click(openButton('stoke'), 'the stoke card');
    assert.deepEqual(idsOf(), ['great', 'pass'], 'the custom action lists its own tiers');
    await click(tierButton('pass'), 'the Pass tier');
    assert.equal(controller.dryRun.last.entry.check.outcomeId, 'pass');
  });

  it('takes a single-tier action directly, named for its tier', async () => {
    const controller = await chooseRun();
    const button = openButton('pin');
    assert.equal(
      button.getAttribute('aria-label'),
      rendered(`${PREVIEW}.TakeAt`, { action: 'Set the pin', outcome: 'Great' })
    );
    assert.ok(!button.hasAttribute('aria-haspopup'));
    await click(button, 'the pin card');
    assert.ok(!chooser(), 'no dialog');
    assert.ok(lastText().includes(rendered(`${PREVIEW}.OutcomeChosen`, { outcome: 'Great' })));
    assert.equal(controller.dryRun.last.entry.check.outcomeId, 'great');
    assert.equal(openButton('strike').getAttribute('aria-haspopup'), 'dialog');
  });

  it('moves focus into the chooser, wraps Tab and takes a tier from the keyboard', async () => {
    const controller = await chooseRun();
    const card = openButton('strike');
    card.focus();
    await click(card, 'the strike card');
    const [first] = tierButtons();
    assert.ok(document.activeElement === first, 'focus enters the first tier');
    const buttons = [...chooser().querySelectorAll('button')];
    const cancel = buttons.at(-1);
    cancel.focus();
    key(cancel, { key: 'Tab' });
    assert.ok(document.activeElement === first, 'Tab wraps to the first tier');
    key(first, { key: 'Tab', shiftKey: true });
    assert.ok(document.activeElement === cancel, 'Shift+Tab wraps to Cancel');
    await click(tierButton('pass'), 'the Pass tier');
    assert.ok(document.activeElement === openButton('strike'), 'focus is on the pressed card');
    assert.equal(controller.dryRun.last.entry.check.outcomeId, 'pass');
    const before = taken(controller);
    await click(openButton('strike'), 'the strike card');
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    await settle();
    assert.ok(!chooser(), 'an outside press closes it');
    assert.deepEqual(taken(controller), before, 'and takes nothing');
  });

  it('draws no Outcome control in either mode', async () => {
    await chooseRun();
    for (const mode of ['choose', 'roll']) {
      await segment('data-iterative-preview-mode-option', mode);
      assert.ok(!$('[role="radiogroup"][aria-label="Outcome"]'), `${mode}: no radiogroup`);
      assert.ok(!$('.iterative-preview-controls .fabricate-select'), `${mode}: no Select`);
    }
  });

  it('toggles on the open card and moves to another card', async () => {
    const controller = await chooseRun();
    const before = taken(controller);
    const strike = openButton('strike');
    await click(strike, 'the strike card');
    assert.equal(strike.getAttribute('aria-expanded'), 'true');
    assert.equal(strike.getAttribute('aria-controls'), `${strike.id}-popover`);
    await click(strike, 'the strike card again');
    assert.ok(!chooser(), 'pressing the open card closes it');
    assert.equal(strike.getAttribute('aria-expanded'), 'false');
    assert.ok(!strike.hasAttribute('aria-controls'));
    assert.deepEqual(taken(controller), before, 'and takes nothing');
    await click(strike, 'the strike card');
    await click(openButton('stoke'), 'the stoke card');
    assert.equal(document.querySelectorAll('.fabricate-popover').length, 1, 'one panel');
    assert.deepEqual(idsOf(), ['great', 'pass']);
    assert.ok(document.activeElement === tierButtons()[0], 'focus is on its first tier');
    assert.equal(strike.getAttribute('aria-expanded'), 'false');
  });

  it('closes the open panel on Roll and on Restart, and does not bring it back', async () => {
    await chooseRun();
    await click(openButton('strike'), 'the strike card');
    assert.ok(Boolean(chooser()), 'the panel is open');
    await segment('data-iterative-preview-mode-option', 'roll');
    assert.ok(!chooser(), 'a switch to Roll closes it');
    await segment('data-iterative-preview-mode-option', 'choose');
    assert.ok(!chooser(), 'and Choose does not reopen it');
    await click(openButton('strike'), 'the strike card');
    assert.ok(Boolean(chooser()), 'the panel is open again');
    await click($('[data-iterative-preview-restart]'), 'Restart');
    assert.ok(!chooser(), 'Restart closes it');
    await click($('[data-iterative-preview-start]'), 'Start');
    await segment('data-iterative-preview-mode-option', 'choose');
    assert.ok(!chooser(), 'a stale choice does not reopen it');
  });

  it('holds the frames’ selectors on the Longsword and five-tier choosers', async () => {
    await running('iw-r-longsword');
    await segment('data-iterative-preview-mode-option', 'choose');
    await click(openButton('hammer'), 'the hammer card');
    assert.ok(Boolean(document.querySelector(CASE('choose-tiers'))), 'choose-tiers');
    unmount(dom.mounted);
    dom.target.remove();
    await running('iw-r-longsword', { world: ironworks('workpiece', 'previewManyTiers') });
    await segment('data-iterative-preview-mode-option', 'choose');
    await click(openButton('hammer'), 'the hammer card');
    assert.ok(Boolean(document.querySelector(CASE('many-tiers-narrow'))), 'many-tiers-narrow');
  });

  it('moves focus to Next when the pick ends the step', async () => {
    const controller = await chooseRun({ edit: endsAtFour });
    const card = openButton('stoke');
    assert.ok(Boolean(card), 'stoke is drawn');
    await click(openButton('strike'), 'the strike card');
    await click(tierButton('great'), 'the Great tier');
    assert.equal(hook('phase'), 'running');
    await click(openButton('stoke'), 'the stoke card');
    await click(tierButton('pass'), 'the Pass tier');
    assert.equal(hook('phase'), 'ended', 'the pick ended the step');
    assert.ok(!openButton('stoke'), 'the card is gone');
    const stop = document.activeElement;
    assert.ok(
      stop === $('[data-iterative-preview-end]') || stop === $('[data-iterative-preview-next]'),
      'focus is on Next or the end'
    );
    assert.equal(controller.dryRun.phase, 'ended');
  });

  it('opens no panel on a busy or disabled card, and none after a dropped press', async () => {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const { controller } = countedController({ rollCheck });
    await openPreview('iw-r-hinge', { controller, world: hinge() });
    await click($('[data-iterative-preview-start]'), 'Start');
    openButton('strike').click();
    await settle();
    controller.chooseMode('choose');
    await settle();
    assert.equal(cardOf('strike').getAttribute('data-iterative-card-state'), 'busy');
    await click(openButton('strike'), 'the busy card');
    await click(openButton('stoke'), 'a disabled card');
    assert.ok(!chooser(), 'no panel while a press is pending');
    release({ check: { success: true, outcomeId: 'great', value: 3 }, checkResult: null });
    await settle();
    await click(openButton('strike'), 'the strike card');
    assert.ok(Boolean(chooser()), 'a free card opens one');
    tierButton('short').click();
    controller.restart();
    const fresh = controller.dryRun;
    await settle();
    assert.ok(!chooser(), 'a press a reset dropped leaves no panel');
    assert.ok(controller.dryRun === fresh, 'the dropped press took nothing on the new dry run');
    assert.deepEqual(
      [fresh.phase, fresh.requestCount, fresh.state?.log?.length ?? 0],
      ['ready', 0, 0]
    );
  });

  it('shows the hint only in Choose mode, beside an action with two or more tiers', async () => {
    const hint = () => $('[data-iterative-preview-choose-hint]');
    await chooseRun();
    assert.equal(hint().textContent.trim(), rendered(`${PREVIEW}.ChooseHint`));
    await segment('data-iterative-preview-mode-option', 'roll');
    assert.ok(!hint(), 'not in Roll mode');
    unmount(dom.mounted);
    dom.target.remove();
    await chooseRun({
      edit: (draft) => {
        draft.iterative.step.actions = { mode: 'only', actionIds: ['pin'] };
      },
    });
    assert.ok(!hint(), 'nor with only single-tier actions');
  });
});

describe('the step card’s chooser over a hand-edited model', () => {
  let StepCard;
  let derived;
  before(async () => {
    StepCard = await managerComponent(
      'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewStepCard.svelte'
    );
    derived = {
      ...(await managerModule(DRY_RUN)),
      ...(await managerModule(PREVIEW_CHECK)),
      ...(await managerModule(
        'src/ui/svelte/apps/manager/recipe/iterative/preview/iterativePreviewModel.js'
      )),
      ...(await managerModule('src/ui/svelte/util/localizeOr.js')),
    };
  });

  /** The running Heavy Hinge step's real model over the count check. */
  async function hingeModel() {
    const world = ironworks('checkPerActionTiers', null);
    const draft = await draftOf(world, 'iw-r-hinge');
    const system = {
      ...(await projectedSystem(world)),
      components: world.system.components.map(({ id, name, img }) => ({ id, name, img })),
    };
    const terms = derived.dryRunTerms(draft, system);
    const planFor = (action) =>
      derived.previewCheckPlan({
        terms,
        system,
        actor: BRENNA,
        action: terms.iterative.actions.find((entry) => entry.id === action?.id),
      });
    const started = derived.startDryRunStep(
      derived.createDryRun({ terms, actor: BRENNA, seed: 1, Twister: null })
    );
    const dryRun = derived.withDryRunGate(started, { system, recipe: draft, prerequisites: null });
    return derived.iterativePreviewModel({
      dryRun,
      system,
      plan: planFor(null),
      planFor,
      actorName: BRENNA.name,
      localize: (key, data) => derived.localizeOr(key, undefined, data ?? null),
      currencyUnits: () => [],
      taughtName: () => null,
    });
  }

  /** Mounts the card on `live`'s model in Choose mode; `presses` records each press. */
  function mountCard(live, presses) {
    dom.target = document.createElement('div');
    dom.target.className = 'fabricate-manager';
    document.body.appendChild(dom.target);
    dom.mounted = mount(StepCard, {
      target: dom.target,
      context: new Map([[Symbol.for('fabricate.appTooltips'), foundryTooltips]]),
      props: {
        get model() {
          return live.get('model');
        },
        mode: 'choose',
        text: (key, fallback) => derived.localizeOr(key, fallback, null),
        onPress: (...args) => {
          presses.push(args);
        },
      },
    });
  }
  const withChoices = (model, actionId, edit) => ({
    ...model,
    cards: model.cards.map((entry) =>
      entry.actionId === actionId ? { ...entry, choices: edit(entry.choices) } : entry
    ),
  });

  it('updates the listed tiers in place and closes below two choices', async () => {
    const model = await hingeModel();
    const live = new SvelteMap([['model', model]]);
    mountCard(live, []);
    await settle();
    await click(openButton('strike'), 'the strike card');
    assert.deepEqual(
      tierButtons().map((entry) => entry.dataset.iterativePreviewOutcome),
      ['great', 'pass', 'short']
    );
    live.set(
      'model',
      withChoices(model, 'strike', (choices) =>
        choices.map((entry) => ({ ...entry, text: `${entry.text} again` }))
      )
    );
    await settle();
    assert.match(tierButtons()[0].textContent, /again/, 'the text updates in place');
    live.set(
      'model',
      withChoices(model, 'strike', (choices) => choices.filter((entry) => entry.id !== 'short'))
    );
    await settle();
    assert.deepEqual(
      tierButtons().map((entry) => entry.dataset.iterativePreviewOutcome),
      ['great', 'pass'],
      'the list follows the card’s choices'
    );
    live.set(
      'model',
      withChoices(model, 'strike', (choices) => choices.slice(0, 1))
    );
    await settle();
    assert.ok(!chooser(), 'one choice closes the panel');
    live.set('model', model);
    await settle();
    assert.ok(!chooser(), 'and it does not reopen when the choices return');
  });

  /** `model` with the named cards' `card.enabled` set to `enabled`. */
  const withEnabled = (model, actionIds, enabled) => ({
    ...model,
    cards: model.cards.map((entry) =>
      actionIds.includes(entry.actionId) ? { ...entry, card: { ...entry.card, enabled } } : entry
    ),
  });

  it('closes the chooser when its card is disabled, and does not reopen it', async () => {
    const model = await hingeModel();
    const live = new SvelteMap([['model', model]]);
    mountCard(live, []);
    await settle();
    await click(openButton('strike'), 'the strike card');
    assert.ok(Boolean(chooser()), 'open');
    live.set('model', withEnabled(model, ['strike'], false));
    await settle();
    assert.ok(!chooser(), 'a disabled card closes it');
    live.set('model', model);
    await settle();
    assert.ok(!chooser(), 'and it does not reopen when the card is enabled again');
  });

  it('keeps the chooser’s lifetime across open, end, Next and open again', async () => {
    const model = await hingeModel();
    const ended = {
      ...model,
      phase: 'ended',
      cards: [],
      end: {
        kind: 'success',
        title: 'Step 1 succeeded',
        detail: 'Success rule met.',
        produce: 'It produces nothing.',
        items: [],
        macros: [],
        next: { label: 'Start step 2' },
        finish: '',
      },
    };
    const live = new SvelteMap([['model', model]]);
    mountCard(live, []);
    await settle();
    await click(openButton('strike'), 'the strike card');
    assert.ok(Boolean(chooser()), 'open on the running face');
    live.set('model', ended);
    await settle();
    assert.ok(!chooser(), 'the ended face holds no chooser');
    assert.ok(Boolean($('[data-iterative-preview-end]')), 'the end renders');
    live.set('model', model);
    await settle();
    assert.ok(!chooser(), 'it does not reopen on the next running face');
    await click(openButton('strike'), 'the strike card again');
    const [first] = tierButtons();
    assert.ok(document.activeElement === first, 'focus enters the first tier');
    chooser().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await nextFrame();
    await nextFrame();
    assert.ok(!chooser(), 'Escape closes it');
    assert.ok(document.activeElement === openButton('strike'), 'focus returns to the card');
  });

  it('hints only while an enabled card has two or more tiers', async () => {
    const hint = () => $('[data-iterative-preview-choose-hint]');
    const model = await hingeModel();
    const live = new SvelteMap([['model', model]]);
    mountCard(live, []);
    await settle();
    assert.ok(Boolean(hint()), 'shown with enabled multi-tier cards');
    live.set('model', withEnabled(model, ['strike', 'stoke'], false));
    await settle();
    assert.ok(!hint(), 'hidden when every multi-tier card is disabled');
  });

  it('presses a zero-tier rolling card at once, with no tier and no dialog', async () => {
    const model = await hingeModel();
    const presses = [];
    mountCard(new SvelteMap([['model', withChoices(model, 'strike', () => [])]]), presses);
    await settle();
    const card = openButton('strike');
    assert.ok(!card.hasAttribute('aria-haspopup'));
    await click(card, 'the strike card');
    assert.ok(!chooser(), 'no dialog');
    assert.deepEqual(presses, [['strike', { outcomeId: null }]]);
  });
});

describe('the card’s popup attributes', () => {
  let ActionCard;
  before(async () => {
    ActionCard = await managerComponent('src/ui/svelte/apps/journal/iterative/ActionCard.svelte');
  });
  const CARD = { actionId: 'hammer', name: 'Hammer', icon: 'fas fa-hammer', check: true };

  function drawn(popup) {
    dom.target = document.createElement('div');
    document.body.appendChild(dom.target);
    dom.mounted = mount(ActionCard, {
      target: dom.target,
      props: { card: CARD, state: 'ready', popup },
    });
    return dom.target.querySelector('.fabricate-list-row-open');
  }

  it('carries the id, the dialog popup and aria-expanded, and aria-controls only while expanded', () => {
    const closed = drawn({ id: 'card-hammer', expanded: false });
    assert.equal(closed.id, 'card-hammer');
    assert.equal(closed.getAttribute('aria-haspopup'), 'dialog');
    assert.equal(closed.getAttribute('aria-expanded'), 'false');
    assert.ok(!closed.hasAttribute('aria-controls'));
    unmount(dom.mounted);
    dom.target.remove();
    const open = drawn({ id: 'card-hammer', expanded: true });
    assert.equal(open.getAttribute('aria-expanded'), 'true');
    assert.equal(open.getAttribute('aria-controls'), 'card-hammer-popover');
  });

  it('carries none of them with no popup, so the live workpiece is unchanged', () => {
    const button = drawn(null);
    for (const name of ['id', 'aria-haspopup', 'aria-expanded', 'aria-controls']) {
      assert.ok(!button.hasAttribute(name), name);
    }
  });
});
