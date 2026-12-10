/**
 * The edits `EffectBody` makes to its staged effect, as updater factories that each return an
 * `(entry) => void` for the editor's `change(update)`, plus the pure readers its controls draw
 * from. An emptied key is deleted rather than set to `undefined`, so a saved effect carries only
 * the conditions it has.
 */
import { arrayOrEmpty } from '../../../../../utils/scalars.js';

/** Switching kind restarts op and amount at the prototype's defaults for it. */
export const retargetEffect = (value) => (entry) => {
  const id = value.slice(value.indexOf(':') + 1);
  if (value.startsWith('status:')) {
    if (entry.target?.kind !== 'status') Object.assign(entry, { op: 'apply', amount: '3' });
    entry.target = { kind: 'status', statusId: id };
  } else {
    if (entry.target?.kind === 'status') Object.assign(entry, { op: 'add', amount: '1' });
    entry.target = { kind: 'counter', counterId: id };
  }
};

/** Sets the operation; Remove on a status clears its amount. */
export const setEffectOp = (next) => (entry) => {
  entry.op = next;
  if (entry.target?.kind === 'status' && next === 'remove') entry.amount = '';
};

/** Writes `key` of `when`, creating it, and drops the key when `value` is empty. */
export const setEffectWhen = (key, value) => (entry) => {
  entry.when = { combine: 'all', ...entry.when };
  if (value === undefined || (Array.isArray(value) && value.length === 0)) delete entry.when[key];
  else entry.when[key] = value;
};

/** Sets the description, deleting it once it is blank. */
export const setEffectDescription = (value) => (entry) => {
  if (value.trim() === '') delete entry.description;
  else entry.description = value;
};

/** Sets the amount; a blank status duration is stored as `''`. */
export const setEffectAmount = (next, isStatus) => (entry) => {
  entry.amount = isStatus && next.trim() === '' ? '' : next;
};

/** The outcome ids ticked after `id` is ticked or unticked, as `when.checkOutcomeIds`. */
export const toggledOutcomes = (ticked, id, on) =>
  on ? [...ticked, id] : ticked.filter((held) => held !== id);

/** The `when.success` a Succeeded, Failed or Either choice writes; Either is `undefined`. */
export const successWhen = (next) => (next === 'any' ? undefined : next === 'yes');

/**
 * What an effect targets: whether it is a status effect, the `kind:id` select value, whether the
 * target is absent from the lists, and the status's label (its id when the list lacks it).
 */
export function effectTarget(effect, { counters, statuses }) {
  const isStatus = effect.target?.kind === 'status';
  const counterIds = new Set(counters.map((counter) => counter.id));
  const statusIds = new Set(statuses.map((status) => status.id));
  return {
    isStatus,
    value: isStatus
      ? `status:${effect.target.statusId}`
      : `counter:${effect.target?.counterId ?? ''}`,
    missing: isStatus
      ? !statusIds.has(effect.target.statusId)
      : typeof effect.target?.counterId === 'string' && !counterIds.has(effect.target.counterId),
    statusLabel:
      statuses.find((status) => status.id === effect.target?.statusId)?.label ??
      effect.target?.statusId ??
      '',
  };
}

/** The target `Select` options: each counter, then each status, then a stored target the lists lack. */
export function effectTargetOptions({ counters, statuses, value }, text) {
  const hinted = (kind, hint, list) =>
    arrayOrEmpty(list).map((entry) => ({ value: `${kind}:${entry.id}`, label: entry.label, hint }));
  const options = [
    ...hinted(
      'counter',
      text('FABRICATE.Admin.Manager.Iterative.TargetCounterHint', 'counter'),
      counters
    ),
    ...hinted(
      'status',
      text('FABRICATE.Admin.Manager.Iterative.TargetStatusHint', 'status'),
      statuses
    ),
  ];
  return options.some((option) => option.value === value) ||
    value === 'counter:' ||
    value === 'status:'
    ? options
    : [...options, { value, label: value.slice(value.indexOf(':') + 1) }];
}
