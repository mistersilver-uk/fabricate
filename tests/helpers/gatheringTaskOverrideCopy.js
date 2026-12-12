/**
 * The keyed copy the gathering task editor's check override card and its Player sees line render,
 * composed from the keys and slots the product fills, for the mounted editor suites.
 */
import { localized, rendered } from './localizedCopy.js';

export const ECONOMY = 'FABRICATE.Admin.Manager.Economy';
export const TASK_TABS = 'FABRICATE.Admin.Manager.Environment.Tasks';
export const GATHERING = 'FABRICATE.Admin.Manager.Gathering';
export const CHECKS = 'FABRICATE.Admin.Manager.Checks';
const SEES = `${CHECKS}.PlayerSees`;

/** The under-comparison phrase of a meet-or-beat check, as a nested token. */
export const MEET = localized(`${CHECKS}.Evaluation.CmpMeet`);
export const PLACEHOLDER = localized(`${GATHERING}.TaskDcOverridePlaceholder`);
export const NO_ACTOR_NOTE = rendered(`${CHECKS}.Evaluation.ValueNoActor`);

export const keptDc = (dc) => rendered(`${GATHERING}.TaskOverrideKeptDc`, { dc });
export const keptAdjustment = (adjustment) =>
  rendered(`${GATHERING}.TaskOverrideKeptAdjustment`, { adjustment });
export const fixedUnder = (subject, dc) =>
  rendered(`${SEES}.FixedUnder`, { subject, cmp: MEET, dc });
export const fixedOver = (subject, dc) => rendered(`${SEES}.FixedOver`, { subject, dc });
export const underAt = (subject, source, target) =>
  rendered(`${SEES}.Under`, { subject, cmp: MEET, target, source });
export const noCharacter = (subject, source) =>
  rendered(`${SEES}.UnderNoCharacter`, { subject, cmp: MEET, source });
export const sourceValue = (actor, expression, value) =>
  rendered(`${CHECKS}.Evaluation.ScaleSourceValue`, { actor, expression, value });
export const unresolved = (actor, path) =>
  rendered(`${CHECKS}.Evaluation.ValueUnresolved`, { actor, path });
export const successesLine = (subject, count) =>
  count === 1
    ? rendered(`${CHECKS}.Count.Overrides.PlayerSeesOne`, { subject })
    : rendered(`${CHECKS}.Count.Overrides.PlayerSees`, { subject, count });
