/**
 * The presets a gathering check's Triggers tab offers: the natural fail and success of the
 * shared presets, and three "bad roll" presets that use up a node, force an event or break the
 * tools. A face follows the die and its direction: the best face is the highest unless the check
 * rolls under, and a bad roll is the worst `max(1, ceil(sides / 10))` faces of the first group's
 * die. A Progressive check's natural success covers every step, and is said to award every result
 * unless only the last covered step is granted. d100 reads its own face, refunds
 * the stamina on a 100, and offers "Natural 1 fails" only under no failure rule, both rules
 * already failing a 1.
 */
import { readAwardRule } from '../../../../../../systems/gatheringProgressiveStages.js';
import { presetFace, presetPolarity } from '../checkTriggerPresets.js';

const NO_STEP = Object.freeze({ mode: 'none', steps: 1, tierId: null });

/** A preset's label fragment in `checkTriggerSummary`'s `{ key, fallback, data }` shape. */
const label = (key, fallback, data = {}) => ({ key, fallback, data });

/** How many of a die's faces count as a bad roll. */
export function badFaces(sides) {
  return Math.max(1, Math.ceil(sides / 10));
}

/** A die-group condition, or for d100 a face condition, on the bad end of the die. */
function badCondition({ group, evaluation, d100 }) {
  if (d100) return { type: 'd100Face', operator: '<=', value: badFaces(100) };
  const count = badFaces(group.sides);
  const low = presetPolarity(evaluation) === 'high';
  return {
    type: 'diceGroup',
    groupId: group.groupId,
    aggregate: 'anyDie',
    operator: low ? '<=' : '>=',
    value: low ? count : group.sides - count + 1,
  };
}

function naturalCondition({ group, evaluation, which }) {
  const face = presetFace(which, group.sides, evaluation);
  return {
    type: 'diceGroup',
    groupId: group.groupId,
    aggregate: 'anyDie',
    operator: '==',
    value: face,
  };
}

const preset = (id, icon, copy, build) => ({ id, icon, ...copy, build });

/** A Progressive natural success's label, by what the award card grants of the steps covered. */
function naturalAwardLabel(progressive, face) {
  return readAwardRule(progressive).awardStages === 'highest'
    ? label(
        'FABRICATE.Admin.Manager.Checks.Gathering.Presets.NaturalCoversAll',
        'Natural {face} covers every step',
        { face }
      )
    : label(
        'FABRICATE.Admin.Manager.Checks.Gathering.Presets.NaturalAwardsAll',
        'Natural {face} awards every result',
        { face }
      );
}

/** A rolled check's natural fail and natural success, on the faces its die and direction name. */
function naturalPresets({ group, evaluation, slot, progressive }, make) {
  const face = (which) => String(presetFace(which, group.sides, evaluation));
  const natural = (which) => naturalCondition({ group, evaluation, which });
  return [
    preset(
      'natural-fail',
      'fas fa-circle-xmark',
      label(
        'FABRICATE.Admin.Manager.Checks.Gathering.Presets.NaturalFails',
        'Natural {face} fails',
        { face: face('low') }
      ),
      () => make(natural('low'), { outcome: 'failure' })
    ),
    preset(
      'natural-success',
      'fas fa-circle-check',
      slot === 'progressive'
        ? naturalAwardLabel(progressive, face('high'))
        : label(
            'FABRICATE.Admin.Manager.Checks.Gathering.Presets.NaturalSucceeds',
            'Natural {face} forces a success',
            { face: face('high') }
          ),
      () => make(natural('high'), { outcome: 'success' })
    ),
  ];
}

/** d100's own: Natural 1 fails under no failure rule, and a refund on 100. */
function d100Presets(failureRule, make) {
  const face = (value) => ({ type: 'd100Face', operator: '==', value });
  const refund = preset(
    'd100-refund',
    'fas fa-bolt',
    label(
      'FABRICATE.Admin.Manager.Checks.Gathering.Presets.D100Refund',
      'Natural 100 refunds the stamina'
    ),
    () => make(face(100), { stamina: { mode: 'refundAll' } })
  );
  if (failureRule !== 'none') return [refund];
  const naturalOne = preset(
    'd100-natural-1',
    'fas fa-circle-xmark',
    label('FABRICATE.Admin.Manager.Checks.Gathering.Presets.D100NaturalOne', 'Natural 1 fails'),
    () => make(face(1), { outcome: 'failure' })
  );
  return [naturalOne, refund];
}

/** The bad-roll presets: a node always, an event when the library has one, the tools when check-driven. */
function badRollPresets(bad, { eventId, checkDriven }, make) {
  return [
    preset(
      'bad-node',
      'fas fa-mountain',
      label(
        'FABRICATE.Admin.Manager.Checks.Gathering.Presets.BadNode',
        'A bad roll uses up a node'
      ),
      () => make(bad, { depletesNode: true })
    ),
    eventId &&
      preset(
        'bad-event',
        'fas fa-bolt-lightning',
        label(
          'FABRICATE.Admin.Manager.Checks.Gathering.Presets.BadEvent',
          'A bad roll forces an event'
        ),
        () => make(bad, { forceEventId: eventId })
      ),
    checkDriven &&
      preset(
        'bad-tools',
        'fas fa-hammer',
        label(
          'FABRICATE.Admin.Manager.Checks.Gathering.Presets.BadTools',
          'A bad roll breaks the tools'
        ),
        () => make(bad, { breakTools: true })
      ),
  ].filter(Boolean);
}

/**
 * The presets for one gathering slot, each `{ id, icon, key, fallback, data, build }`, `build`
 * authoring the trigger with a fresh id from `newId`.
 * @param {object} args
 * @param {string} args.slot `simple` | `routed` | `progressive` | `d100`.
 * @param {Array<{groupId: number, label: string, sides: number}>} [args.diceGroups] The roll's groups.
 * @param {object|null} [args.evaluation] The check's evaluation, which sets the best face.
 * @param {boolean} [args.checkDriven] Whether triggers break tools, which the tools preset needs.
 * @param {string|null} [args.eventId] The event the event preset forces, the library's first
 *   enabled one; none offers no preset.
 * @param {string} [args.failureRule] d100's failure rule.
 * @param {object|null} [args.progressive] A Progressive check's block, whose award card names its
 *   natural success.
 * @param {() => string} args.newId The id source.
 * @returns {object[]}
 */
export function gatheringTriggerPresets({
  slot,
  diceGroups = [],
  evaluation = null,
  checkDriven = false,
  eventId = null,
  failureRule = 'none',
  progressive = null,
  newId,
}) {
  const d100 = slot === 'd100';
  const groups = Array.isArray(diceGroups) ? diceGroups : [];
  const group = groups.find((entry) => entry.sides === 20) ?? groups[0];
  if (!d100 && (!group || !(group.sides >= 2) || evaluation?.product === 'count')) return [];
  const make = (condition, effects) => ({
    id: newId(),
    condition,
    outcome: 'none',
    breakTools: false,
    tierStep: { ...NO_STEP },
    ...effects,
  });
  const bad = badCondition({ group, evaluation, d100 });
  return [
    ...(d100
      ? d100Presets(failureRule, make)
      : naturalPresets({ group, evaluation, slot, progressive }, make)),
    ...badRollPresets(bad, { eventId, checkDriven }, make),
  ];
}
