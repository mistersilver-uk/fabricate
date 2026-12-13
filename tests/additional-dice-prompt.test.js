/**
 * The single roll prompt's additional-dice control: the presenter's lines, message,
 * per-action blocking and block note, the answer bound, the settled pool and the offer allowlist.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { publicAdditionalDiceOffer } from '../src/systems/additionalDiceReach.js';
import { runFormulaPassFail } from '../src/systems/checkRoll.js';
import { normalizeCheckEvaluation } from '../src/systems/normalize/checkEvaluation.js';
import {
  actionDeltas,
  additionalDiceCopy,
  additionalDiceNoticeText,
  bulkAdditionalDiceNoticeText,
  describeAdditionalDice,
  journalCommandRefusal,
  pendingDiceRange,
  spentDiceNotice,
} from '../src/ui/presenters/additionalDicePrompt.js';
import {
  buildInteractiveRollOptions,
  buildSinglePromptData,
  promptActions,
  promptCheckRoll,
  translatePromptAnswer,
} from '../src/ui/svelte/apps/crafting/rollPrompt.js';
import { rollPromptTarget } from '../src/ui/svelte/apps/crafting/rollPromptTarget.js';

import { installCountDice } from './helpers/countEngineDice.js';
import { countEvaluation } from './helpers/countFixtures.js';
import { installKeyedI18n, localizedIn, mentions, rendered } from './helpers/localizedCopy.js';
import { stubPromptSurface } from './helpers/rollPromptDialogStub.js';

const PROMPT = 'FABRICATE.App.RollPrompt.AdditionalDice.';
const REFUSAL = 'FABRICATE.Check.AdditionalDiceRefusal.';
let restoreI18n;
before(() => {
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => restoreI18n());

/** The localizer the product injects: the keyed template, its `{slot}`s left for the presenter. */
const keyed = (key) => game.i18n.localize(key);
/** The keyed prompt text for `name`, its `{slot}`s filled from `data`. */
const prompt = (name, data = {}) => rendered(`${PROMPT}${name}`, data);
/** The keyed refusal text for `name`, its `{slot}`s filled from `data`. */
const refusal = (name, data = {}) => rendered(`${REFUSAL}${name}`, data);
/** A reason, then the cause the presenter joins to it with one space. */
const sentence = (...parts) => parts.join(' ');

const reach = (over = {}) => ({
  needed: 2,
  perDieMost: 1,
  explode: 'off',
  rescued: false,
  ...over,
});
const offerOf = (over = {}) =>
  publicAdditionalDiceOffer({
    available: 2,
    limit: 1,
    max: 1,
    resourceLabel: 'Momentum',
    unavailable: null,
    reach: reach(),
    ...over,
  });
const pool = (base, poolDelta = 0, zeroPoolFails = true) => ({
  base,
  poolDelta,
  zeroPoolFails,
  dice: Math.max(0, base + poolDelta),
});
const COUNT_ADVANTAGE = { advantage: true, disadvantage: true, kind: 'count', detail: { dice: 1 } };
const LABELS = { roll: 'Roll', advantage: 'Advantage', disadvantage: 'Disadvantage' };
const THREE = actionDeltas(promptActions(COUNT_ADVANTAGE, LABELS), COUNT_ADVANTAGE);
const SINGLE = actionDeltas(promptActions(null, LABELS), null);

function promptOf({ offer = offerOf(), at = pool(2), deltas = SINGLE, chosen = 0, pending } = {}) {
  return describeAdditionalDice({
    offer,
    pool: at,
    deltas,
    pending,
    chosen,
    labels: additionalDiceCopy(offer, keyed),
    actorName: 'Brenna',
  });
}

const NONE = { disadvantage: false, normal: false, advantage: false };

