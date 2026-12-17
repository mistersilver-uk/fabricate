/**
 * The recipe editor Preview's running-face reads: the check controls, the
 * latest press as an idle line, a Result or a Refusal, and the step's attempts, as
 * `iterativePreviewModel` carries them, over the forge library with the real `lang/en.json`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createDryRun,
  dryRunRefusal,
  dryRunTerms,
  refuseDryRun,
  startDryRunStep,
  takeDryRunAction,
  withDryRunGate,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
import { iterativePreviewModel } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativePreviewModel.js';
import { previewCheckPlan } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js';
import { previewCheckControls } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewRunModel.js';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { forgeLibrary, forgeRecipe, ROUTED_CHECK } from './helpers/iterativeCommandWorld.js';
import { ASK_MARK, FIX_MARK, gmVoiceWords } from './helpers/iterativePreviewWorld.js';
import { createLangBackedI18n } from './helpers/langBackedI18n.js';
import { createKeyedI18n, localized } from './helpers/localizedCopy.js';
import { repoRoot } from './helpers/sourceScan.js';

installFoundryUtilsEnv();
const LANG = createLangBackedI18n(repoRoot);
const localize = (key, data) => (data ? LANG.format(key, data) : LANG.localize(key));

const KEYED = createKeyedI18n();
const keyed = (key, data) => (data ? KEYED.format(key, data) : KEYED.localize(key));
const PREVIEW = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview';

const IDRIN = Object.freeze({ id: 'idrin', name: 'Idrin', getRollData: () => ({}) });
const HIT = Object.freeze({ success: true, outcomeId: 'hit', value: 14 });
const MISS = Object.freeze({ success: false, outcomeId: 'miss', value: 3 });
const COMPONENTS = [
  { id: 'blade', name: 'Blade' },
  { id: 'slag', name: 'Slag' },
];

/** Forge's library, with a `free` action that opens no session. */
function library() {
  const lib = forgeLibrary();
  lib.actions.push({
    id: 'free',
    label: 'Free swing',
    categories: [],
    usesSession: false,
    availability: { combine: 'all', rules: [] },
    costs: [],
    check: 'none',
    effects: [],
  });
  return lib;
}

const system = (routed = structuredClone(ROUTED_CHECK), check = null) => ({
  id: 'forge',
  name: 'Forge',
  resolutionMode: 'iterative',
  components: COMPONENTS,
  craftingCheck: { routed, consumption: {} },
  iterative: { ...library(), ...(check && { check }) },
});

/** A running dry run of a one-step Forge recipe, and the model of any state of it. */
function world({ actor = IDRIN, actorName = actor?.name ?? '', routed, check, words } = {}) {
  const sys = system(routed, check);
  const draft = forgeRecipe({ steps: 1 }).toJSON();
  const terms = dryRunTerms(draft, sys);
  const plan = previewCheckPlan({ terms, system: sys, actor });
  const model = (dryRun) =>
    iterativePreviewModel({
      dryRun: withDryRunGate(dryRun, { system: sys, recipe: draft, prerequisites: null }),
      system: sys,
      plan,
      actorName,
      localize: words ?? localize,
      currencyUnits: () => [],
      taughtName: () => null,
    });
  const ready = createDryRun({ terms, actor, seed: 7, Twister: null });
  return { ready, running: startDryRunStep(ready), model };
}

describe('the check controls', () => {
  it('offer Roll for the character and Choose, and no outcome control', () => {
    const { running, model } = world({ words: keyed });
    assert.deepEqual(model(running).checks, {
      modeLabel: localized(`${PREVIEW}.ModeLabel`),
      modes: [
        { value: 'roll', label: localized(`${PREVIEW}.ModeRoll`, { name: 'Idrin' }) },
        { value: 'choose', label: localized(`${PREVIEW}.ModeChoose`) },
      ],
    });
  });

  it('are offered while any one rolling plan has a choosable tier, and not while the check is off', () => {
    const { running, model } = world();
    const read = model(running);
    assert.deepEqual(Object.keys(read.checks), ['modeLabel', 'modes']);
    const off = world({ check: { enabled: false } });
    assert.equal(off.model(off.running).checks, null);
  });

  it('offer Choose when only one of the plan and the others has a choosable tier', () => {
    const planOf = (routed) => {
      const sys = system(routed);
      const terms = dryRunTerms(forgeRecipe({ steps: 1 }).toJSON(), sys);
      return previewCheckPlan({ terms, system: sys, actor: IDRIN });
    };
    const usable = planOf(structuredClone(ROUTED_CHECK));
    const unusable = planOf({ ...ROUTED_CHECK, rollFormula: '' });
    const args = { actor: IDRIN, actorName: 'Idrin', localize };
    assert.notEqual(previewCheckControls({ plan: unusable, others: [usable], ...args }), null);
    assert.notEqual(previewCheckControls({ plan: usable, others: [unusable], ...args }), null);
    assert.equal(previewCheckControls({ plan: unusable, others: [unusable], ...args }), null);
    assert.equal(
      previewCheckControls({ plan: usable, others: [usable], ...args, off: true }),
      null
    );
  });

  it('read the nameless Roll with No actor or no name, and are absent with no usable check', () => {
    const rollLabel = localized(`${PREVIEW}.ModeRollNoActor`);
    const none = world({ actor: null, words: keyed });
    assert.equal(none.model(none.running).checks.modes[0].label, rollLabel);
    const unnamed = world({ actorName: '', words: keyed });
    assert.equal(unnamed.model(unnamed.running).checks.modes[0].label, rollLabel);
    const unusable = world({ routed: { ...ROUTED_CHECK, rollFormula: '' } });
    assert.equal(unusable.model(unusable.running).checks, null);
  });

  it('are absent while the terms check is off, so Choose mode is not offered', () => {
    const off = world({ check: { enabled: false } });
    assert.equal(off.model(off.running).checks, null);
  });
});

