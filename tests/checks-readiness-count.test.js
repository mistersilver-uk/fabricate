/** Checks readiness for success-counting pools. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  checkIssueSentence,
  checkIssueText,
  checkTickCopy,
} from '../src/ui/svelte/apps/manager/checks/checksCopy.js';
import {
  CHECK_ISSUE_CONTROLS,
  CHECK_READINESS_ISSUE_IDS,
  countCeilingIssues,
  evaluateCheckReadiness,
  issueControl,
} from '../src/ui/svelte/apps/manager/checks/checksReadiness.js';

import {
  check,
  count,
  described,
  from,
  ids,
  issue,
  phrase,
  say,
  text,
  tick,
  tickLabel,
  titleOf,
} from './helpers/checksCountReadiness.js';
import { localized, localizedIn } from './helpers/localizedCopy.js';


/** The lab's faults crafting check: two d20s, four recipe tiers, additional dice switched on. */
const FAULTS = check(
  {
    die: 20,
    base: '2',
    threshold: '13',
    required: 2,
    additionalDice: { enabled: true, source: 'path', path: 'system.resources.momentum.value', max: 1 },
  },
  {
    tiers: [
      { id: 'complex', name: 'Complex Work', successes: 2 },
      { id: 'arcane', name: 'Arcane Work', successes: 3 },
      { id: 'impossible', name: 'Impossible Work', successes: 4 },
      { id: 'unset', name: 'Unset Work', successes: null },
    ],
  }
);

describe('a count check’s retained formula is inert', () => {
  it('raises no formula issue or tick, and its modifiers reach a roll', () => {
    const modifierContext = {
      catalogue: [{ id: 'ok', label: 'Ok', expression: '1' }],
      systemPolicy: 'addAll',
      defaultModifierIds: ['ok'],
    };
    const result = evaluateCheckReadiness(check({}, { rollFormula: '1d20 * @craftingmod' }), {
      mode: 'simple',
      modifierContext,
    });
    assert.ok(!tick(result, 'hasRollFormula'), 'no formula tick');
    for (const id of [
      'noRollFormula',
      'retiredPlaceholderBreaksFormula',
      'modifiersInertNoFormula',
    ]) {
      assert.equal(issue(result, id), undefined, `${id} is not raised`);
    }
    assert.deepEqual(ids(result.issues), []);
  });

  it('still reports the formula of a summed check (the negative control)', () => {
    const result = evaluateCheckReadiness({ rollFormula: '' }, { mode: 'simple' });
    assert.deepEqual(ids(result.issues), ['noRollFormula']);
  });
});