describe('the additional-dice prompt presenter', () => {
  it('states the resource and the spend, and no message when the pool already reaches', () => {
    const view = promptOf();
    assert.equal(
      `${view.resourceLine} · ${view.spendLine}`,
      `${prompt('Available', { resource: 'Momentum', available: 2 })} · ${prompt('Spends', { n: 0, resource: 'Momentum' })}`
    );
    assert.equal(view.message, null);
    assert.deepEqual([view.disabled, view.blocked, view.blockNote], [false, NONE, '']);
  });

  it('warns of a shortfall it never pre-selects, then says it is enough', () => {
    const short = promptOf({ offer: offerOf({ reach: reach({ needed: 3 }) }) });
    assert.deepEqual(short.message, {
      tone: 'warning',
      text: prompt('ShortOne'),
    });
    const enough = promptOf({ offer: offerOf({ reach: reach({ needed: 3 }) }), chosen: 1 });
    assert.deepEqual(enough.message, {
      tone: 'success',
      text: prompt('EnoughOne'),
    });
    assert.equal(enough.spendLine, prompt('Spends', { n: 1, resource: 'Momentum' }));
    const two = promptOf({
      offer: offerOf({ max: 2, limit: 2, reach: reach({ needed: 4 }) }),
      chosen: 1,
    });
    assert.equal(two.message.text, prompt('Short', { shortfall: 2 }));
  });

  it('disables only the actions that cannot reach, keeping Advantage when it can', () => {
    const view = promptOf({
      offer: offerOf({ available: 0, limit: 0, reach: reach({ needed: 3 }) }),
      deltas: THREE,
    });
    assert.deepEqual(view.blocked, { disadvantage: true, normal: true, advantage: false });
    assert.equal(view.blockNote, prompt('BlockedOnlyAdvantage'));
    assert.deepEqual(view.message, {
      tone: 'danger',
      text: sentence(
        prompt('UnreachableNormal', { needed: 3 }),
        prompt('UnreachableAfford', { pool: 2, shortfall: 1, limit: 0 })
      ),
    });
    assert.equal(view.disabled, true, 'nothing to buy');
    const single = promptOf({
      offer: offerOf({ available: 0, limit: 0, reach: reach({ needed: 3 }) }),
    });
    assert.equal(
      single.message.text,
      sentence(
        prompt('Unreachable', { needed: 3 }),
        prompt('UnreachableAfford', { pool: 2, shortfall: 1, limit: 0 })
      ),
      'no Advantage to name'
    );
    const disadvantageOnly = promptOf({
      offer: offerOf({ available: 0, limit: 0 }),
      deltas: THREE,
    });
    assert.deepEqual(disadvantageOnly.blocked, {
      disadvantage: true,
      normal: false,
      advantage: false,
    });
    assert.equal(disadvantageOnly.blockNote, prompt('BlockedDisadvantage'));
    assert.deepEqual(disadvantageOnly.message, {
      tone: 'info',
      text: prompt('Unaffordable', { resource: 'Momentum' }),
    });
  });

  it('disables every action when none can reach, and names the most that can ever be added', () => {
    const impossible = offerOf({ reach: reach({ needed: 4 }) });
    const single = promptOf({ offer: impossible });
    assert.deepEqual(single.blocked, { disadvantage: false, normal: true, advantage: false });
    assert.equal(single.blockNote, prompt('BlockedAll'));
    assert.equal(
      single.message.text,
      sentence(
        prompt('Unreachable', { needed: 4 }),
        prompt('UnreachableMax', { pool: 2, shortfall: 2, max: 1 })
      )
    );
    const three = promptOf({
      offer: offerOf({ reach: reach({ needed: 5 }) }),
      deltas: THREE,
    });
    assert.deepEqual(three.blocked, { disadvantage: true, normal: true, advantage: true });
    assert.equal(three.blockNote, prompt('BlockedAll'));
    const lone = promptOf({ offer: impossible, at: pool(1) });
    assert.equal(
      lone.message.text,
      sentence(
        prompt('Unreachable', { needed: 4 }),
        prompt('UnreachableMaxOne', { shortfall: 3, max: 1 })
      )
    );
    const faces = promptOf({
      offer: offerOf({ reach: reach({ needed: 1, perDieMost: 0 }) }),
    });
    assert.equal(faces.message.text, prompt('UnreachableFacesOne'));
  });

  it('keeps every action enabled under a rescuing trigger, with the danger message', () => {
    const view = promptOf({
      offer: offerOf({ reach: reach({ needed: 5, rescued: true }) }),
      deltas: THREE,
    });
    assert.deepEqual([view.blocked, view.blockNote], [NONE, '']);
    assert.deepEqual(view.message, {
      tone: 'danger',
      text: sentence(
        prompt('Unreachable', { needed: 5 }),
        prompt('UnreachableMax', { pool: 2, shortfall: 3, max: 1 }),
        prompt('Rescued')
      ),
    });
  });

  it('never says an exploding pool cannot reach, and warns without exploding dice', () => {
    const view = promptOf({
      offer: offerOf({ reach: reach({ needed: 4, perDieMost: null, explode: 'recursive' }) }),
    });
    assert.deepEqual([view.blocked, view.blockNote], [NONE, '']);
    assert.deepEqual(view.message, {
      tone: 'warning',
      text: prompt('ShortExplode', { shortfall: 2 }),
    });
  });

  it('blocks an unliftable zero pool even when the needed count may not be judged', () => {
    for (const needed of [2, null]) {
      const view = promptOf({
        offer: offerOf({ reach: reach({ needed }) }),
        at: pool(1, -3),
        deltas: THREE,
      });
      assert.deepEqual(
        view.blocked,
        { disadvantage: true, normal: true, advantage: true },
        String(needed)
      );
      assert.equal(view.blockNote, prompt('BlockedZeroPool'));
    }
    const hidden = promptOf({
      offer: offerOf({ reach: reach({ needed: null }) }),
      at: pool(1, -3),
    });
    assert.equal(
      hidden.message,
      null,
      'a progressive or prepared routed prompt states no needed count'
    );
    const zero = promptOf({
      offer: offerOf({ reach: reach({ needed: 2 }) }),
      at: pool(1, -3),
    });
    assert.deepEqual(zero.message, {
      tone: 'danger',
      text: sentence(
        prompt('Unreachable', { needed: 2 }),
        prompt('UnreachableMaxZero', { shortfall: 4, max: 1 })
      ),
    });
    const broke = promptOf({
      offer: offerOf({ limit: 0, available: 0, max: 2, reach: reach({ needed: 1 }) }),
      at: pool(1, -2),
    });
    assert.equal(
      broke.message.text,
      sentence(
        prompt('UnreachableOne'),
        prompt('UnreachableAffordZero', { shortfall: 2, limit: 0 })
      )
    );
    const liftable = promptOf({
      offer: offerOf({ reach: reach({ needed: 1 }) }),
      at: pool(1, -1),
      deltas: THREE,
    });
    assert.equal(liftable.blocked.normal, false, 'one bought die lifts a pool of zero');
  });

  it('names modifiers taking the pool below zero only when they did', () => {
    const offer = offerOf({ reach: reach({ needed: 3 }) });
    for (const at of [pool(0), pool(1, -1)]) {
      assert.equal(
        promptOf({ offer, at }).message.text,
        sentence(
          prompt('Unreachable', { needed: 3 }),
          prompt('UnreachableMax', { pool: 0, shortfall: 3, max: 1 })
        )
      );
    }
    assert.equal(
      promptOf({ offer, at: pool(1, -2) }).message.text,
      sentence(
        prompt('Unreachable', { needed: 3 }),
        prompt('UnreachableMaxZero', { shortfall: 4, max: 1 })
      )
    );
  });

  it('never blocks a secret or unentitled prompt, nor states its needed count', () => {
    for (const limit of [1, 0]) {
      const view = promptOf({
        offer: offerOf({ limit, reach: null }),
        at: pool(2),
        deltas: THREE,
      });
      assert.deepEqual([view.blocked, view.blockNote], [NONE, '']);
      assert.deepEqual(
        localizedIn(view.message?.text ?? '').map(({ key }) => key),
        limit === 0 ? [`${PROMPT}Unaffordable`] : [],
        'no reach or needed-count sentence, only the affordability one'
      );
    }
    assert.deepEqual(promptOf({ offer: offerOf({ reach: null }), at: pool(1, -2) }).blocked, NONE);
  });

  it('shows an unavailable reason, never an amount, with the stepper disabled', () => {
    const view = promptOf({
      offer: offerOf({ available: 0, limit: 0, unavailable: 'resourceUnreadable' }),
      chosen: 1,
    });
    assert.equal(
      `${view.resourceLine} · ${view.spendLine}`,
      `${prompt('Unreadable', { actor: 'Brenna', resource: 'Momentum' })} · ${prompt('SpendsUnlabelled', { n: 0 })}`
    );
    assert.deepEqual(view.message, {
      tone: 'info',
      text: refusal('ResourceUnreadable', { actor: 'Brenna', resource: 'Momentum' }),
    });
    assert.ok(!mentions(view.resourceLine, `${PROMPT}Available`), 'no amount is shown');
    assert.ok(!mentions(view.resourceLine, `${PROMPT}AvailableUnlabelled`), 'no amount is shown');
    assert.equal(view.disabled, true);
    const unreadable = promptOf({
      offer: offerOf({
        resourceLabel: '',
        available: 0,
        limit: 0,
        unavailable: 'resourceUnreadable',
      }),
    });
    assert.equal(
      unreadable.resourceLine,
      prompt('UnreadableUnlabelled', { actor: 'Brenna' }),
      'unlabelled resource'
    );
    const notWritable = promptOf({
      offer: offerOf({ limit: 0, unavailable: 'resourceNotWritable' }),
    });
    assert.equal(
      notWritable.resourceLine,
      prompt('Unavailable', { resource: 'Momentum' }),
      'every other reason'
    );
    const unlabelled = promptOf({
      offer: offerOf({ resourceLabel: '', unavailable: 'resourceOverridden', limit: 0 }),
    });
    assert.equal(
      `${unlabelled.resourceLine} · ${unlabelled.spendLine}`,
      `${prompt('UnavailableUnlabelled')} · ${prompt('SpendsUnlabelled', { n: 0 })}`
    );
    assert.equal(unlabelled.message.text, refusal('ResourceOverriddenUnlabelled'));
  });

  it('names the resource when labelled and no noun at all when not', () => {
    const unlabelled = promptOf({ offer: offerOf({ resourceLabel: '', limit: 0 }) });
    assert.equal(
      `${unlabelled.resourceLine} · ${unlabelled.spendLine}`,
      `${prompt('AvailableUnlabelled', { available: 2 })} · ${prompt('SpendsUnlabelled', { n: 0 })}`
    );
    assert.equal(unlabelled.message.text, prompt('UnaffordableUnlabelled'));
    const labelled = promptOf({ offer: offerOf({ limit: 0 }) });
    assert.equal(labelled.message.text, prompt('Unaffordable', { resource: 'Momentum' }));
    for (const text of [unlabelled.resourceLine, unlabelled.spendLine, unlabelled.message.text]) {
      assert.ok(!/ {2}|\s$|"(?:\{\w+\}|undefined|null)"/.test(text), text);
    }
  });

  it('judges a pending rolled bonus at its least for the shortfall and its most for reach', () => {
    assert.deepEqual(pendingDiceRange('1d4'), { least: 1, most: 4 });
    assert.deepEqual(pendingDiceRange('2d6 + 1'), { least: 3, most: 13 });
    for (const formula of ['1d4 - 1', '@skill', 'max(1d4, 2)', '1d6x']) {
      assert.deepEqual(pendingDiceRange(formula), { least: null, most: null }, formula);
    }
    const reachable = promptOf({
      offer: offerOf({ reach: reach({ needed: 4 }) }),
      pending: ['1d4'],
    });
    assert.deepEqual(
      [reachable.blocked.normal, reachable.message.text],
      [false, prompt('ShortOne')]
    );
    const unknown = promptOf({
      offer: offerOf({ reach: reach({ needed: 9 }) }),
      pending: ['@skill'],
    });
    assert.deepEqual([unknown.blocked.normal, unknown.message], [false, null]);
  });

  it('gives each footer action its own count advantage dice', () => {
    assert.deepEqual(THREE, { disadvantage: -1, normal: 0, advantage: 1 });
    assert.deepEqual(SINGLE, { normal: 0 });
    const keep = { advantage: true, disadvantage: false, kind: 'keep', detail: null };
    assert.deepEqual(actionDeltas(promptActions(keep, LABELS), keep), { normal: 0, advantage: 0 });
  });
});

