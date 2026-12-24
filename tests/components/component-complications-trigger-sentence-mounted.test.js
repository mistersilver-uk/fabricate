/**
 * A complication's trigger sentence, end to end: the manager root's own trigger options, built by
 * `checkTriggerOptions` from a progressive check block and resolved through the translator, handed
 * to the mounted complications section, which joins them into the row's sentence. Two clauses are
 * joined, one a trigger naming several outcome tiers, so the shipped clause join and the tier
 * list's mid-sentence join must differ, or the sentence could not be read back.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';

import { checkTriggerOptions } from '../../src/ui/svelte/apps/manager/checks/checkTriggerSummary.js';
import { parseDiceGroups } from '../../src/utils/craftingCheckExpression.js';
import { fill } from '../../src/utils/fillPlaceholders.js';
import {
  COMPLICATIONS_SECTION_COMPILED_MODULES,
  COMPLICATIONS_SECTION_PATH,
  COMPLICATIONS_SECTION_RAW_MODULES,
} from '../helpers/complicationsSectionModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const en = JSON.parse(readFileSync(resolve(repoRoot, 'lang/en.json'), 'utf8'));
const CX = 'FABRICATE.Admin.Manager.Component.Complications.Summary';
const BR = 'FABRICATE.Admin.Manager.Checks.Breakage';
const TIERS = ['Ruined', 'Standard', 'Masterwork'];
/** The row's sentence for a stage clause joined to a trigger clause. */
const sentence = (stage, clause) =>
  rendered(`${CX}.Sentence`, {
    clauses: `${rendered(`${CX}.${stage}`)}${rendered(`${CX}.JoinAny`)}${rendered(`${CX}.CheckTriggerNamed`, { name: clause })}`,
  });

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-complications-trigger-sentence-',
  rawModules: [...COMPLICATIONS_SECTION_RAW_MODULES],
  compiledModules: [...COMPLICATIONS_SECTION_COMPILED_MODULES],
  componentPath: COMPLICATIONS_SECTION_PATH,
});

/** The root's `complicationTriggerPhrase`: a fragment and its nested fragments, translated. */
function phrase(fragment) {
  const text = (key, fallback) => {
    const value = globalThis.game.i18n.localize(key);
    return value && value !== key ? value : fallback;
  };
  const data = Object.fromEntries(
    Object.entries(fragment.data ?? {}).map(([key, entry]) => [
      key,
      entry && typeof entry === 'object' ? text(entry.key, entry.fallback) : entry,
    ])
  );
  return fill(text(fragment.key, fragment.fallback), data);
}

/** A progressive salvage block with one trigger on three outcome tiers and one on the roll total. */
const BLOCK = Object.freeze({
  rollFormula: '1d20 + @abilities.int.mod',
  relativeOutcomes: [
    { id: 'ruined', name: TIERS[0] },
    { id: 'standard', name: TIERS[1] },
    { id: 'master', name: TIERS[2] },
  ],
  checkBreakage: {
    triggers: [
      {
        id: 'tiers',
        condition: { type: 'outcomeTier', tierIds: ['ruined', 'standard', 'master'] },
      },
      { id: 'low', condition: { type: 'rollTotal', operator: '<=', value: 5 } },
    ],
  },
});

function complication(when) {
  return {
    id: 'cx-1',
    name: 'Slag inclusion',
    description: '',
    severity: 'minor',
    visibility: 'gmOnly',
    activities: { crafting: false, salvage: true, gathering: false },
    match: 'any',
    when: { stageAwarded: false, stagePartial: false, stageMissed: false, ...when },
    rollCondition: { enabled: false, expr: '1d20', cmp: 'eq', value: '1' },
    effectRoll: { enabled: false, expr: '1d4', label: '' },
  };
}

async function sentenceFor(when) {
  const triggerOptions = checkTriggerOptions('salvage', BLOCK, {
    diceGroups: parseDiceGroups(BLOCK.rollFormula),
    phrase,
  });
  const target = await harness.mount({
    activityProgressive: { crafting: false, salvage: true, gathering: false },
    complications: [complication(when)],
    triggerOptions,
    onChange: () => {},
  });
  await new Promise((done) => setTimeout(done, 0));
  return target.querySelector(':scope [data-complication="cx-1"] .fab-complication-row-body')
    ?.textContent;
}

describe('a complication trigger sentence, from the root options to the mounted row', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });

  after(() => {
    restoreI18n();
    harness.teardown();
  });

  beforeEach(() => harness.remount());

  it('joins a stage to a trigger naming three tiers, listed by the mid-sentence tier join', async () => {
    const tiers = TIERS.join(rendered(`${BR}.SummaryTierListJoinInSentence`));
    assert.equal(
      await sentenceFor({ stagePartial: true, checkTrigger: 'tiers' }),
      sentence('StagePartial', rendered(`${BR}.SummaryOutcomeTierInSentence`, { tiers }))
    );
  });

  it('ships a clause join and a mid-sentence tier join that cannot be mistaken for each other', () => {
    const summary = en.FABRICATE.Admin.Manager.Component.Complications.Summary;
    const breakage = en.FABRICATE.Admin.Manager.Checks.Breakage;
    assert.ok(summary.JoinAny.includes(','), 'the clauses are joined with a comma');
    assert.ok(!breakage.SummaryTierListJoinInSentence.includes(','), 'the tiers never are');
    assert.match(
      breakage.SummaryOutcomeTierInSentence,
      /\{tiers\}$/,
      'the tier list ends its clause'
    );
  });

  it('joins a stage to a roll-total trigger, which reads as a clause rather than a label', async () => {
    const comparison = rendered(`${BR}.OpAtMost`);
    assert.equal(
      await sentenceFor({ stageMissed: true, checkTrigger: 'low' }),
      sentence(
        'StageMissed',
        rendered(`${BR}.SummaryRollTotalInSentence`, { comparison, value: '5' })
      )
    );
  });

  it('keeps the standalone label for the trigger picker, its tiers listed by the standalone join', () => {
    const [tiers] = checkTriggerOptions('salvage', BLOCK, { phrase });
    const list = TIERS.join(rendered(`${BR}.SummaryTierListJoin`));
    assert.equal(tiers.label, rendered(`${BR}.SummaryOutcomeTier`, { tiers: list }));
  });
});