describe('count readiness raises each id with its copy, section and severity', () => {
  it('countPoolInvalid, for a blank or dice-bearing base', () => {
    for (const base of ['', '2d4', '@skills.smith.rank +']) {
      const result = evaluateCheckReadiness(check({ base }), { mode: 'simple' });
      assert.deepEqual(described(result, 'countPoolInvalid', 'countPoolReadable'), {
        severity: 'critical',
        section: 'roll',
        tick: tickLabel('countPoolReadable'),
        satisfied: false,
        sentence: say('countPoolInvalid'),
      });
    }
    const clean = evaluateCheckReadiness(check({ base: '@skills.smith.rank + 2' }), { mode: 'simple' });
    assert.equal(tick(clean, 'countPoolReadable').satisfied, true);
  });

  it('countThresholdInvalid', () => {
    const result = evaluateCheckReadiness(check({ threshold: '1d4 + 6' }), { mode: 'simple' });
    assert.deepEqual(described(result, 'countThresholdInvalid', 'countThresholdReadable'), {
      severity: 'critical',
      section: 'roll',
      tick: tickLabel('countThresholdReadable'),
      satisfied: false,
      sentence: say('countThresholdInvalid'),
    });
  });

  it('countFaceBeyondDie names the rule, the face, the die and what follows', () => {
    const sentenceFor = (pool, direction) => {
      const result = evaluateCheckReadiness(
        { rollFormula: '', evaluation: count(pool, direction) },
        { mode: 'simple' }
      );
      return described(result, 'countFaceBeyondDie', 'countFacesOnDie');
    };
    assert.deepEqual(sentenceFor({ explode: from(12) }), {
      severity: 'warning',
      section: 'roll',
      tick: tickLabel('countFacesOnDie'),
      satisfied: false,
      sentence: say('countFaceBeyondDie', {
        die: 10,
        effect: phrase('FaceEffectNeverExplodes'),
        face: 12,
        kind: phrase('FaceKindExplode'),
      }),
    });
    assert.equal(
      sentenceFor({ cancel: from(12) }).sentence,
      say('countFaceBeyondDie', {
        die: 10,
        effect: phrase('FaceEffectEveryFaceCancels'),
        face: 12,
        kind: phrase('FaceKindCancel'),
      })
    );
    assert.equal(
      sentenceFor({ cancel: from(12) }, 'under').sentence,
      say('countFaceBeyondDie', {
        die: 10,
        effect: phrase('FaceEffectNoFaceCancels'),
        face: 12,
        kind: phrase('FaceKindCancel'),
      })
    );
    const onDie = evaluateCheckReadiness(check({ explode: from(9) }), { mode: 'simple' });
    assert.equal(tick(onDie, 'countFacesOnDie').satisfied, true);
  });

  it('localizes the face rule’s kind and effect through the Studio’s text', () => {
    const resolved = checkIssueSentence(
      'countFaceBeyondDie',
      { kind: 'explode', face: 12, die: 10, effect: 'neverExplodes' },
      (key, fallback, data) => (key.endsWith('FaceKindExplode') ? 'EXPLODE' : text(key, fallback, data))
    );
    assert.equal(
      resolved,
      say('countFaceBeyondDie', {
        die: 10,
        effect: phrase('FaceEffectNeverExplodes'),
        face: 12,
        kind: 'EXPLODE',
      })
    );
  });

  it('countExplodeUnbounded, which a once-exploding die never raises', () => {
    const result = evaluateCheckReadiness(check({ explode: from(1) }), { mode: 'simple' });
    assert.deepEqual(described(result, 'countExplodeUnbounded', 'countExplosionStops'), {
      severity: 'critical',
      section: 'roll',
      tick: tickLabel('countExplosionStops'),
      satisfied: false,
      sentence: say('countExplodeUnbounded'),
    });
    const once = evaluateCheckReadiness(check({ explode: from(1, true) }), { mode: 'simple' });
    assert.equal(issue(once, 'countExplodeUnbounded'), undefined);
  });

  it('countTierWithoutSuccesses, for crafting recipe tiers only', () => {
    const result = evaluateCheckReadiness(FAULTS, { mode: 'simple', activity: 'crafting' });
    assert.deepEqual(described(result, 'countTierWithoutSuccesses', 'countTiersSetSuccesses'), {
      severity: 'critical',
      section: 'roll',
      tick: tickLabel('countTiersSetSuccesses'),
      satisfied: false,
      sentence: say('countTierWithoutSuccesses', { names: 'Unset Work', required: 2 }),
    });
    const salvage = evaluateCheckReadiness(FAULTS, { mode: 'simple', activity: 'salvage' });
    assert.equal(issue(salvage, 'countTierWithoutSuccesses'), undefined);
  });

  it('countRequiredExceedsMaxPool, the ceiling being the base plus the additional-dice max', () => {
    const result = evaluateCheckReadiness(FAULTS, { mode: 'simple', activity: 'crafting' });
    assert.deepEqual(
      described(result, 'countRequiredExceedsMaxPool', 'countRequiredWithinMaxPool'),
      {
        severity: 'critical',
        section: 'roll',
        tick: tickLabel('countRequiredWithinMaxPool'),
        satisfied: false,
        sentence: say('countRequiredExceedsMaxPool', { ceiling: 3, names: 'Impossible Work' }),
      }
    );
    assert.deepEqual(
      described(result, 'countRequiredExceedsBasePool', 'countRequiredWithinBasePool'),
      {
        severity: 'warning',
        section: 'roll',
        tick: tickLabel('countRequiredWithinBasePool'),
        satisfied: false,
        sentence: say('countRequiredExceedsBasePool', { base: 2, names: 'Arcane Work' }),
      }
    );
    const fits = evaluateCheckReadiness(check({ base: '4.5', required: 4 }), { mode: 'simple' });
    assert.equal(tick(fits, 'countRequiredWithinMaxPool').satisfied, true, 'a 4.5 base rolls 4');
    const over = evaluateCheckReadiness(check({ base: '3.9', required: 4 }), { mode: 'simple' });
    assert.ok(issue(over, 'countRequiredExceedsMaxPool'), 'a 3.9 base rounds down to 3');
  });

  it('keeps the ceiling at the base while additional dice are off, whatever max they retain', () => {
    const off = (max) => ({
      ...FAULTS,
      evaluation: count({
        ...FAULTS.evaluation.pool,
        additionalDice: { ...FAULTS.evaluation.pool.additionalDice, enabled: false, max },
      }),
    });
    for (const max of [1, 5]) {
      const result = evaluateCheckReadiness(off(max), { mode: 'simple', activity: 'crafting' });
      const entry = issue(result, 'countRequiredExceedsMaxPool');
      assert.deepEqual(entry.data, { names: 'Arcane Work, Impossible Work', ceiling: 2 }, `max ${max}`);
      assert.equal(issue(result, 'countRequiredExceedsBasePool'), undefined, `max ${max}`);
    }
  });

  it('floors a literal base as the runtime does: float noise, the one-die minimum, no negative dice', () => {
    const raises = (pool) => issue(evaluateCheckReadiness(check(pool), { mode: 'simple' }), 'countRequiredExceedsMaxPool');
    assert.ok(!raises({ base: '0', required: 1, zeroPoolFails: false }), 'a pool that cannot empty rolls one die');
    for (const base of ['0.7 + 0.2 + 0.1', '0.3 + 0.3 + 0.3 + 0.1']) {
      assert.ok(!raises({ base, required: 1 }), `${base} rolls one die, not none`);
    }
    const negative = raises({ base: '-2', required: 1 });
    assert.ok(negative, 'a pool below zero cannot meet one success');
    const [{ data }] = localizedIn(checkIssueSentence(negative.id, negative.data, text));
    assert.ok(data.ceiling >= 0, `no negative dice: ${JSON.stringify(data)}`);
  });

  it('countPoolTooLarge, for a literal base above the dice Foundry rolls at once', () => {
    const result = evaluateCheckReadiness(check({ base: '1000', required: 1 }), { mode: 'progressive' });
    assert.deepEqual(described(result, 'countPoolTooLarge'), {
      severity: 'critical',
      section: 'roll',
      tick: null,
      satisfied: null,
      sentence: say('countPoolTooLarge', { max: 999 }),
    });
    assert.ok(!issue(result, 'countRequiredExceedsMaxPool'), 'no ceiling row for a pool that cannot roll');
    for (const base of ['999', '@skills.smith.rank * 1000']) {
      const fits = evaluateCheckReadiness(check({ base, required: 1 }), { mode: 'simple' });
      assert.ok(!issue(fits, 'countPoolTooLarge'), `${base} raises nothing`);
    }
  });

  it('countRequiredExceedsBasePool, reachable once a ceiling rises above the base', () => {
    const requirements = [
      { defaultRecord: true, required: 2 },
      { name: 'Arcane Work', required: 3 },
      { name: 'Impossible Work', required: 4 },
    ];
    assert.deepEqual(countCeilingIssues({ base: 2, ceiling: 3, requirements }), {
      overMax: { names: 'Impossible Work' },
      overBase: { names: 'Arcane Work' },
    });
    assert.deepEqual(countCeilingIssues({ base: 2, ceiling: 2, requirements }), {
      overMax: { names: 'Arcane Work, Impossible Work' },
      overBase: { names: '' },
    });
    assert.deepEqual(countCeilingIssues({ base: 1, ceiling: 2, requirements }).overBase, {
      names: '',
      defaultRecord: true,
    });
    assert.equal(
      checkIssueSentence('countRequiredExceedsBasePool', { names: 'Arcane Work', base: 2 }, text),
      say('countRequiredExceedsBasePool', { base: 2, names: 'Arcane Work' })
    );
  });

  it('names the default record in the reader’s language, before the tiers', () => {
    const draft = check({ base: '1', required: 2 }, { tiers: [{ id: 'arcane', name: 'Arcane Work', successes: 3 }] });
    const entry = issue(evaluateCheckReadiness(draft, { mode: 'simple', activity: 'crafting' }), 'countRequiredExceedsMaxPool');
    const german = (key, fallback, data) =>
      key.endsWith('PreviewAs.DefaultRecord') ? 'Standard' : text(key, fallback, data);
    const named = (record) => localizedIn(checkIssueSentence(entry.id, entry.data, record))[0].data.names;
    assert.equal(named(text), `${localized('FABRICATE.Admin.Manager.Checks.PreviewAs.DefaultRecord')}, Arcane Work`);
    assert.equal(named(german), 'Standard, Arcane Work');
  });

  it('raises no ceiling for a base that reads the character, and ticks why', () => {
    const result = evaluateCheckReadiness(check({ base: '@skills.smith.rank', required: 20 }), {
      mode: 'simple',
    });
    assert.equal(tick(result, 'countPoolCharacterDependent').satisfied, true);
    assert.equal(text(checkTickCopy('countPoolCharacterDependent').key), tickLabel('countPoolCharacterDependent'));
    assert.deepEqual(ids(result.issues), []);
  });

  it('grades no required count for fixed ranges or a progressive check', () => {
    for (const [mode, extra] of [
      ['progressive', {}],
      ['routed', { type: 'fixed', fixedOutcomes: [{ id: 'a', name: 'All', start: 0, end: 9, success: true }] }],
    ]) {
      const result = evaluateCheckReadiness({ ...FAULTS, ...extra }, { mode, activity: 'crafting' });
      assert.deepEqual(ids(result.issues), [], `${mode} raises no required-count row`);
    }
  });
});