describe('the additional-dice answer and view', () => {
  const plan = { options: [], maxPicks: 1, defaultSelectedIds: [] };
  const translate = (additionalDice, additionalDiceOffer = offerOf()) =>
    translatePromptAnswer(
      { confirmed: true, additionalDice },
      { defaultRollMode: 'publicroll', choicePlan: plan, additionalDiceOffer }
    );

  it('carries the chosen dice, and refuses a choice outside the offer without clamping it', () => {
    assert.deepEqual(
      [translate(1).additionalDice, translate(1).additionalDiceRefusal],
      [1, undefined]
    );
    assert.equal(translate(undefined).additionalDice, 0, 'omitted is 0');
    const cases = [
      [5, offerOf(), 'choiceAboveLimit'],
      [1.5, offerOf(), 'choiceInvalid'],
      [-1, offerOf(), 'choiceInvalid'],
      ['1', offerOf(), 'choiceInvalid'],
      [1, null, 'notOffered'],
      [1, offerOf({ unavailable: 'resourceNotWritable', limit: 0 }), 'resourceNotWritable'],
    ];
    for (const [dice, offer, refusal] of cases) {
      const answer = translate(dice, offer);
      assert.deepEqual(
        [answer.additionalDice, answer.additionalDiceRefusal],
        [dice, refusal],
        String(dice)
      );
    }
    assert.ok(!('additionalDice' in translate(0, null)), 'no offer and no choice adds nothing');
    assert.deepEqual(
      translatePromptAnswer(null, { choicePlan: plan, additionalDiceOffer: offerOf() }),
      {
        confirmed: false,
      }
    );
  });

  it('settles the chosen dice into the pool line and the zero-pool notice', () => {
    const view = buildSinglePromptData({
      product: 'count',
      direction: 'over',
      comparison: 'meet',
      pool: 1,
      die: 6,
      threshold: 5,
      thresholdAnchor: 5,
      thresholdSource: 'fixed',
      required: 1,
      modifierDestination: 'pool',
    });
    const labels = {
      countFormula: '{pool}d{die} · each {comparison} {threshold}',
      countZeroPool: 'Zero',
      countRule: '',
      countFaces: '',
    };
    const data = { ...view, labels, choicePlan: plan };
    assert.deepEqual(
      [rollPromptTarget(data, [], '-1').formula, rollPromptTarget(data, [], '-1').zeroPool],
      ['0d6 · each ≥ 5', 'Zero']
    );
    const bought = rollPromptTarget(data, [], '-1', 1);
    assert.deepEqual([bought.formula, bought.zeroPool], ['1d6 · each ≥ 5', '']);
    assert.deepEqual(bought.reachPool, { base: 1, poolDelta: -1, zeroPoolFails: true, dice: 0 });
    assert.deepEqual(rollPromptTarget(data, [], '1d4').pendingPool, ['1d4']);
  });

  // Base 0, a rolled 1d4 Tool bonus on the pool, nothing to spend.
  it('counts a rolled Tool bonus as pending pool dice, never blocking what it could lift', async () => {
    const walk = (object, path) =>
      String(path)
        .split('.')
        .reduce((node, key) => node?.[key], object);
    const saved = { foundry: globalThis.foundry, game: globalThis.game };
    Object.assign(globalThis, {
      foundry: { utils: { getProperty: walk, hasProperty: (o, p) => walk(o, p) !== undefined } },
      game: {
        user: { id: 'player' },
        i18n: { localize: (key) => key },
        settings: { get: () => 'publicroll' },
      },
    });
    const source = { system: { resources: { ap: { value: 0 } } } };
    const actor = {
      uuid: 'Actor.a',
      name: 'A',
      getRollData: () => ({}),
      _source: source,
      overrides: {},
      canUserModify: () => true,
      update: async () => actor,
    };
    const additionalDice = {
      enabled: true,
      source: 'path',
      path: 'system.resources.ap.value',
      max: 3,
    };
    const evaluation = normalizeCheckEvaluation(
      countEvaluation({ base: '0', zeroPoolFails: true, required: 1, additionalDice })
    );
    const surface = stubPromptSurface(() => ({ confirmed: true }));
    const dice = installCountDice({ faces: [3, 9, 9, 9, 9] });
    try {
      const interactive = { interactive: true, actor, name: 'X', activity: 'Crafting', dc: 1 };
      const result = await runFormulaPassFail({
        formula: '',
        dc: 1,
        actor,
        evaluation,
        rollOptions: {
          ...buildInteractiveRollOptions({ ...interactive, evaluation }),
          toolContributions: [
            { source: 'tool', label: 'Hammer', form: 'expression', expression: '1d4' },
          ],
        },
      });
      assert.deepEqual(
        [dice.formulas(), result.success],
        [['1d4', '3d10'], true],
        'the Tool lifts it'
      );
      const { view } = surface;
      assert.deepEqual(view.count.pendingTools, ['1d4']);
      const target = rollPromptTarget(view, [], '', 0);
      assert.deepEqual([target.pendingPool, target.zeroPool], [['1d4'], '']);
      const judged = describeAdditionalDice({
        offer: view.additionalDiceOffer,
        pool: target.reachPool,
        pending: target.pendingPool,
        labels: view.labels.additionalDice,
      });
      assert.deepEqual([judged.blocked, judged.blockNote], [NONE, '']);
    } finally {
      dice.restore();
      surface.restore();
      Object.assign(globalThis, saved);
    }
  });

  it('allowlists the offer onto a count prompt, never a path or macro uuid, and answers 0 headless', async () => {
    const offer = {
      available: 2,
      limit: 1,
      max: 1,
      resourceLabel: 'Momentum',
      unavailable: null,
      reach: reach(),
      path: 'system.resources.momentum.value',
      readMacroUuid: 'Macro.read',
      spendMacroUuid: 'Macro.spend',
    };
    const input = {
      product: 'count',
      direction: 'over',
      pool: 2,
      die: 20,
      threshold: 14,
      required: 2,
      actorName: 'Brenna',
      additionalDiceOffer: offer,
    };
    const surface = stubPromptSurface(() => ({ confirmed: true, additionalDice: 1 }));
    try {
      const answer = await promptCheckRoll(input);
      assert.equal(answer.additionalDice, 1);
      assert.deepEqual(surface.view.additionalDiceOffer, publicAdditionalDiceOffer(offer));
      assert.ok(!/system\.resources|Macro\./.test(JSON.stringify(surface.view)), 'no path or uuid');
      assert.equal(surface.view.actorName, 'Brenna');
      await promptCheckRoll({ ...input, product: 'sum' });
      assert.ok(!('additionalDiceOffer' in surface.view), 'a summed check carries no offer');
      await promptCheckRoll({ ...input, additionalDiceOffer: undefined });
      assert.ok(!('additionalDiceOffer' in surface.view), 'no offer, no key');
    } finally {
      surface.restore();
    }
    assert.deepEqual(await promptCheckRoll(input), { confirmed: true, additionalDice: 0 });
    assert.deepEqual(await promptCheckRoll({ ...input, additionalDiceOffer: undefined }), {
      confirmed: true,
    });
  });
});

