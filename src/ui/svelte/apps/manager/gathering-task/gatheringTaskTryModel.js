/**
 * The task editor rail's try-out roll, as words: the formula the mode rolls, the total an attempt
 * reached, and the line that says how. Shared by every mode's rail; a mode adds what its outcome
 * awards. Pure; every string comes through the injected `text(key, fallback, data)`.
 */
const asArray = (value) => (Array.isArray(value) ? value : []);
const finite = (value) => (Number.isFinite(Number(value)) ? Number(value) : null);
const signed = (n) => (n < 0 ? `\u{2212} ${Math.abs(n)}` : `+ ${n}`);

/** The roll formula `mode` reads from the system's gathering check, or '' with none; d100 rolls
 * its one fixed die. */
export function tryFormula(system, mode) {
  if (mode === 'd100') return '1d100';
  const slot = system?.gatheringCraftingCheck?.[mode];
  return String(slot?.rollFormula ?? '').trim();
}

/** The evaluated check an answer carries: its own, else the outcome's, else null. */
export function tryCheck(result) {
  return result?.check ?? result?.outcome?.checkResult ?? null;
}

/** A d100 attempt's one face, which every drop rule reads, or null when no rule was thrown. */
function d100Face(check) {
  const face = check?.roll ?? check?.data?.d100Face;
  return Number.isInteger(face) ? face : null;
}

/** The total the attempt reached, d100's face, or null when nothing was rolled. */
export function tryTotal(result) {
  const check = tryCheck(result);
  if (check?.provider === 'd100') return d100Face(check);
  return finite(check?.data?.total ?? check?.value);
}

/** The dice the attempt rolled, summed, or null when no die group was recorded. */
function diceSum(check) {
  const groups = asArray(check?.data?.diceGroups);
  if (groups.length === 0) return null;
  return groups.reduce((sum, group) => sum + (finite(group?.sum) ?? 0), 0);
}

/**
 * How the total came about, `"Dice 14 + 3 from Krusk’s modifiers = 17, against DC 15: meets Steady
 * (DC 15)."`: the dice, what the character's modifiers added, the DC where the check reads one,
 * and the band the total met where the mode names one as `reached` (`{ name, band, meets }`).
 */
export function tryMaths(result, actorName, text, reached = null) {
  const check = tryCheck(result);
  const total = tryTotal(result);
  if (total === null) return '';
  if (check.provider === 'd100') {
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Try.MathsD100',
      'One d100, {face}, read by every drop rule.',
      { face: total }
    );
  }
  const dice = diceSum(check) ?? total;
  const added = total - dice;
  // A Progressive total is spent down steps that each read their own DC, so it names none.
  const dc = result?.mode === 'progressive' ? null : finite(check?.data?.dc);
  const parts = { dice, added: signed(added), total, actor: actorName, dc };
  const head = mathsHead(added, actorName, parts, text);
  if (dc === null) {
    return text('FABRICATE.Admin.Manager.Environment.Tasks.Try.MathsEnd', '{head}.', { head });
  }
  if (reached?.name && reached.band) {
    const data = { head, dc, tier: reached.name, band: reached.band };
    return reached.meets
      ? text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Try.MathsMeets',
          '{head}, against DC {dc}: meets {tier} ({band}).',
          data
        )
      : text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Try.MathsReached',
          '{head}, against DC {dc}: {tier} ({band}).',
          data
        );
  }
  return text('FABRICATE.Admin.Manager.Environment.Tasks.Try.MathsDc', '{head}, against DC {dc}.', {
    head,
    dc,
  });
}

/** The dice and what was added to them; the dice alone when nothing was, which is the total. */
function mathsHead(added, actorName, parts, text) {
  if (added === 0) {
    return text('FABRICATE.Admin.Manager.Environment.Tasks.Try.MathsDice', 'Dice {dice}', {
      dice: parts.dice,
    });
  }
  if (actorName) {
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Try.MathsActor',
      'Dice {dice} {added} from {actor}’s modifiers = {total}',
      parts
    );
  }
  return text(
    'FABRICATE.Admin.Manager.Environment.Tasks.Try.MathsModifiers',
    'Dice {dice} {added} from modifiers = {total}',
    parts
  );
}

/**
 * Why no attempt was rolled, for a held answer with no total: no engine yet, the task not found,
 * a draft a player's start refuses, or any other refusal in the engine's own words. A refusal
 * that still rolled a total is the mode body's to explain.
 */
export function tryRefusal(result, text) {
  if (!result?.refusal || tryTotal(result) !== null) return '';
  const message = String(result.message ?? '').trim();
  if (result.refusal === 'engine') {
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Try.NoEngine',
      'Fabricate is still starting, so nothing can be rolled yet.'
    );
  }
  if (result.refusal === 'task') {
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Try.NoTask',
      'This task could not be read, so nothing was rolled.'
    );
  }
  if (result.refusal === 'error') {
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Try.Error',
      'The roll failed: {message}',
      { message }
    );
  }
  if (result.refusal === 'start') {
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Try.StartRefused',
      'A player’s attempt is refused before it costs anything: {message}',
      { message }
    );
  }
  return message
    ? text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Try.NotRolled',
        'Nothing was rolled: {message}',
        {
          message,
        }
      )
    : text('FABRICATE.Admin.Manager.Environment.Tasks.Try.NothingRolled', 'Nothing was rolled.');
}

/** The one sentence the live region says after a roll: the total and chip and the mode's own
 * summary, or why nothing was rolled; '' before a roll. */
export function tryAnnouncement({ total, chip, summary, refusal }, text) {
  if (refusal) return refusal;
  if (total === null || total === undefined) return '';
  return text(
    'FABRICATE.Admin.Manager.Environment.Tasks.Try.Announce',
    '{total}, {chip}. {summary}',
    { total, chip: chip?.label ?? '', summary: summary ?? '' }
  ).trim();
}