describe('every count issue carries a title over its sentence', () => {
  it('titles each id, the prototype’s own where it draws one', () => {
    const titles = [
      'countPoolInvalid',
      'countThresholdInvalid',
      'countFaceBeyondDie',
      'countExplodeUnbounded',
      'countTierWithoutSuccesses',
      'countRequiredExceedsMaxPool',
      'countRequiredExceedsBasePool',
      'countPoolTooLarge',
      'countPathUnresolvedForPreview',
      'countValueNotNumericForPreview',
    ];
    for (const id of titles) {
      const data = { names: 'Arcane Work', actor: 'Vosk', path: '@x', ceiling: 2, base: 2, max: 999 };
      const words = checkIssueText(id, data, text);
      assert.equal(words.title, titleOf(id), `${id} is titled`);
      assert.equal(words.detail, checkIssueSentence(id, data, text), `${id} keeps its sentence as detail`);
    }
  });
});

describe('the count transient warnings name the Preview-as actor and nothing counts them', () => {
  const pooled = check({ base: '@skills.smith.rank + 2', threshold: '@abilities.int.value' });

  it('countPathUnresolvedForPreview names every path the actor lacks', () => {
    const vosk = { name: 'Vosk', rollData: { skills: {} } };
    const result = evaluateCheckReadiness(pooled, { mode: 'simple', previewActor: vosk });
    assert.deepEqual(described(result, 'countPathUnresolvedForPreview'), {
      severity: 'warning',
      section: 'roll',
      tick: null,
      satisfied: null,
      sentence: say('countPathUnresolvedForPreview', {
        actor: 'Vosk',
        input: 'base',
        path: '@skills.smith.rank, @abilities.int.value',
      }),
    });
    assert.deepEqual(ids(result.issues), [], 'never in the counted issues');
  });

  it('countValueNotNumericForPreview', () => {
    const wren = {
      name: 'Wren',
      rollData: { skills: { smith: { rank: 'high' } }, abilities: { int: { value: 3 } } },
    };
    const result = evaluateCheckReadiness(pooled, { mode: 'simple', previewActor: wren });
    assert.deepEqual(described(result, 'countValueNotNumericForPreview'), {
      severity: 'warning',
      section: 'roll',
      tick: null,
      satisfied: null,
      sentence: say('countValueNotNumericForPreview', { actor: 'Wren', input: 'base' }),
    });
  });

  it('is raised only for a chosen actor who cannot read a pool without a fault of its own', () => {
    assert.deepEqual(ids(evaluateCheckReadiness(pooled, { mode: 'simple' }).transient), []);
    const idrin = {
      name: 'Idrin',
      rollData: { skills: { smith: { rank: 4 } }, abilities: { int: { value: 3 } } },
    };
    assert.deepEqual(ids(evaluateCheckReadiness(pooled, { mode: 'simple', previewActor: idrin }).transient), []);
    const broken = check({ base: '@skills.smith.rank + 1d4' });
    const vosk = { name: 'Vosk', rollData: {} };
    assert.deepEqual(ids(evaluateCheckReadiness(broken, { mode: 'simple', previewActor: vosk }).transient), []);
  });
});