describe('the attempt notices an immediate surface raises', () => {
  const localize = keyed;
  const notice = (result) => additionalDiceNoticeText(result, { actorName: 'Brenna', localize });
  const refused = (additionalDiceRefusal, facts = {}) => ({
    success: false,
    cancelled: true,
    data: {},
    additionalDiceRefusal,
    additionalDiceNotice: {
      dice: 2,
      limit: 1,
      available: 1,
      label: 'Momentum',
      source: 'path',
      ...facts,
    },
  });

  it('words a refused choice or spend from its reason and the engine facts', () => {
    assert.equal(
      notice(refused('resourceChanged')),
      refusal('ResourceChanged', { actor: 'Brenna', resource: 'Momentum', available: 1, n: 2 })
    );
    assert.equal(
      notice(refused('spendRefused', { source: 'macro' })),
      refusal('SpendRefusedMacro', { resource: 'Momentum' })
    );
    assert.equal(
      notice(refused('choiceAboveLimit')),
      refusal('ChoiceAboveLimit', { n: 2, limit: 1 })
    );
    assert.equal(
      notice(refused('spendUnconfirmed', { label: '' })),
      refusal('SpendUnconfirmedUnlabelled', { actor: 'Brenna', n: 2 })
    );
  });

  it('says what was spent when the roll could not complete after the spend, and nothing otherwise', () => {
    const misconfigured = {
      success: false,
      misconfigured: true,
      data: { boughtDice: { count: 1, source: 'path' } },
      additionalDiceNotice: { dice: 1, label: 'Momentum', source: 'path' },
    };
    assert.equal(notice(misconfigured), prompt('Spent', { n: 1, resource: 'Momentum' }));
    const threw = {
      ...misconfigured,
      data: { ...misconfigured.data, targetRefusal: 'roll-failed' },
    };
    assert.equal(notice(threw), notice(misconfigured), 'a main roll that threw after the spend');
    const { additionalDiceNotice, ...gathering } = misconfigured;
    assert.equal(additionalDiceNotice.dice, 1);
    assert.equal(notice(gathering), prompt('SpentUnlabelled', { n: 1 }), 'no label survives');
    assert.equal(notice({ success: false, cancelled: true }), null, 'a dismissal is quiet');
    assert.equal(
      notice({ success: false, data: { boughtDice: { count: 1 } } }),
      null,
      'a rolled failure'
    );
    assert.equal(
      notice({ success: false, misconfigured: true, data: {} }),
      null,
      'nothing was spent'
    );
  });

  // The Journal's replies, which the crafting, alchemy and gathering apps also receive.
  const journalRefused = {
    success: false,
    reason: 'additional-dice-refused',
    additionalDiceRefusal: 'spendRefused',
    additionalDiceNotice: { dice: 1, limit: 3, available: 3, label: 'Focus', actorName: 'Hero' },
  };
  const journalSpent = {
    success: false,
    reason: 'roll-unavailable',
    boughtDice: 2,
    additionalDiceNotice: { dice: 2, label: 'Focus', source: 'path', actorName: 'Hero' },
  };

  it('words the Journal-shaped replies, naming the character the authority read', () => {
    assert.equal(
      notice(journalRefused),
      refusal('SpendRefused', { actor: 'Hero', resource: 'Focus' })
    );
    assert.equal(notice(journalSpent), prompt('Spent', { n: 2, resource: 'Focus' }));
    const { additionalDiceNotice, ...bare } = journalSpent;
    assert.equal(additionalDiceNotice.dice, 2);
    assert.equal(notice(bare), prompt('SpentUnlabelled', { n: 2 }), 'the count alone');
    assert.equal(notice({ ...bare, boughtDice: 0 }), null, 'nothing was bought');
  });

  it('gives a refused Journal command one wording, and its spent dice their own', () => {
    assert.equal(
      journalCommandRefusal(journalRefused, localize, 'Failed.'),
      notice(journalRefused)
    );
    assert.equal(
      journalCommandRefusal({ success: false, reason: 'ledger-missing' }, localize, 'Failed.'),
      localize('FABRICATE.App.Journal.Actions.LedgerMissing')
    );
    assert.equal(journalCommandRefusal({ success: false }, localize, 'Failed.'), 'Failed.');
    const chain = (result, _localize, generic) => `chain:${result.reason}:${generic}`;
    assert.equal(
      journalCommandRefusal(journalRefused, localize, 'Failed.', chain),
      notice(journalRefused),
      'the dice notice still leads a substituted chain'
    );
    assert.equal(
      journalCommandRefusal({ success: false, reason: 'x' }, localize, 'Failed.', chain),
      'chain:x:Failed.',
      'the substituted chain words every other refusal'
    );
    assert.equal(spentDiceNotice(journalSpent, localize), notice(journalSpent));
    assert.equal(spentDiceNotice(journalRefused, localize), '', 'a refusal spent nothing');
  });

  it('names once why a batch stopped on a resource it could not spend', () => {
    const stop = { resourceLabel: 'Momentum', done: 1, rolls: 3 };
    const stopped = (additionalDiceRefusal, over = {}) => ({
      items: [
        { outcome: 'succeeded' },
        { additionalDiceExhaustion: stop, additionalDiceRefusal, ...over },
        { additionalDiceExhaustion: stop },
      ],
    });
    const bulk = (result) =>
      bulkAdditionalDiceNoticeText(result, { actorName: 'Brenna', localize });
    assert.equal(
      bulk(stopped('resourceNotWritable')),
      refusal('ResourceNotWritable', { actor: 'Brenna', resource: 'Momentum' })
    );
    assert.equal(
      bulk(stopped('resourceOverridden')),
      refusal('ResourceOverridden', { actor: 'Brenna', resource: 'Momentum' })
    );
    assert.equal(
      bulk(stopped('resourceMacroFailed', { additionalDiceNotice: { label: '' } })),
      refusal('ResourceMacroFailedUnlabelled')
    );
    assert.equal(
      bulk(stopped('resourceUnreadable', { additionalDiceNotice: null })),
      refusal('ResourceUnreadable', { actor: 'Brenna', resource: 'Momentum' })
    );
    const ranOut = prompt('Bulk.Exhausted', { resource: 'Momentum', done: 1, rolls: 3 });
    assert.equal(bulk(stopped('spendRefused')), ranOut, 'a spend that ran out still says so');
    assert.equal(bulk(stopped(undefined)), ranOut);
  });
});
