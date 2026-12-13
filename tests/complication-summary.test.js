/**
 * `src/ui/model/complicationSummary.js` — the one localized trigger sentence that describes a component complication.
 */

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import {
  COMPLICATION_SUMMARY_STRINGS,
  complicationSummary,
} from '../src/ui/model/complicationSummary.js';
import { authoredComplications } from '../src/utils/componentComplications.js';

import { installKeyedI18n, mentions, rendered } from './helpers/localizedCopy.js';

const SUMMARY = 'FABRICATE.Admin.Manager.Component.Complications.Summary.';
let restoreI18n;
before(() => {
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => restoreI18n());

/** The translator the product injects: the keyed template, its `{slot}`s left for the builder. */
const keyed = (key) => game.i18n.localize(key);
/** The summary over the keyed translator. */
const summarize = (authored, options = {}) =>
  complicationSummary(authored, { translate: keyed, ...options });
/** The keyed text a summary string renders, its `{slot}`s filled from `data`. */
const copy = (name, data = {}) => rendered(`${SUMMARY}${name}`, data);
const sentence = (clauses) => copy('Sentence', { clauses });
const rollClause = (expr, operator, value) => copy('RollCondition', { expr, operator, value });

let minted = 0;

/**
 * One complication in its NORMALIZED shape — the shape this builder documents as its input — rather
 * than a hand-written literal.
 */
function complication(overrides = {}) {
  const { complications } = authoredComplications([overrides], () => `cx${++minted}`);
  return complications[0];
}

/**
 * A translator that returns a DISTINGUISHABLE template for the named clauses and the keyed template
 * for the rest, so an assertion cannot be satisfied by the template of some other clause.
 */
function tagged(overrides = {}) {
  const byKey = new Map(
    Object.entries(overrides).map(([name, template]) => [
      COMPLICATION_SUMMARY_STRINGS[name][0],
      template,
    ])
  );
  return (key) => byKey.get(key) ?? keyed(key);
}

describe('complicationSummary: the clauses, and the conjunction that joins them', () => {
  it('renders the prototype clause order: missed, partial, awarded, trigger, roll', () => {
    const summary = summarize(
      complication({
        // Deliberately authored out of order: the ORDER is the builder's, not the record's.
        when: { checkTrigger: 'trig-1', stageAwarded: true, stagePartial: true, stageMissed: true },
        rollCondition: { enabled: true, expr: '1d20', cmp: 'eq', value: '1' },
      }),
      { triggerName: '' }
    );

    assert.equal(
      summary,
      sentence(
        [
          copy('StageMissed'),
          copy('StagePartial'),
          copy('StageAwarded'),
          copy('CheckTrigger'),
          rollClause('1d20', '=', '1'),
        ].join(copy('JoinAny'))
      )
    );
  });

  it('joins with AND for `match: "all"` and with OR for `match: "any"`', () => {
    const clauses = { when: { stageMissed: true, stageAwarded: true } };
    const all = summarize(complication({ ...clauses, match: 'all' }));
    const any = summarize(complication({ ...clauses, match: 'any' }));

    assert.equal(all, sentence([copy('StageMissed'), copy('StageAwarded')].join(copy('JoinAll'))));
    assert.equal(any, sentence([copy('StageMissed'), copy('StageAwarded')].join(copy('JoinAny'))));
    assert.notEqual(all, any, 'ignoring `match` describes an all-clauses complication as any');
  });

  it('joins with OR for a complication whose `match` the normalizer defaulted', () => {
    // `any` IS the default, so the ANY case is the one a wrong-by-default reading gets
    // right. Pinned separately from the explicit `any` above so the two cannot be conflated.
    const defaulted = complication({
      match: 'constructor',
      when: { stageMissed: true, stageAwarded: true },
    });
    assert.equal(defaulted.match, 'any', 'the normalizer clamps an unknown mode');
    assert.equal(
      summarize(defaulted),
      sentence([copy('StageMissed'), copy('StageAwarded')].join(copy('JoinAny')))
    );
  });

  it('joins a single clause with nothing at all', () => {
    for (const match of ['any', 'all']) {
      assert.equal(
        summarize(complication({ match, when: { stageAwarded: true } })),
        sentence(copy('StageAwarded')),
        `a lone clause takes no conjunction under match=${match}`
      );
    }
  });
});

describe('complicationSummary: the check-trigger clause', () => {
  it('NAMES the trigger when the caller resolved a name for it', () => {
    assert.equal(
      summarize(complication({ when: { checkTrigger: 'trig-1' } }), {
        triggerName: 'Natural 1',
      }),
      sentence(copy('CheckTriggerNamed', { name: 'Natural 1' }))
    );
  });

  it('falls back to the unnamed clause when the id resolves to nothing', () => {
    // A trigger the GM deleted still has its id on the complication; the row cannot name
    // it, and "a check trigger fires" is the honest sentence for that.
    const authored = complication({ when: { checkTrigger: 'trig-gone' } });
    assert.equal(summarize(authored), sentence(copy('CheckTrigger')));
    assert.equal(summarize(authored, { triggerName: '' }), sentence(copy('CheckTrigger')));
    assert.notEqual(
      summarize(authored, { triggerName: 'Natural 1' }),
      summarize(authored),
      'the named and unnamed forms must differ, or the named clause is dead'
    );
  });

  it('renders no trigger clause at all for a complication that names none', () => {
    const summary = summarize(complication({ when: { stageAwarded: true, checkTrigger: '   ' } }), {
      triggerName: 'Natural 1',
    });
    assert.equal(summary, sentence(copy('StageAwarded')));
    assert.equal(
      mentions(summary, `${SUMMARY}CheckTriggerNamed`) ||
        mentions(summary, `${SUMMARY}CheckTrigger`),
      false,
      'a name the caller happens to hold cannot invent a clause the record does not carry'
    );
  });
});

describe('complicationSummary: the roll condition', () => {
  it('renders the expression, the operator GLYPH and the comparand', () => {
    assert.equal(
      summarize(
        complication({ rollCondition: { enabled: true, expr: '1d20', cmp: 'gte', value: '15' } })
      ),
      sentence(rollClause('1d20', '≥', '15'))
    );
  });

  it('takes the glyph from the shared prerequisite table, for every numeric comparator', () => {
    const glyphs = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte'].map((cmp) =>
      summarize(complication({ rollCondition: { enabled: true, expr: '1d20', cmp, value: '5' } }))
    );
    assert.deepEqual(
      glyphs,
      ['=', '≠', '>', '≥', '<', '≤'].map((glyph) => sentence(rollClause('1d20', glyph, '5')))
    );
  });

  it('renders an UNKNOWN comparator as its own id rather than as nothing', () => {
    // The normalizer preserves a malformed comparator verbatim precisely so a GM can see and fix it
    // (only the closed vocabularies clamp).
    const authored = complication({
      rollCondition: { enabled: true, expr: '1d20', cmp: 'roughly', value: '15' },
    });
    assert.equal(authored.rollCondition.cmp, 'roughly', 'the normalizer preserved it');
    assert.equal(summarize(authored), sentence(rollClause('1d20', 'roughly', '15')));
  });

  it('renders the prototype `ne` alias through the same glyph as `neq`', () => {
    assert.equal(
      summarize(
        complication({ rollCondition: { enabled: true, expr: '1d20', cmp: 'ne', value: '1' } })
      ),
      sentence(rollClause('1d20', '≠', '1'))
    );
  });

  it('renders nothing for a roll condition that is authored but not enabled', () => {
    assert.equal(
      summarize(
        complication({
          when: { stageAwarded: true },
          rollCondition: { enabled: false, expr: '1d20', cmp: 'eq', value: '1' },
        })
      ),
      sentence(copy('StageAwarded'))
    );
  });
});