// ── the count ids' controls, and the three new rules ─────────────────────────────

describe('every count id names the control that clears it', () => {
  it('maps each registered count id, by kind or input where it has two', () => {
    const counted = CHECK_READINESS_ISSUE_IDS.filter((id) => id.startsWith('count'));
    assert.deepEqual(
      counted.filter((id) => !CHECK_ISSUE_CONTROLS[id]),
      [],
      'a count id with no control stays route-only once its control exists'
    );
    const control = (id, data) => issueControl({ id, data });
    assert.equal(control('countPoolInvalid'), 'checks-count-base');
    assert.equal(control('countPoolTooLarge'), 'checks-count-base');
    assert.equal(control('countThresholdInvalid'), 'checks-count-threshold');
    assert.equal(control('countExplodeUnbounded'), 'checks-count-explode');
    assert.equal(control('countFaceBeyondDie', { kind: 'explode' }), 'checks-count-explode-face');
    assert.equal(control('countFaceBeyondDie', { kind: 'cancel' }), 'checks-count-cancel-face');
    assert.equal(control('countFaceMissing', { kind: 'cancel' }), 'checks-count-cancel-face');
    assert.equal(control('countTierWithoutSuccesses'), 'checks-count-tier-successes');
    assert.equal(control('countRequiredExceedsMaxPool'), 'checks-count-required');
    assert.equal(control('countRequiredExceedsBasePool'), 'checks-count-required');
    assert.equal(control('countPathUnresolvedForPreview', { input: 'threshold' }), 'checks-count-threshold');
    assert.equal(control('countValueNotNumericForPreview', { input: 'base' }), 'checks-count-base');
    assert.equal(control('countTriggerGroupUnreachable'), 'checks-triggers');
    assert.equal(control('freeTextCountingFormula'), 'checks-roll-formula');
    assert.equal(control('unnamedOutcome'), undefined, 'an Outcomes tier stays route-only');
  });

  it('names the field a Preview-as actor cannot read', () => {
    const vosk = { name: 'Vosk', rollData: {} };
    const read = (pool) =>
      evaluateCheckReadiness(check(pool), { mode: 'simple', previewActor: vosk }).transient[0];
    assert.equal(issueControl(read({ base: '@skills.smith.rank' })), 'checks-count-base');
    assert.equal(issueControl(read({ threshold: '@abilities.int.value' })), 'checks-count-threshold');
  });
});

