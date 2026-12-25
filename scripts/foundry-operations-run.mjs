/**
 * The operations check: several real browser sessions against one world, with faults injected on
 * the wire. Exit 0 when every required scenario passed, 1 when one failed, 2 when the run could
 * not check. `--preflight` checks inputs only; `--only <ids>` narrows a local run.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { CannotCheck, RESET_ALLOWED_ERRORS, createHarness } from './foundry-operations/harness.mjs';
import { SCENARIOS } from './foundry-operations/registry.mjs';
import {
  FIXTURE_MODULE,
  expectedModules,
  loadSiblingScenarios,
  manifestOf,
  parseSiblingInputs,
  scenarioPlan,
  siblingInputProblems,
  withoutSiblingPaths,
} from './lib/foundryOperationsInputs.js';
import {
  armVersionProblem,
  createRunSummary,
  formatSummary,
  interruptedScenario,
  judgeScenario,
  operationsPreflight,
  parseOperationsArgs,
  undeclaredErrors,
} from './lib/foundryOperationsSummary.js';
import { resolveEffectiveEnv } from './lib/foundryPerfPreflight.js';
import { deriveRunIdentity, reconcileFoundryEndpoint } from './lib/foundryRunIdentity.js';
import { resolveSmokeArmFromEnv } from './lib/foundrySmokeArms.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SUMMARY_DIR = join(ROOT, 'test-results', 'foundry-operations');

/** One scenario's result, judged after its console window closed at the end of its reset. */
function resultOf(scenario, outcome, { errors, resetErrors = [], resetAllowed = [] }, durationMs) {
  if (outcome.error) return interruptedScenario(scenario.id, outcome.error, { durationMs });
  const { failures, witness, observations, declaredErrors = [] } = outcome.value ?? {};
  const duringReset = undeclaredErrors(resetErrors, resetAllowed).map((error) => ({
    ...error,
    during: 'the reset',
  }));
  return judgeScenario({
    id: scenario.id,
    failures,
    witness,
    observations,
    durationMs,
    undeclaredErrors: [...undeclaredErrors(errors, declaredErrors), ...duringReset],
  });
}

/**
 * Walk `scenarios` with a reset after each, writing the summary at the end or on SIGTERM. A failed
 * preparation or reset leaves every unfinished scenario `notRun`; a scenario that failed before a
 * reset failed keeps its result, so the run exits 1. `prepare` starts the browser, so the SIGTERM
 * handler is in place before anything is launched. A promise rejected after its scenario gave up
 * on it is counted in the summary and logged; unless a scenario that threw accounts for it, the run
 * cannot check. Console errors during the reset after a scenario are judged by `resetAllowed`.
 */
export async function runOperations({
  scenarios,
  summary,
  prepare,
  runScenario,
  reset,
  consoleWindow,
  resetAllowed = [],
  writeSummary,
  signals = process,
  exit = (code) => process.exit(code),
  now = Date.now,
  scrub = (text) => text,
}) {
  const onTerminate = async () => {
    summary.abort('terminated by the run budget');
    await writeSummary(summary);
    exit(summary.exitCode());
  };
  // A stray is accounted for when the scenario running, or the one before it, threw.
  const threw = { current: false, previous: false };
  const onStray = (reason) => {
    const explained = threw.current || threw.previous;
    const message = scrub(String(reason?.message ?? reason));
    summary.stray(message.slice(0, 300), { explained });
    process.stderr.write(`A page call failed after its scenario moved on: ${message}\n`);
  };
  signals.once('SIGTERM', onTerminate);
  signals.on('unhandledRejection', onStray);
  try {
    await prepare();
    for (const scenario of scenarios) {
      const window = consoleWindow();
      const started = now();
      const outcome = await runScenario(scenario).then(
        (value) => ({ value }),
        (error) => ({ error })
      );
      threw.current = Boolean(outcome.error);
      const errors = window.close();
      const resetWindow = consoleWindow();
      const resetError = await reset(scenario, { threw: Boolean(outcome.error) }).then(
        () => null,
        (error) => error
      );
      const judged = { errors, resetErrors: resetWindow.close(), resetAllowed };
      summary.record(resultOf(scenario, outcome, judged, now() - started));
      Object.assign(threw, { previous: threw.current, current: false });
      if (resetError) {
        summary.abort(`the reset after ${scenario.id} failed: ${resetError.message}`);
        break;
      }
    }
  } catch (error) {
    summary.abort(`preparation failed: ${error?.message ?? error}`);
  } finally {
    signals.off('SIGTERM', onTerminate);
    signals.off('unhandledRejection', onStray);
  }
  await writeSummary(summary);
  return summary.exitCode();
}

function preflight(args, knownIds) {
  const envFile = join(ROOT, '.env.foundry');
  const contents = existsSync(envFile) ? readFileSync(envFile, 'utf8') : null;
  const docker = spawnSync('docker', ['version'], { stdio: 'ignore', windowsHide: true }); // NOSONAR S4036 — docker-from-PATH is the intended dev-tool contract
  return operationsPreflight({
    env: resolveEffectiveEnv(process.env, contents),
    dockerAvailable: docker.status === 0,
    args,
    knownIds,
  });
}