describe('the latest press', () => {
  it('reads nothing before a step starts, idle after it starts, and so only on the running face', () => {
    const { ready, running, model } = world({ words: keyed });
    assert.equal(model(ready).last, null);
    assert.deepEqual(model(running).last, {
      state: 'idle',
      check: 'none',
      text: localized(`${PREVIEW}.LastIdle`),
    });
    const ended = takeDryRunAction(takeDryRunAction(running, 'blast', null), 'blast', null);
    assert.equal(ended.phase, 'ended');
    assert.equal(model(ended).last, null, 'the ended face has no Last session');
  });

  it('states a no-check press as an info Result carrying its ledger row', () => {
    const { running, model } = world({ words: keyed });
    const built = model(takeDryRunAction(running, 'stoke', null));
    assert.deepEqual(
      { ...built.last, ledger: null },
      {
        state: 'result',
        check: 'none',
        tone: 'info',
        icon: 'fas fa-hand-back-fist',
        title: localized(`${PREVIEW}.ResultTitle`, { action: 'Stoke', session: 1 }),
        detail: localized(`${PREVIEW}.ResultNoCheck`, { action: 'Stoke' }),
        raw: null,
        chosen: '',
        against: '',
        checkOff: null,
        outcome: null,
        ledger: null,
      }
    );
    assert.ok(built.last.ledger === built.attempts.rows[0], 'the newest row is its ledger');
    assert.equal(built.last.ledger.actionId, 'stoke');
  });

  it('states a chosen hit as a success Result and a chosen miss as a warning one', () => {
    const { running, model } = world({ words: keyed });
    const choose = (check) =>
      model(takeDryRunAction(running, 'hammer', check, { checkResult: { mode: 'chosen' } })).last;
    const hit = choose(HIT);
    assert.deepEqual(
      [hit.check, hit.tone, hit.icon, hit.title, hit.detail, hit.raw, hit.chosen],
      [
        'chosen',
        'success',
        'fas fa-dice-d20',
        localized(`${PREVIEW}.ResultTitle`, { action: 'Hammer', session: 1 }),
        localized(`${PREVIEW}.ResultSuccess`, { outcome: 'Hit' }),
        null,
        localized(`${PREVIEW}.OutcomeChosen`, { outcome: 'Hit' }),
      ]
    );
    assert.deepEqual(hit.outcome, { label: 'Hit', tone: 'positive' });
    const miss = choose(MISS);
    assert.deepEqual(miss.outcome, { label: 'Miss', tone: 'danger' });
    assert.deepEqual(
      [miss.check, miss.tone, miss.icon, miss.detail, miss.chosen],
      [
        'chosen',
        'warning',
        'fas fa-dice-d20',
        localized(`${PREVIEW}.ResultFailure`, { outcome: 'Miss' }),
        localized(`${PREVIEW}.OutcomeChosen`, { outcome: 'Miss' }),
      ]
    );
  });

  it('keeps a rolled check’s raw result, and names no chosen outcome for it', () => {
    const { running, model } = world();
    const raw = { total: 14, formula: '1d20' };
    const { last } = model(
      takeDryRunAction(running, 'hammer', HIT, { checkResult: { mode: 'rolled', raw } })
    );
    assert.deepEqual(
      [last.check, last.tone, last.raw, last.chosen],
      ['rolled', 'success', raw, '']
    );
  });

  it('words what a rolled check was measured against beside its raw result', () => {
    const { running, model } = world({ words: keyed });
    const against = (kind) => {
      const checkResult = { mode: 'rolled', raw: {}, against: kind };
      return model(takeDryRunAction(running, 'hammer', HIT, { checkResult })).last.against;
    };
    const meet = localized('FABRICATE.Check.Evidence.MeetOrBeat');
    assert.equal(
      against({ kind: 'over', target: 14, comparison: 'meet' }),
      localized(`${PREVIEW}.AgainstDc`, { target: 14, comparison: meet })
    );
    assert.equal(
      against({ kind: 'count', required: 2 }),
      localized(`${PREVIEW}.AgainstCount`, { count: 2 })
    );
    assert.equal(
      against({ kind: 'count', required: 1 }),
      localized(`${PREVIEW}.AgainstCountOne`, { count: 1 })
    );
    const under = { kind: 'under', target: 14, attr: '@dex', value: 12 };
    const underCopy = (target, adjustment) =>
      localized(`${PREVIEW}.AgainstUnder`, { attr: '@dex', value: 12, adjustment, target });
    assert.equal(
      against({ ...under, adjustment: { kind: 'add', value: 2 } }),
      underCopy(14, '+ 2')
    );
    assert.equal(
      against({ ...under, target: 10, adjustment: { kind: 'add', value: -2 } }),
      underCopy(10, '− 2')
    );
    assert.equal(
      against({ ...under, target: 24, adjustment: { kind: 'multiply', value: 2 } }),
      underCopy(24, '× 2')
    );
  });

  it('words a roll-under check with no adjustment by its target alone', () => {
    const { running, model } = world({ words: keyed });
    const checkResult = { mode: 'rolled', raw: {}, against: { kind: 'under', target: 14 } };
    const { last } = model(takeDryRunAction(running, 'hammer', HIT, { checkResult }));
    assert.equal(last.against, localized(`${PREVIEW}.AgainstUnderPlain`, { target: 14 }));
  });

  it('states a landed press as a check-off Result with no value and the check-off sentence', () => {
    const { running, model } = world({ words: keyed, check: { enabled: false } });
    const landed = { success: true, outcomeId: 'hit', value: null, landed: true };
    const { last } = model(
      takeDryRunAction(running, 'hammer', landed, { checkResult: { mode: 'landed' } })
    );
    assert.deepEqual(
      [last.check, last.tone, last.detail, last.checkOff, last.raw, last.against],
      [
        'landed',
        'success',
        localized(`${PREVIEW}.CheckOff`),
        { value: '—', label: localized(`${PREVIEW}.CheckOffLabel`) },
        null,
        '',
      ]
    );
  });

  it('titles a free action by its name alone, and a later session by its number', () => {
    const { running, model } = world({ words: keyed });
    const free = model(takeDryRunAction(running, 'free', null)).last;
    assert.equal(free.title, localized(`${PREVIEW}.ResultTitleFree`, { action: 'Free swing' }));
    const second = model(takeDryRunAction(takeDryRunAction(running, 'stoke', null), 'stoke', null));
    assert.equal(
      second.last.title,
      localized(`${PREVIEW}.ResultTitle`, { action: 'Stoke', session: 2 })
    );
    assert.equal(second.last.ledger.attempt, 2, 'the ledger is the newest row, not the first');
  });

  it('states a refusal as a danger Notice that changes no session', () => {
    const { running, model } = world({ words: keyed });
    const refused = model(
      refuseDryRun(running, dryRunRefusal('expression-invalid', { counterId: 'heat' }))
    );
    assert.deepEqual(
      [refused.last.state, refused.last.check, refused.last.tone, refused.last.icon],
      ['refusal', 'none', 'danger', 'fas fa-ban']
    );
    assert.equal(refused.last.title, localized(`${PREVIEW}.RefusalTitle`));
    assert.equal(
      refused.last.detail,
      localized('FABRICATE.App.Journal.Reason.IterativeExpressionInvalid')
    );
    assert.deepEqual(refused.attempts.rows, []);
  });

  it('reads a refusal in the GM voice, fixing it rather than asking the GM', () => {
    const { running, model } = world({ words: gmVoiceWords(keyed) });
    const refusal = dryRunRefusal('expression-invalid', { counterId: 'heat' });
    const { detail } = model(refuseDryRun(running, refusal)).last;
    assert.ok(detail.includes(FIX_MARK));
    assert.ok(!detail.includes(ASK_MARK));
  });
});

