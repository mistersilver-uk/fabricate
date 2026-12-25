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
      ...undeclaredErrors.map(
        (e) => `undeclared console error on ${e.label}${e.during ? ` during ${e.during}` : ''}`
      ),
    ];
    const consoleErrors = undeclaredErrors.map((e) => ({
      label: e.label,
      ...(e.during && { during: e.during }),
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
    strayRejections: { count: 0, unexplained: 0, first: [] },
  };

  return {
    /** Note a page call that failed after its scenario moved on; the first five keep their text. */
    stray(message, { explained = false } = {}) {
      const stray = summary.strayRejections;
      stray.count += 1;
      if (!explained) stray.unexplained += 1;
      if (stray.first.length < 5) stray.first.push(message);
    },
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
  // A page call that failed with no scenario that threw to account for it means the run cannot vouch.
  const unexplained = summary.strayRejections?.unexplained ?? 0;
  if (summary.aborted || unexplained > 0 || summary.scenarios.some((s) => s.status !== 'passed')) {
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
  const stray = summary.strayRejections ?? { count: 0, unexplained: 0, first: [] };
  if (stray.unexplained > 0) {
    lines.push(
      `  ${stray.unexplained} of them followed no scenario that threw, so the run cannot check`
    );
  }
  if (stray.count > 0) {
    lines.push(
      `  ${stray.count} page call(s) failed after their scenario moved on, first: ${stray.first[0]}`
    );
  }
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

/**
 * The console errors no declaration covers. A declaration names text it holds, and may name a
 * `label` (or a list of them) and a console window `[from, to)` by error `seq`; it covers at most
 * `max` errors, one when it names none, so a notice the check expects once cannot hide a second.
 */
export function undeclaredErrors(errors, declared) {
  const left = declared.map((declaration) => declaration.max ?? 1);
  const covers = (declaration, error) => {
    const labels = [declaration.label ?? []].flat();
    if (labels.length > 0 && !labels.includes(error.label)) return false;
    if (declaration.from !== undefined && !(error.seq >= declaration.from)) return false;
    if (declaration.to !== undefined && !(error.seq < declaration.to)) return false;
    return String(error.text).includes(declaration.includes);
  };
  return errors.filter((error) => {
    const index = declared.findIndex(
      (declaration, at) => left[at] > 0 && covers(declaration, error)
    );
    if (index === -1) return true;
    left[index] -= 1;
    return false;
  });
}

/**
 * Why the running Foundry is not the arm's, or `null`: its major version must be the arm's
 * generation, so a summary never names an arm the run did not use.
 */
export function armVersionProblem(arm, foundryVersion) {
  const major = Number(/^(\d+)\./.exec(String(foundryVersion ?? ''))?.[1] ?? 'none');
  if (!Number.isInteger(major))
    return `the running Foundry's version is unknown (${foundryVersion})`;
  if (major !== arm.generation) {
    return `the running Foundry is ${foundryVersion}, not arm ${arm.id} (generation ${arm.generation})`;
  }
  return null;
}