describe('countTierWithoutSuccesses blocks, and only with a tier present', () => {
  it('is critical with one null tier and silent with none', () => {
    const tiers = [{ id: 'unset', name: 'Unset Work', successes: null }];
    const routed = (list) => ({
      ...check({ required: 1 }),
      type: 'relative',
      relativeOutcomes: [{ id: 'a', name: 'Pass', success: true, dc: 0 }],
      tiers: list,
    });
    const one = evaluateCheckReadiness(routed(tiers), { mode: 'routed', activity: 'crafting' });
    assert.equal(issue(one, 'countTierWithoutSuccesses').severity, 'critical');
    const none = evaluateCheckReadiness(routed([]), { mode: 'routed', activity: 'crafting' });
    assert.equal(issue(none, 'countTierWithoutSuccesses'), undefined);
    assert.equal(tick(none, 'countTiersSetSuccesses'), undefined, 'no tick without a tier');
  });
});

describe('countFaceMissing blocks a from face with no value', () => {
  const missing = { enabled: true, faces: { kind: 'from', value: null } };

  it('is critical, names the rule and reads the approved sentence', () => {
    const explode = evaluateCheckReadiness(check({ explode: missing }), { mode: 'simple' });
    assert.deepEqual(described(explode, 'countFaceMissing', 'countFacesSet'), {
      severity: 'critical',
      section: 'roll',
      tick: tickLabel('countFacesSet'),
      satisfied: false,
      sentence: say('countFaceMissing', { kind: phrase('FaceKindExplode') }),
    });
    assert.deepEqual(issue(explode, 'countFaceMissing').data, { kind: 'explode' });
    const cancel = evaluateCheckReadiness(check({ cancel: missing }), { mode: 'simple' });
    assert.equal(
      described(cancel, 'countFaceMissing').sentence,
      say('countFaceMissing', { kind: phrase('FaceKindCancel') })
    );
  });

  it('raises one issue per missing face under one countFacesSet tick', () => {
    const both = evaluateCheckReadiness(check({ explode: missing, cancel: missing }), { mode: 'simple' });
    const raised = both.issues.filter((entry) => entry.id === 'countFaceMissing');
    assert.deepEqual(
      raised.map((entry) => [entry.severity, entry.data]),
      [
        ['critical', { kind: 'explode' }],
        ['critical', { kind: 'cancel' }],
      ]
    );
    assert.deepEqual(
      both.checks.filter((entry) => entry.id === 'countFacesSet'),
      [{ id: 'countFacesSet', satisfied: false }]
    );
  });

  it('is silent for a set face, an extreme face or a rule switched off', () => {
    for (const rule of [
      from(9),
      { enabled: true, faces: { kind: 'best', value: null } },
      { ...missing, enabled: false },
    ]) {
      const result = evaluateCheckReadiness(check({ explode: rule }), { mode: 'simple' });
      assert.equal(issue(result, 'countFaceMissing'), undefined, JSON.stringify(rule));
    }
    const set = evaluateCheckReadiness(check({ explode: from(9) }), { mode: 'simple' });
    assert.equal(tick(set, 'countFacesSet').satisfied, true);
    const extreme = evaluateCheckReadiness(check({}), { mode: 'simple' });
    assert.equal(tick(extreme, 'countFacesSet'), undefined, 'no tick without a from face');
  });
});

