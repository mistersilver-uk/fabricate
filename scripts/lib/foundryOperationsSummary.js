/**
 * The operations check's verdicts: how one scenario is judged, the run summary, its exit code,
 * the check's own arguments and its preflight. Pure, so the rules are tested without a browser.
 */

export const OPERATIONS_EXIT = Object.freeze({ passed: 0, failed: 1, cannotCheck: 2 });

/**
 * One scenario's result. Unmet expectations or an undeclared console error fail it, witness or
 * not; met expectations without the witness that the fault happened are `notRun`, never `passed`.
 */
export function judgeScenario({
  id,
  failures = [],
  witness = null,
  undeclaredErrors = [],
  ...rest
}) {
  if (failures.length > 0 || undeclaredErrors.length > 0) {
    const reasons = [
      ...failures,
      ...undeclaredErrors.map((e) => `undeclared console error on ${e.label}`),
    ];
    const consoleErrors = undeclaredErrors.map((e) => ({
      label: e.label,
      text: String(e.text).slice(0, 300),
    }));
    return { id, status: 'failed', reason: reasons.join('; '), witness, consoleErrors, ...rest };
  }
  if (!witness) return { id, status: 'notRun', reason: 'the witness was not recorded', ...rest };
  return { id, status: 'passed', reason: null, witness, ...rest };
}

/** A scenario stopped by a barrier or a throw: a product timeout fails it, anything else is notRun. */
export function interruptedScenario(id, error, rest = {}) {
  const reason = String(error?.message ?? error);
  if (error?.kind === 'product') return { id, status: 'failed', reason, witness: null, ...rest };
  return { id, status: 'notRun', reason, ...rest };
}

/**
 * The run's summary: every required scenario ends passed, failed or notRun with a reason. Modules
 * are named by id and version only.
 */
export function createRunSummary({ required, narrowed = false, arm = null, modules = [] }) {
  const results = new Map();
  const summary = {
    check: 'operations',
    arm,
    modules: modules.map(({ id, version }) => ({ id, version })),
    narrowed,
    aborted: null,
    foundryVersion: null,
  };

  return {
    /** Keep a scenario's result; once the run is stopped, a result it already settled stays. */
    record(result) {
      if (summary.aborted && results.has(result.id)) return;
      results.set(result.id, result);
    },
    /** Stop the run: every scenario without a result becomes `notRun` with `reason`. */
    abort(reason) {
      summary.aborted ??= reason;
      for (const id of required) {
        if (!results.has(id)) results.set(id, { id, status: 'notRun', reason });
      }
    },
    set(fields) {
      Object.assign(summary, fields);
    },
    exitCode() {
      return exitCodeFor(this.toJSON());
    },
    toJSON() {
      const scenarios = [...results.values()];
      for (const id of required) {
        if (!results.has(id)) scenarios.push({ id, status: 'notRun', reason: 'not reached' });
      }
      return { ...summary, scenarios };
    },
  };
}

/** 2 for a narrowed or unfinished run, 1 when a required scenario failed, 0 when all passed. */
export function exitCodeFor(summary) {
  if (summary.narrowed) return OPERATIONS_EXIT.cannotCheck;
  if (summary.scenarios.some((s) => s.status === 'failed')) return OPERATIONS_EXIT.failed;
  if (summary.aborted || summary.scenarios.some((s) => s.status !== 'passed')) {
    return OPERATIONS_EXIT.cannotCheck;
  }
  return OPERATIONS_EXIT.passed;
}

/** The lines the operator reads; the last one says whether the run was narrowed. */
export function formatSummary(summary) {
  const lines = summary.scenarios.map(
    (s) => `  ${s.status.padEnd(7)} ${s.id}${s.reason ? `: ${s.reason}` : ''}`
  );
  if (summary.aborted) lines.push(`  The run stopped early: ${summary.aborted}`);
  const verdict = `Operations check exit ${exitCodeFor(summary)}`;
  lines.push(
    summary.narrowed ? `${verdict}: narrowed with --only, so it proves nothing.` : verdict
  );
  return `${lines.join('\n')}\n`;
}

/** The check's own arguments: `--preflight` and `--only <ids>` (or `--only=<ids>`). */
export function parseOperationsArgs(argv) {
  const parsed = { preflight: false, only: null, unknown: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--preflight') parsed.preflight = true;
    else if (arg === '--only') parsed.only = listOf(argv[++i]);
    else if (arg.startsWith('--only=')) parsed.only = listOf(arg.slice(7));
    else parsed.unknown.push(arg);
  }
  return parsed;
}

const listOf = (value) =>
  String(value ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);

/** The preflight's problems; any one stops the run with exit 2 before anything starts. */
export function operationsPreflight({ env, dockerAvailable, args, knownIds }) {
  const problems = [];
  if (!dockerAvailable) problems.push('the Docker CLI did not answer');
  if (!env?.FOUNDRY_USERNAME || !env?.FOUNDRY_PASSWORD) {
    problems.push('FOUNDRY_USERNAME and FOUNDRY_PASSWORD are not both set');
  }
  for (const arg of args.unknown) problems.push(`unknown argument ${arg}`);
  if (args.only?.length === 0) problems.push('--only names no scenario');
  for (const id of args.only ?? []) {
    if (!knownIds.includes(id)) problems.push(`unknown scenario ${id}`);
  }
  return problems;
}

/** The console errors no declaration covers; a declaration names a `label` or not, and text it holds. */
export function undeclaredErrors(errors, declared) {
  const covers = (declaration, error) =>
    (!declaration.label || declaration.label === error.label) &&
    String(error.text).includes(declaration.includes);
  return errors.filter((error) => declared.every((declaration) => !covers(declaration, error)));
}
