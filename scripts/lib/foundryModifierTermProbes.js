/**
 * GA90: the Applied Modifier's term locator on a real evaluated Foundry `Roll`. Each case composes
 * a formula the way the library append writes it, rolls it in the page (after the keep transform
 * where the case asks), and checks that the located library sum is the roll total less the
 * prefix's own total. A prefix an author flavoured `[Modifiers]` must fail closed.
 * `scripts/foundry-roll-terms-record.mjs` runs them after recording.
 */

/** Each case: the authored prefix, the library plan's append terms and the text they append. */
export const MODIFIER_TERM_PROBES = Object.freeze(
  [
    {
      name: 'flat negative',
      prefix: '1d20',
      appended: ' - 2[Modifiers]',
      appendTerms: [{ source: 'library', form: 'scalar', value: -2 }],
      flat: -2,
    },
    {
      name: 'clamped rolling fragment after Tools',
      prefix: '1d20 + 3[Tools]',
      appended: ' + min(max((1d8), -1), 6)[Modifiers]',
      appendTerms: [
        { source: 'library', form: 'expression', expression: 'min(max((1d8), -1), 6)' },
      ],
      flat: 0,
    },
    {
      name: 'flat and rolled together',
      prefix: '1d20',
      appended: ' - 2[Modifiers] + (1d4)[Modifiers]',
      appendTerms: [
        { source: 'library', form: 'scalar', value: -2 },
        { source: 'library', form: 'expression', expression: '(1d4)' },
      ],
      flat: -2,
    },
    {
      name: 'keep transform',
      prefix: '1d20',
      appended: ' + (1d6)[Modifiers]',
      appendTerms: [{ source: 'library', form: 'expression', expression: '(1d6)' }],
      flat: 0,
      keep: { index: 0, extraDice: 1, modifier: 'kh' },
    },
    {
      name: 'author collision',
      prefix: '1d20 + 2[Modifiers]',
      appended: ' + (1d4)[Modifiers]',
      appendTerms: [{ source: 'library', form: 'expression', expression: '(1d4)' }],
      flat: 0,
      expectNull: true,
    },
  ].map((probe) => Object.freeze(probe))
);

/**
 * Runs in the page, with the locator installed as `globalThis.__fabricateLibraryRollTermTotals`.
 * Answers one verdict per case: `ok`, and what was rolled and located.
 */
export async function probeModifierTermsInPage(probes) {
  const { Roll } = globalThis.foundry.dice;
  const locate = globalThis.__fabricateLibraryRollTermTotals;
  const verdicts = [];
  for (const probe of probes) {
    const roll = new Roll(`${probe.prefix}${probe.appended}`);
    if (probe.keep) {
      // The keep transform's own mutation: more dice and a keep modifier on the same term.
      const term = roll.terms[probe.keep.index];
      const original = term._number;
      term.number = original + probe.keep.extraDice;
      term.modifiers.push(`${probe.keep.modifier}${original}`);
      roll.resetFormula();
    }
    await roll.evaluate({ allowInteractive: false });
    const prefixTerms = new Roll(probe.prefix).terms;
    const totals = locate({ terms: roll.terms, prefixTerms, appendTerms: probe.appendTerms });
    // The prefix's own total, from the same evaluated terms: each total, joined by its operators.
    const prefixExpression = roll.terms
      .slice(0, prefixTerms.length)
      .map((term) => term.operator ?? `(${term.total})`)
      .join(' ');
    const prefixTotal = Roll.safeEval(prefixExpression);
    const located = Array.isArray(totals)
      ? probe.flat + totals.reduce((sum, total) => sum + total, 0)
      : null;
    const ok = probe.expectNull
      ? totals === null
      : Number.isFinite(located) &&
        Number.isFinite(prefixTotal) &&
        located === roll.total - prefixTotal;
    verdicts.push({
      name: probe.name,
      ok,
      formula: roll.formula,
      total: roll.total,
      prefixTotal,
      totals,
      located,
    });
  }
  return verdicts;
}

/** Throws, naming every failed case, unless every verdict is `ok`. */
export function assertModifierTermVerdicts(verdicts, log = () => {}) {
  for (const verdict of verdicts) {
    log(`GA90 ${verdict.ok ? 'pass' : 'FAIL'}: ${JSON.stringify(verdict)}\n`);
  }
  const failed = verdicts.filter((verdict) => !verdict.ok).map((verdict) => verdict.name);
  if (verdicts.length !== MODIFIER_TERM_PROBES.length || failed.length > 0) {
    throw new Error(`GA90 modifier term probes failed: ${failed.join(', ') || 'missing verdicts'}`);
  }
}