// ── the additional-dice rows ──────────────────────────────────────────────────────

const PATH = 'system.resources.momentum.value';
const extra = (additionalDice, pool = {}) =>
  check({ ...pool, additionalDice: { enabled: true, source: 'path', path: PATH, max: 1, ...additionalDice } });
const macros = (readMacroUuid, spendMacroUuid) =>
  extra({ source: 'macro', path: '', readMacroUuid, spendMacroUuid });

/** `fromUuidSync` as core answers it, restored after the test; `calls` records each lookup. */
function stubFromUuidSync(t, answers) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'fromUuidSync');
  const calls = [];
  const value = (uuid, options) => {
    calls.push([uuid, options]);
    const answer = answers[uuid];
    if (answer instanceof Error) throw answer;
    return answer === undefined ? null : answer;
  };
  Object.defineProperty(globalThis, 'fromUuidSync', { value, configurable: true, writable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'fromUuidSync', previous);
    else delete globalThis.fromUuidSync;
  });
  return calls;
}

describe('countAdditionalDiceSourceMissing blocks additional dice with nothing to pay for them', () => {
  it('is critical, ticks, and reads its title over its sentence', () => {
    const result = evaluateCheckReadiness(extra({ path: '  ' }), { mode: 'simple' });
    assert.deepEqual(described(result, 'countAdditionalDiceSourceMissing', 'countAdditionalDiceSourceSet'), {
      severity: 'critical',
      section: 'roll',
      tick: tickLabel('countAdditionalDiceSourceSet'),
      satisfied: false,
      sentence: say('countAdditionalDiceSourceMissing', { input: 'path' }),
    });
    assert.equal(
      checkIssueText('countAdditionalDiceSourceMissing', { input: 'path' }, text).title,
      titleOf('countAdditionalDiceSourceMissing')
    );
    assert.equal(issueControl(issue(result, 'countAdditionalDiceSourceMissing')), 'checks-additional-dice-path');
  });

  it('names the first missing macro, read before spend', (t) => {
    stubFromUuidSync(t, { 'Macro.read': { documentName: 'Macro', type: 'script' } });
    const control = (draft) =>
      issueControl(issue(evaluateCheckReadiness(draft, { mode: 'simple' }), 'countAdditionalDiceSourceMissing'));
    assert.equal(control(macros('', '')), 'checks-additional-dice-read-macro');
    assert.equal(control(macros('', 'Macro.read')), 'checks-additional-dice-read-macro');
    assert.equal(control(macros('Macro.read', ' ')), 'checks-additional-dice-spend-macro');
  });

  it('is satisfied by a path, or by both macros, whichever source pays', (t) => {
    stubFromUuidSync(t, { 'Macro.read': { documentName: 'Macro', type: 'script' } });
    for (const draft of [extra({}), macros('Macro.read', 'Macro.read'), extra({ readMacroUuid: '' })]) {
      const result = evaluateCheckReadiness(draft, { mode: 'simple' });
      assert.equal(issue(result, 'countAdditionalDiceSourceMissing'), undefined);
      assert.equal(tick(result, 'countAdditionalDiceSourceSet').satisfied, true);
    }
  });
});

describe('countAdditionalDicePathInvalid blocks a value that is not a stored path', () => {
  it('flags an expression, a roll-data reference, a list entry or an all-digit segment', () => {
    for (const path of [
      '@resources.momentum.value',
      'system.resources.momentum.value + 1',
      'system.items[0].value',
      'system.items.0.value',
      'system resources',
      'system..value',
      'system.items.12',
      'flags.my-module.0',
    ]) {
      const result = evaluateCheckReadiness(extra({ path }), { mode: 'simple' });
      assert.deepEqual(
        described(result, 'countAdditionalDicePathInvalid', 'countAdditionalDicePathStored'),
        {
          severity: 'critical',
          section: 'roll',
          tick: tickLabel('countAdditionalDicePathStored'),
          satisfied: false,
          sentence: say('countAdditionalDicePathInvalid'),
        },
        path
      );
      assert.equal(issueControl(issue(result, 'countAdditionalDicePathInvalid')), 'checks-additional-dice-path');
    }
  });

  it('passes a dotted path of keys, a module flag scope included, trimmed', () => {
    for (const path of [
      PATH,
      ` ${PATH} `,
      'system.attributes.ki_2.value',
      'flags.my-module',
      'flags.my-module.momentum',
      'flags.5e-helper.points',
    ]) {
      const result = evaluateCheckReadiness(extra({ path }), { mode: 'simple' });
      assert.equal(issue(result, 'countAdditionalDicePathInvalid'), undefined, path);
      assert.equal(tick(result, 'countAdditionalDicePathStored').satisfied, true, path);
    }
  });

  it('leaves a blank path to the source row', () => {
    const result = evaluateCheckReadiness(extra({ path: '' }), { mode: 'simple' });
    assert.equal(issue(result, 'countAdditionalDicePathInvalid'), undefined);
    assert.equal(tick(result, 'countAdditionalDicePathStored'), undefined);
  });
});