describe('the attempts', () => {
  it('list the step’s presses newest first with the counted attempts, and no earlier ones', () => {
    const { running, model } = world();
    const twice = takeDryRunAction(takeDryRunAction(running, 'stoke', null), 'stoke', null);
    const { attempts } = model(twice);
    assert.deepEqual(
      attempts.rows.map((row) => [row.attempt, row.sessionNumber, row.action]),
      [
        [2, 2, 'Stoke'],
        [1, 1, 'Stoke'],
      ]
    );
    assert.equal(attempts.compacted, 0);
    const compacted = { ...twice, state: { ...twice.state, compacted: { attempts: 3 } } };
    assert.equal(model(compacted).attempts.compacted, 3);
  });

  it('read a no-check press as no check, and a checked one by its tier and value', () => {
    const { running, model } = world();
    const pressed = takeDryRunAction(takeDryRunAction(running, 'stoke', null), 'hammer', HIT, {
      checkResult: { mode: 'chosen' },
    });
    const [hammer, stoke] = model(pressed).attempts.rows;
    assert.deepEqual(
      [hammer.check.private, hammer.check.outcome, hammer.check.value, hammer.check.success],
      [false, 'Hit', 14, true]
    );
    assert.deepEqual([stoke.check.private, stoke.check.outcome], [false, null]);
  });
});