describe('complicationSummary: the effects tail', () => {
  it('names the effect roll and the macro, in that order, on one sentence', () => {
    assert.equal(
      summarize(
        complication({
          when: { stageMissed: true },
          effectRoll: { enabled: true, expr: '2d6' },
          macroUuid: 'Macro.shrapnel',
        }),
        { macroName: 'Shrapnel Burst' }
      ),
      copy('SentenceWithEffects', {
        clauses: copy('StageMissed'),
        effects: [
          copy('EffectRoll', { expr: '2d6' }),
          copy('EffectMacro', { name: 'Shrapnel Burst' }),
        ].join(copy('EffectJoin')),
      })
    );
  });

  it('renders the UNNAMED macro tail rather than a uuid the GM recognises nothing in', () => {
    assert.equal(
      summarize(complication({ when: { stageMissed: true }, macroUuid: 'Macro.shrapnel' })),
      copy('SentenceWithEffects', {
        clauses: copy('StageMissed'),
        effects: copy('EffectMacroUnnamed'),
      })
    );
  });

  it('drops the effects half entirely when there is nothing to say', () => {
    assert.equal(
      summarize(complication({ when: { stageMissed: true } })),
      sentence(copy('StageMissed'))
    );
  });

  it('renders no effects for a complication whose effect roll is off', () => {
    assert.equal(
      summarize(
        complication({
          when: { stageMissed: true },
          effectRoll: { enabled: false, expr: '2d6' },
        })
      ),
      sentence(copy('StageMissed'))
    );
  });
});