describe('countAdditionalDiceMacroInvalid reads each linked macro synchronously', () => {
  const INDEX_ENTRY = {
    _id: 'idx',
    uuid: 'Compendium.world.macros.Macro.idx',
    pack: 'world.macros',
    name: 'Spend momentum',
    img: 'icons/svg/dice-target.svg',
    sort: 0,
    folder: null,
  };
  const ANSWERS = {
    'Macro.script': { documentName: 'Macro', type: 'script', name: 'Momentum' },
    'Macro.chat': { documentName: 'Macro', type: 'chat', name: 'Say' },
    'Actor.vosk': { documentName: 'Actor', type: 'character', name: 'Vosk' },
    'Item.script': { documentName: 'Item', type: 'script', name: 'A system item type' },
    'JournalEntry.notes': { documentName: 'JournalEntry', name: 'Notes' },
    'Compendium.world.macros.Macro.idx': INDEX_ENTRY,
    'Macro.throws': new Error('malformed'),
  };

  it('flags a missing uuid, a loaded non-Macro document and a non-script macro', (t) => {
    const calls = stubFromUuidSync(t, ANSWERS);
    for (const uuid of ['Macro.gone', 'Actor.vosk', 'Item.script', 'JournalEntry.notes', 'Macro.chat']) {
      const result = evaluateCheckReadiness(macros(uuid, 'Macro.script'), { mode: 'simple' });
      assert.deepEqual(
        described(result, 'countAdditionalDiceMacroInvalid', 'countAdditionalDiceMacrosScript'),
        {
          severity: 'critical',
          section: 'roll',
          tick: tickLabel('countAdditionalDiceMacrosScript'),
          satisfied: false,
          sentence: say('countAdditionalDiceMacroInvalid', { kind: phrase('MacroKindRead') }),
        },
        uuid
      );
      assert.equal(issueControl(issue(result, 'countAdditionalDiceMacroInvalid')), 'checks-additional-dice-read-macro');
    }
    assert.ok(calls.length > 0 && calls.every(([, options]) => options?.strict === false), 'non-strict');
    const spend = evaluateCheckReadiness(macros('Macro.script', 'Macro.chat'), { mode: 'simple' });
    const entry = issue(spend, 'countAdditionalDiceMacroInvalid');
    assert.equal(issueControl(entry), 'checks-additional-dice-spend-macro');
    assert.equal(
      checkIssueSentence(entry.id, entry.data, text),
      say('countAdditionalDiceMacroInvalid', { kind: phrase('MacroKindSpend') })
    );
    const both = evaluateCheckReadiness(macros('Macro.chat', 'Actor.vosk'), { mode: 'simple' });
    assert.deepEqual(
      both.issues.filter((row) => row.id === 'countAdditionalDiceMacroInvalid').map((row) => row.data),
      [{ kind: 'read' }, { kind: 'spend' }]
    );
  });

  it('raises nothing for a script macro, a compendium index entry or a lookup that throws', (t) => {
    stubFromUuidSync(t, ANSWERS);
    for (const uuid of ['Macro.script', 'Compendium.world.macros.Macro.idx', 'Macro.throws']) {
      const result = evaluateCheckReadiness(macros(uuid, uuid), { mode: 'simple' });
      assert.equal(issue(result, 'countAdditionalDiceMacroInvalid'), undefined, uuid);
      assert.equal(tick(result, 'countAdditionalDiceMacrosScript').satisfied, true, uuid);
    }
  });

  it('localizes which macro through the Studio’s text', () => {
    const spendWord = (key, fallback, data) =>
      key.endsWith('MacroKindSpend') ? 'SPEND' : text(key, fallback, data);
    const resolved = checkIssueSentence('countAdditionalDiceMacroInvalid', { kind: 'spend' }, spendWord);
    assert.equal(resolved, say('countAdditionalDiceMacroInvalid', { kind: 'SPEND' }));
  });
});

