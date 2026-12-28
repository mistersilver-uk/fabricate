/**
 * What the task editor's Biomes card draws of a task's biome check terms (`biomeCheckTerms`,
 * `docs/domain/terms.md`) under its system's mode, and the edits it writes. A row's Roll is read
 * wherever the mode rolls a check, and its DC shift only where `readsBiomeDcShift` says the check
 * reads one; a value the mode does not read stays stored and is counted as kept. A Roll Foundry
 * cannot read warns on the Validation tab and never blocks Save: the start refuses it.
 */
import {
  gatheringBaseDc,
  readDcScope,
  readsBiomeDcShift,
} from '../../../../../systems/gatheringCheckTarget.js';
import { formulaReads } from '../../../../../utils/rollFormulaRollability.js';

export const BIOME_DC_SHIFT_LIMIT = 30;

const termsOf = (task) => (Array.isArray(task?.biomeCheckTerms) ? task.biomeCheckTerms : []);
const hasFormula = (term) => typeof term?.formula === 'string' && term.formula.trim() !== '';
const hasShift = (term) => Number.isFinite(term?.dcShift) && term.dcShift !== 0;

/** The stored term of `biomeId`, or an empty one. */
export function biomeTermOf(task, biomeId) {
  const term = termsOf(task).find((entry) => entry?.biomeId === biomeId);
  return { biomeId, formula: term?.formula ?? null, dcShift: term?.dcShift ?? null };
}

/**
 * How the card reads `task` under `mode`: `rolls` and `shifts` say which inputs draw, `baseDc` is
 * the DC a shift moves, and `kept` names what is stored but unread. While Simple's check is off,
 * `rolls` counts the biomes holding a Roll or a DC shift and `withShifts` says whether any holds a
 * shift. Otherwise `shifts` names why a stored shift is unread: a mode that never reads one
 * (`mode`), fixed bands (`fixed`), one DC for every attempt (`scope`), or a check that rolls no
 * total over a DC (`evaluation`).
 */
export function biomeTermsView({ mode, checkConfig = null, task = null }) {
  const listed = new Set(Array.isArray(task?.biomes) ? task.biomes : []);
  const stored = termsOf(task).filter((term) => listed.has(term?.biomeId));
  const rolls = ['routed', 'progressive'].includes(mode) || (mode === 'simple' && !!checkConfig);
  const shifts = mode === 'routed' && readsBiomeDcShift(checkConfig);
  const off = mode === 'simple' && !checkConfig;
  const keptRolls = off ? stored.filter((term) => hasFormula(term) || hasShift(term)).length : 0;
  const unreadShifts = rolls && !shifts ? stored.filter(hasShift).length : 0;
  const why = mode === 'routed' ? routedShiftReason(checkConfig) : 'mode';
  return {
    rolls,
    shifts,
    baseDc: shifts ? gatheringBaseDc(checkConfig, task) : null,
    kept: {
      rolls: keptRolls,
      withShifts: off && stored.some(hasShift),
      shifts: unreadShifts > 0 ? why : null,
    },
  };
}

/** Why a Routed check that is not `readsBiomeDcShift` leaves a stored DC shift unread. */
function routedShiftReason(checkConfig) {
  if (checkConfig?.type === 'fixed') return 'fixed';
  return readDcScope(checkConfig) === 'system' ? 'scope' : 'evaluation';
}

/**
 * `{ biomeCheckTerms }` with `patch` written into the row of `biomeId`: a blank formula and a zero
 * or cleared shift are none, and a row left with neither is dropped.
 */
export function withBiomeTermPatch(task, biomeId, patch) {
  const next = { ...biomeTermOf(task, biomeId), ...patch };
  const formula = typeof next.formula === 'string' && next.formula.trim() ? next.formula : null;
  const shift = Number(next.dcShift);
  const dcShift = next.dcShift === null || !Number.isFinite(shift) || shift === 0 ? null : shift;
  const others = termsOf(task).filter((term) => term?.biomeId !== biomeId);
  const row = formula === null && dcShift === null ? [] : [{ biomeId, formula, dcShift }];
  const index = termsOf(task).findIndex((term) => term?.biomeId === biomeId);
  const at = index === -1 ? others.length : index;
  return { biomeCheckTerms: [...others.slice(0, at), ...row, ...others.slice(at)] };
}

/** The patch that removes `biomeId` from `biomes` and its term row with it. */
export function withoutBiome(task, biomes, biomeId) {
  const kept = termsOf(task).filter((term) => term?.biomeId !== biomeId);
  return {
    biomes: biomes.filter((id) => id !== biomeId),
    ...(kept.length !== termsOf(task).length && { biomeCheckTerms: kept }),
  };
}

/** The `data-validation-target` of `biomeId`'s Roll, which its readiness row lands on. */
export const biomeRollTarget = (biomeId) => `gathering-task-biome-roll-${biomeId}`;

/**
 * The Overview readiness rows for the task's biome Rolls where `mode` reads them: a warning per
 * Roll `Roll` cannot read, addressed to its input, else one passing row if any Roll is stored.
 */
export function biomeTermRows(task, mode, checkConfig, Roll = globalThis.Roll) {
  if (!biomeTermsView({ mode, checkConfig, task }).rolls) return [];
  const listed = new Set(Array.isArray(task?.biomes) ? task.biomes : []);
  const rolled = termsOf(task).filter((term) => listed.has(term?.biomeId) && hasFormula(term));
  const unread = rolled.filter((term) => !formulaReads(term.formula.trim(), Roll));
  const rows = unread.map((term) => ({
    id: `biomeRoll-${term.biomeId}`,
    copy: 'biomeRoll',
    group: 'overview',
    status: 'warn',
    focusTarget: biomeRollTarget(term.biomeId),
  }));
  if (rows.length > 0 || rolled.length === 0) return rows;
  return [{ id: 'biomeRoll', copy: 'biomeRoll', group: 'overview', status: 'pass' }];
}

/** The biome Roll rows' title and warning sentence. */
export function biomeTermCopy(text) {
  return {
    biomeRoll: [
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.BiomeRollPass',
        'Each biome’s Roll can be rolled'
      ),
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.BiomeRollUnread',
        'A biome’s Roll is not a dice expression Foundry can read, so an attempt in a place with that biome is refused. Fix it or clear it.'
      ),
    ],
  };
}