describe('complicationSummary: a complication that can never fire says so', () => {
  it('returns the NO-TRIGGER sentence, never an empty string', () => {
    // The one string that tells a GM their complication is inert.
    const summary = summarize(complication({}));
    assert.equal(summary, copy('NoTrigger'));
    assert.notEqual(summary, '');
  });

  it('says so even when the complication authors EFFECTS but no trigger', () => {
    assert.equal(
      summarize(
        complication({ effectRoll: { enabled: true, expr: '2d6' }, macroUuid: 'Macro.x' }),
        { macroName: 'Shrapnel Burst' }
      ),
      copy('NoTrigger'),
      'effects without a trigger never happen, so the sentence must not describe them'
    );
  });

  it('says so for a null, undefined or junk complication rather than throwing', () => {
    for (const value of [null, undefined, 'nonsense', 42, []]) {
      assert.equal(summarize(value), copy('NoTrigger'));
    }
  });

  it('reads a stage flag STRICTLY, so a truthy junk value is not a trigger', () => {
    assert.equal(summarize({ when: { stageAwarded: 'yes' }, match: 'any' }), copy('NoTrigger'));
  });
});

describe('complicationSummary: the injected translator', () => {
  it('asks for a TEMPLATE per key and substitutes here, so a missing key degrades intact', () => {
    const asked = [];
    const summary = complicationSummary(
      complication({
        when: { stageMissed: true },
        rollCondition: { enabled: true, expr: '1d20', cmp: 'eq', value: '1' },
        effectRoll: { enabled: true, expr: '2d6' },
      }),
      {
        translate: (key, fallback) => {
          asked.push(key);
          return fallback;
        },
      }
    );

    assert.ok(summary.includes('1d20 = 1'), 'the substitution happened in the module');
    assert.ok(
      asked.every((key) => key.startsWith('FABRICATE.Admin.Manager.Component.Complications.')),
      'every key is a FULL literal, which is what `ui-lang-keys-resolve` can see'
    );
    assert.deepEqual(
      asked.filter((key) => !Object.values(COMPLICATION_SUMMARY_STRINGS).some(([k]) => k === key)),
      [],
      'and every key asked for is one this module declares'
    );
  });

  it('honours a LOCALIZED template, including one that reorders the placeholders', () => {
    const summary = complicationSummary(
      complication({ rollCondition: { enabled: true, expr: '1d20', cmp: 'gt', value: '15' } }),
      {
        translate: tagged({
          Sentence: 'Wenn {clauses}',
          RollCondition: '{value} {operator} {expr}',
        }),
      }
    );
    assert.equal(summary, 'Wenn 15 > 1d20');
  });

  it('never rescans substituted TEXT for a placeholder of its own', () => {
    // Placeholder-by-placeholder substitution, not a regex over the data: an authored
    // expression carrying braces must land as text rather than being read as a slot.
    assert.equal(
      summarize(
        complication({
          rollCondition: { enabled: true, expr: '{value}', cmp: 'eq', value: '{expr}' },
        })
      ),
      sentence(rollClause('{value}', '=', '{expr}')),
      'the two authored strings must not swap places, nor consume one another'
    );
  });

  it('leaves a placeholder this builder does not supply VISIBLE rather than emptying it', () => {
    // A localized template that reaches for a slot the builder never fills is a broken translation,
    // and it must read as one.
    assert.equal(
      complicationSummary(complication({ when: { stageAwarded: true } }), {
        translate: tagged({ Sentence: 'Under {clauses} for {actor}' }),
      }),
      ['Under', copy('StageAwarded'), 'for {actor}'].join(' ')
    );
  });

  it('declares a key and a STRING fallback for every clause it can render', () => {
    for (const [name, entry] of Object.entries(COMPLICATION_SUMMARY_STRINGS)) {
      assert.ok(Array.isArray(entry) && entry.length === 2, `${name} is a [key, fallback] pair`);
      assert.equal(typeof entry[0], 'string');
      assert.equal(typeof entry[1], 'string');
      assert.ok(entry[1].length > 0, `${name} has a non-empty English fallback`);
    }
    assert.ok(Object.isFrozen(COMPLICATION_SUMMARY_STRINGS));
  });

  it('inserts a `$` pattern in a substituted value literally', () => {
    const summary = summarize({ when: { checkTrigger: true } }, { triggerName: '$& and $`' });
    assert.equal(summary, sentence(copy('CheckTriggerNamed', { name: '$& and $`' })));
  });
});