/** Keep every frame the run saw, one line each, beside the summary; a failed write is reported. */
async function writeWireLog(arm, harness) {
  if (!harness) return;
  const file = join(SUMMARY_DIR, `wire-${arm}.jsonl`);
  try {
    const lines = harness.wireLog().map((line) => JSON.stringify(line));
    await mkdir(SUMMARY_DIR, { recursive: true });
    await writeFile(file, `${lines.join('\n')}\n`);
    process.stdout.write(`Wire log: ${file}\n`);
  } catch (error) {
    process.stderr.write(`The wire log was not written: ${error?.message ?? error}\n`);
  }
}

const summaryFile = (arm) => join(SUMMARY_DIR, `summary-${arm}.json`);

function summaryWriter(arm, scrub) {
  return async (summary) => {
    // Any text in it may quote a sibling's own paths; they are named, never written.
    const json = JSON.parse(scrub(JSON.stringify(summary.toJSON())));
    await mkdir(SUMMARY_DIR, { recursive: true });
    const file = summaryFile(arm);
    await writeFile(file, `${JSON.stringify(json, null, 2)}\n`);
    process.stdout.write(`\nOperations summary: ${file}\n${formatSummary(json)}`);
  };
}

/**
 * The run's inputs: Core's arguments, a sibling's (module directories, expected versions, a
 * scenario file and required names), the scenarios to walk and the modules to expect.
 */
async function runInputs(argv) {
  const { inputs, rest } = parseSiblingInputs(argv);
  const args = parseOperationsArgs(rest);
  const problems = siblingInputProblems(inputs);
  let sibling = [];
  try {
    if (problems.length === 0) sibling = await loadSiblingScenarios(inputs.scenarios);
  } catch (error) {
    // Fixed text: the error's own message may quote the sibling's paths.
    problems.push(`the --scenarios file did not load (${error?.constructor?.name ?? 'Error'})`);
  }
  const plan = scenarioPlan({
    core: SCENARIOS,
    sibling,
    require: inputs.require,
    only: args.only,
  });
  const knownIds = [...SCENARIOS, ...(Array.isArray(sibling) ? sibling : [])].map((s) => s.id);
  problems.push(...plan.problems, ...preflight(args, knownIds));
  return { args, inputs, problems: [...new Set(problems)], scenarios: plan.scenarios };
}

async function main() {
  const { args, inputs, problems, scenarios } = await runInputs(process.argv.slice(2));
  if (problems.length > 0) {
    process.stderr.write(
      `Operations preflight failed; nothing was started:\n  ${problems.join('\n  ')}\n`
    );
    process.exit(2);
  }
  if (args.preflight) return;

  const arm = resolveSmokeArmFromEnv();
  // A crashed run must not leave the last run's verdict beside its own exit code.
  await rm(summaryFile(arm.id), { force: true });
  await rm(join(SUMMARY_DIR, `wire-${arm.id}.jsonl`), { force: true });
  const fabricate = JSON.parse(readFileSync(join(ROOT, 'dist', 'module.json'), 'utf8'));
  const modules = expectedModules({
    fabricate,
    fixtureVersion: manifestOf(FIXTURE_MODULE.dir)?.version ?? null,
    expect: inputs.expect,
  });
  const summary = createRunSummary({
    required: scenarios.map((scenario) => scenario.id),
    narrowed: args.only !== null,
    arm: arm.id,
    modules,
  });
  let browser = null;
  let harness = null;
  const launch = async () => {
    const { chromium } = await import('playwright');
    browser = await chromium.launch({ headless: true });
    harness = createHarness({
      browser,
      foundryUrl: reconcileFoundryEndpoint({
        url: process.env.FOUNDRY_URL,
        hostPort: process.env.FOUNDRY_HOST_PORT,
        fallbackPort: deriveRunIdentity(ROOT).port,
      }).url,
      worldId: 'fabricate-smoke-ci',
      adminKey: process.env.FOUNDRY_ADMIN_KEY ?? 'fabricate-test-admin',
      expectedModules: modules,
      log: (message) => process.stdout.write(message),
    });
  };
  const scrub = (text) => withoutSiblingPaths(text, inputs);
  const writeSummary = summaryWriter(arm.id, scrub);
  const code = await runOperations({
    scenarios,
    summary,
    prepare: async () => {
      const started = Date.now();
      await launch();
      await harness.prepare();
      const foundryVersion = await harness.foundryVersion();
      summary.set({ foundryVersion, preparationMs: Date.now() - started });
      const mismatch = armVersionProblem(arm, foundryVersion);
      if (mismatch) throw new Error(mismatch);
    },
    runScenario: (scenario) => {
      process.stdout.write(`--- ${scenario.id}\n`);
      return scenario.run(harness.scenarioContext());
    },
    reset: (_scenario, options) => harness.reset(options),
    consoleWindow: () => {
      const from = harness.consoleCursor();
      return { close: () => harness.consoleErrorsSince(from) };
    },
    resetAllowed: RESET_ALLOWED_ERRORS,
    writeSummary,
    scrub,
  });
  await writeWireLog(arm.id, harness);
  await browser?.close().catch(() => {});
  process.exit(code);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main();
  } catch (error) {
    const kind = error instanceof CannotCheck ? 'could not check' : 'failed';
    const { inputs } = parseSiblingInputs(process.argv.slice(2));
    const text = withoutSiblingPaths(String(error?.stack ?? error), inputs);
    process.stderr.write(`Operations check ${kind}: ${text}\n`);
    process.exit(2);
  }
}
