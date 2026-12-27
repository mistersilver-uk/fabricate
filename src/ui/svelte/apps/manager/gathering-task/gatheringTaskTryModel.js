/**
 * The task editor rail's try-out roll, as words: the formula the mode rolls, the total an attempt
 * reached, and the line that says how. Shared by every mode's rail; a mode adds what its outcome
 * awards. Pure; every string comes through the injected `text(key, fallback, data)`.
 */
const asArray = (value) => (Array.isArray(value) ? value : []);
const finite = (value) => (Number.isFinite(Number(value)) ? Number(value) : null);
const signed = (n) => (n < 0 ? `\u{2212} ${Math.abs(n)}` : `+ ${n}`);

/** The roll formula `mode` reads from the system's gathering check, or '' with none. */
export function tryFormula(system, mode) {
  const slot = system?.gatheringCraftingCheck?.[mode];
  return String(slot?.rollFormula ?? '').trim();
}

/** The evaluated check an answer carries: its own, else the outcome's, else null. */
export function tryCheck(result) {
  return result?.check ?? result?.outcome?.checkResult ?? null;
}

/** The total the attempt reached, or null when nothing was rolled. */
export function tryTotal(result) {
  const check = tryCheck(result);
  return finite(check?.data?.total ?? check?.value);
}

/** The dice the attempt rolled, summed, or null when no die group was recorded. */
function diceSum(check) {
  const groups = asArray(check?.data?.diceGroups);
  if (groups.length === 0) return null;
  return groups.reduce((sum, group) => sum + (finite(group?.sum) ?? 0), 0);
}

/**
 * How the total came about, `"Dice 14 + 3 from Krusk’s modifiers = 17, against DC 15."`: the dice,
 * what the character's modifiers added, and the DC where the check reads one.
 */
export function tryMaths(result, actorName, text) {
  const check = tryCheck(result);
  const total = tryTotal(result);
  if (total === null) return '';
  const dice = diceSum(check) ?? total;
  const added = total - dice;
  const dc = finite(check?.data?.dc);
  const parts = { dice, added: signed(added), total, actor: actorName, dc };
  const head =
    added === 0
      ? text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Try.MathsDice',
          'Dice {dice} = {total}',
          parts
        )
      : actorName
        ? text(
            'FABRICATE.Admin.Manager.Environment.Tasks.Try.MathsActor',
            'Dice {dice} {added} from {actor}’s modifiers = {total}',
            parts
          )
        : text(
            'FABRICATE.Admin.Manager.Environment.Tasks.Try.MathsModifiers',
            'Dice {dice} {added} from modifiers = {total}',
            parts
          );
  return dc === null
    ? text('FABRICATE.Admin.Manager.Environment.Tasks.Try.MathsEnd', '{head}.', { head })
    : text('FABRICATE.Admin.Manager.Environment.Tasks.Try.MathsDc', '{head}, against DC {dc}.', {
        head,
        dc,
      });
}

/**
 * Why no attempt was rolled, for a held refusal: no engine yet, the task not found, the engine's
 * own message, or what it threw. An outcome the pipeline refused is the mode body's to explain.
 */
export function tryRefusal(result, text) {
  if (result?.refusal === 'engine') {
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Try.NoEngine',
      'Fabricate is still starting, so nothing can be rolled yet.'
    );
  }
  if (result?.refusal === 'task') {
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Try.NoTask',
      'This task could not be read, so nothing was rolled.'
    );
  }
  if (result?.refusal === 'error') {
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Try.Error',
      'The roll failed: {message}',
      { message: result.message ?? '' }
    );
  }
  return '';
}
