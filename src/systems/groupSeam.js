/**
 * Group checks (prototype). Every person's roll goes through the check engine unchanged; this seam
 * records the raw rolled result, and lets the starter's real craft or salvage use the combined one.
 *   capture:  { kind, mods, disadvantage, bonus, auto, rolled }
 *   combined: { kind, total, targetDelta, diceGroups }
 */
export const groupSeam = { active: null };

/** Narrow a check's own eligible modifiers to the ones this stage uses; the combining rule is untouched. */
export function narrowModifiers(context, ids = groupSeam.active?.kind === 'capture' ? groupSeam.active.mods : null) {
  if (!ids) return context;
  return { ...context, defaultModifierIds: (context.defaultModifierIds ?? []).filter((id) => ids.includes(id)) };
}

/** Bonus and disadvantage a group roll adds to whatever the person answered in the prompt. */
export function groupAnswer(choice) {
  const g = groupSeam.active;
  if (g?.kind !== 'capture' || !choice || choice.confirmed === false) return choice;
  const typed = String(choice.bonus ?? '').trim();
  return { ...choice, ...(g.disadvantage && { advantage: 'disadvantage' }), ...(g.bonus && { bonus: typed ? `${typed} + ${g.bonus}` : String(g.bonus) }) };
}

export function settleGroupRoll(rolled) {
  const g = groupSeam.active;
  if (!g || !rolled || rolled.cancelled || rolled.refusal || rolled.engine === false) return rolled;
  if (g.kind === 'capture') {
    g.rolled = rolled;
    return rolled;
  }
  const count = Boolean(rolled.policy);
  return {
    ...rolled,
    total: g.total,
    diceGroups: g.diceGroups ?? [],
    resolvedFormula: '',
    ...(count
      ? { zeroPool: false, countProjection: { ...rolled.countProjection, successes: g.total, cancelled: 0 } }
      : { modifierPlacement: { ...rolled.modifierPlacement, targetDelta: g.targetDelta ?? 0 }, benefitTerms: g.targetDelta ? [{ kind: 'benefit', value: g.targetDelta, source: 'library' }] : [] }),
  };
}