describe('the additional-dice rows stay silent while additional dice cannot apply', () => {
  const ROW_IDS = new Set([
    'countAdditionalDiceSourceMissing',
    'countAdditionalDicePathInvalid',
    'countAdditionalDiceMacroInvalid',
    'countAdditionalDicePathUnresolvedForPreview',
  ]);
  const raised = (result) => [...ids(result.issues), ...ids(result.transient)].filter((id) => ROW_IDS.has(id));
  const vosk = { name: 'Vosk', rollData: {}, readStored: () => ({ value: undefined, overridden: false }) };

  it('raises no row and no tick with the toggle off', (t) => {
    stubFromUuidSync(t, {});
    for (const additionalDice of [
      { enabled: false, path: '' },
      { enabled: false, path: '@momentum' },
      { enabled: false, path: PATH },
      { enabled: false, source: 'macro', readMacroUuid: 'Macro.gone', spendMacroUuid: '' },
    ]) {
      const result = evaluateCheckReadiness(extra(additionalDice), { mode: 'simple', previewActor: vosk });
      assert.deepEqual(raised(result), [], JSON.stringify(additionalDice));
      assert.ok(result.checks.every((row) => !row.id.startsWith('countAdditionalDice')));
    }
  });

  it('raises no row on a summing check', (t) => {
    stubFromUuidSync(t, {});
    for (const additionalDice of [
      { enabled: true, source: 'path', path: '' },
      { enabled: true, source: 'macro', readMacroUuid: 'Macro.gone' },
    ]) {
      const summing = { rollFormula: '1d20', evaluation: { product: 'sum', pool: { additionalDice } } };
      const result = evaluateCheckReadiness(summing, { mode: 'simple', previewActor: vosk });
      assert.deepEqual(raised(result), [], JSON.stringify(additionalDice));
    }
  });
});

describe('countAdditionalDicePathUnresolvedForPreview names the Preview-as actor, and nothing counts it', () => {
  const actor = (value, overridden = false) => ({
    name: 'Vosk',
    rollData: {},
    readStored: (path) => (path === PATH ? { value, overridden } : { value: undefined, overridden: false }),
  });
  const read = (previewActor, draft = extra({})) => evaluateCheckReadiness(draft, { mode: 'simple', previewActor });

  it('warns when the stored value is not a finite number', () => {
    for (const value of [undefined, '3', NaN, null]) {
      const result = read(actor(value));
      assert.deepEqual(
        described(result, 'countAdditionalDicePathUnresolvedForPreview', null),
        {
          severity: 'warning',
          section: 'roll',
          tick: null,
          satisfied: null,
          sentence: say('countAdditionalDicePathUnresolvedForPreview', { actor: 'Vosk', path: PATH }),
        },
        String(value)
      );
      assert.deepEqual(ids(result.issues), [], 'never in the counted issues');
      assert.equal(issueControl(result.transient[0]), 'checks-additional-dice-path');
    }
  });

  it('warns when an active effect overrides the stored value', () => {
    const result = read(actor(2, true));
    assert.equal(
      described(result, 'countAdditionalDicePathUnresolvedForPreview', null).sentence,
      say('countAdditionalDicePathOverriddenForPreview', {
        actor: 'Vosk',
        overridden: true,
        path: PATH,
      })
    );
  });

  it('is silent for a stored number, with no actor, or for a path no row lets it read', () => {
    assert.deepEqual(ids(read(actor(2)).transient), []);
    assert.deepEqual(ids(read(actor(0)).transient), []);
    assert.deepEqual(ids(read(null).transient), []);
    assert.deepEqual(ids(read(actor(undefined), extra({ path: '@momentum' })).transient), []);
    assert.deepEqual(ids(read(actor(undefined), extra({ path: '' })).transient), []);
  });

  it('titles each additional-dice row', () => {
    const titles = [
      'countAdditionalDiceSourceMissing',
      'countAdditionalDicePathInvalid',
      'countAdditionalDiceMacroInvalid',
      'countAdditionalDicePathUnresolvedForPreview',
    ];
    for (const id of titles) {
      assert.equal(checkIssueText(id, { actor: 'Vosk', path: PATH, kind: 'read' }, text).title, titleOf(id), id);
    }
  });
});
