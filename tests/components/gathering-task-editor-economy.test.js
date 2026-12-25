import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The node card's two vocabularies are data: read from the module that declares them rather than
// matched in the editor's markup.
import {
  respawnGainModeOptions,
  respawnPolicyOptions
} from '../../src/ui/svelte/apps/manager/gatheringTaskSelectOptions.js';
import { defineStructureContract } from '../helpers/structureContract.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');
const editorPath = resolve(repoRoot, 'src/ui/svelte/apps/manager/GatheringTaskEditView.svelte');
// The editor's tabs and cards, each read where its markup lives.
const taskPart = (name) =>
  readFileSync(resolve(repoRoot, `src/ui/svelte/apps/manager/gathering-task/${name}.svelte`), 'utf8');
const rootPath = resolve(repoRoot, 'src/ui/svelte/apps/manager/CraftingSystemManagerRoot.svelte');
const langPath = resolve(repoRoot, 'lang/en.json');
const GATHERING_ROUTE_MODEL = 'src/ui/svelte/apps/manager/gatheringRouteModel.svelte.js';

const editorSource = readFileSync(editorPath, 'utf8');
const requirementsSource = taskPart('GatheringTaskRequirementsTab');
const nodesSource = taskPart('GatheringTaskNodesCard');
const poolSource = taskPart('NodePoolFields');
const overrideSource = taskPart('GatheringTaskCheckOverrideCard');
const rootSource = readFileSync(rootPath, 'utf8');
const lang = JSON.parse(readFileSync(langPath, 'utf8'));

describe('Gathering task editor — economy sections are flag-gated', () => {
  it('accepts independent staminaEnabled / nodeEconomy props (default off)', () => {
    assert.match(editorSource, /staminaEnabled\s*=\s*false/, 'editor should declare a staminaEnabled prop defaulting to false');
    assert.match(editorSource, /nodeEconomy\s*=\s*null/, 'editor should declare a nodeEconomy prop defaulting to null');
    // The single mode prop is gone.
    assert.ok(!/economyMode\s*=\s*'none'/.test(editorSource), 'the economyMode prop is removed');
  });

  it('shows the stamina cost card only when stamina is enabled', () => {
    const guardIdx = requirementsSource.indexOf('{#if staminaEnabled}');
    const staminaIdx = requirementsSource.indexOf('<GatheringTaskStaminaCard');
    assert.ok(guardIdx >= 0, 'stamina section should be guarded by staminaEnabled');
    assert.ok(staminaIdx > guardIdx, 'the stamina card should render inside the staminaEnabled guard');
  });

  it('shows the resource node fields only when nodes are enabled and the task has a pool', () => {
    const guardIdx = nodesSource.indexOf('{#if nodesEnabled && hasPool}');
    const nodesIdx = nodesSource.indexOf('data-gathering-task-nodes');
    assert.ok(guardIdx >= 0, 'node section should be guarded by nodesEnabled');
    assert.ok(nodesIdx > guardIdx, 'the node card should render inside the nodesEnabled guard');
  });

  it('renders both economy cards independently (both guards present, no shared else)', () => {
    // The two cards are gated by two independent {#if} blocks, on two tabs.
    const staminaGuard = requirementsSource.indexOf('{#if staminaEnabled}');
    const nodesGuard = nodesSource.indexOf('{#if nodesEnabled && hasPool}');
    assert.ok(staminaGuard >= 0 && nodesGuard >= 0, 'both flag guards exist');
  });

  it('shows the one-line hint in the {:else} of the nodes guard (no pool, or nodes off)', () => {
    // The hint lives in the {:else} of the fields guard.
    const guardIdx = nodesSource.indexOf('{#if nodesEnabled && hasPool}');
    // Prettier prints the section's attributes one per line.
    const elseMatch = /\{:else\}\s*<GatheringTaskCard\s+class="manager-task-nodes-card manager-task-nodes-hint-card"/.exec(
      nodesSource.slice(guardIdx)
    );
    const elseIdx = elseMatch ? guardIdx + elseMatch.index : -1;
    const hintIdx = nodesSource.indexOf('data-gathering-task-nodes-hint');
    assert.ok(elseIdx > guardIdx, 'the nodes guard has an else branch carrying the hint');
    assert.ok(hintIdx > elseIdx, 'the guidance hint renders inside the else (nodes-disabled) branch');
  });

  it('the hint i18n keys exist', () => {
    const pool = lang.FABRICATE.Admin.Manager.Economy.NodePool;
    for (const key of ['TaskNoPool', 'AddPool', 'TaskNodesOff', 'TaskNodesOffKept']) {
      assert.ok(typeof pool[key] === 'string' && pool[key].length > 0, `the ${key} key exists`);
    }
  });

  it('exposes the full node-config controls (count, depletion, respawn, interval, gain mode, chance, amount)', () => {
    for (const attr of [
      'data-gathering-task-node-count',
      'data-gathering-task-node-deplete',
      'data-gathering-task-node-respawn',
      'data-gathering-task-node-interval',
      'data-gathering-task-node-gain-mode',
      'data-gathering-task-node-chance',
      'data-gathering-task-node-amount'
    ]) {
      assert.ok(poolSource.includes(attr), `the node pool fields should expose ${attr}`);
    }
    // The three respawn policies are offered, in order, nonRegenerating included.
    const fallback = (key, text) => text;
    assert.deepEqual(
      respawnPolicyOptions(fallback).map((option) => option.value),
      ['overTime', 'manual', 'nonRegenerating'],
      'the respawn picker offers the three shipped policies'
    );
    // The four over-time gain modes are offered, refill included.
    assert.deepEqual(
      respawnGainModeOptions(fallback).map((option) => option.value),
      ['guaranteed', 'refill', 'expression', 'chance'],
      'the gain-mode picker offers the four shipped modes'
    );
    // The legacy policies are absent — from the vocabulary and from the editor.
    for (const policy of ['none', 'elapsedTime', 'probability', 'manualAndElapsedTime']) {
      assert.ok(
        !respawnPolicyOptions(fallback).some((option) => option.value === policy),
        `respawn picker should not offer policy ${policy}`
      );
      assert.ok(
        !poolSource.includes(`value="${policy}"`),
        `the editor should spell no ${policy} option`
      );
    }
  });

  it('persists node edits through onUpdateTask with sensible normalization', () => {
    assert.match(poolSource, /function setCount/, 'has a node-count setter');
    assert.match(nodesSource, /onUpdateTask\(\{ nodes: null \}\)/, 'blank/zero count clears the node config');
    assert.match(poolSource, /current:\s*max/, 'authoring starts a node pool full (current = max)');
    assert.match(poolSource, /chance:[^}]*next\s*\/\s*100/, 'chance is stored as a 0..1 fraction (÷100)');
    assert.match(poolSource, /Math\.min\(1,\s*Math\.max\(0,/, 'chance is clamped to 0..1');
    assert.match(poolSource, /intervalUnit:[^,]*,\s*intervalAmount:/, 'interval is stored as unit + amount (calendar-aware at runtime)');
  });

  // The system economy's two flags and the default-environment options the parent passes down.
  defineStructureContract('derives the task editor inputs in the gathering route model', GATHERING_ROUTE_MODEL, {
    declares: [
      'selectedGatheringTaskStaminaEnabled',
      'selectedGatheringTaskNodeEconomy',
      'selectedSystemEnvironmentOptions',
    ],
  });

  it('wires the two economy flags from the parent', () => {
    assert.match(rootSource, /staminaEnabled=\{gathering\.selectedGatheringTaskStaminaEnabled\}/, 'parent passes staminaEnabled to the task editor');
    assert.match(rootSource, /nodeEconomy=\{gathering\.selectedGatheringTaskNodeEconomy\}/, 'parent passes nodeEconomy to the task editor');
  });

  it('authors depletedBehavior with a FilePicker swap-image (swap is the only behavior; no delete, no postfix)', () => {
    // Only the swap-image picker survives.
    for (const attr of [
      'data-gathering-task-depleted-behavior',
      'data-gathering-task-depleted-image'
    ]) {
      assert.ok(nodesSource.includes(attr), `depleted-behavior block should expose ${attr}`);
    }
    for (const removed of [
      'data-gathering-task-depleted-delete',
      'data-gathering-task-depleted-warning',
      'data-gathering-task-depleted-postfix',
      'depletedDeleteToken',
      'toggleDepletedDelete'
    ]) {
      assert.ok(!nodesSource.includes(removed), `the delete behavior is removed: ${removed} must not appear`);
    }

    // The swap-image control is wired to the FilePicker service (onPickImagePath),
    // not a free-text input.
    assert.match(nodesSource, /async function chooseDepletedImage/, 'swap-image uses the FilePicker via onPickImagePath');
    assert.match(nodesSource, /onPickImagePath\(\s*depletedSwapImage/, 'the depleted image picker calls onPickImagePath');
  });

  it('puts the swap-image picker inline with the title/hint', () => {
    // Title/hint and the image sit on one row. The picker, its clear button and the right-click
    // clear are acted in `gathering-task-editor-stepper-mounted.test.js`.
    const rowIdx = nodesSource.indexOf('manager-task-depleted-row');
    const copyIdx = nodesSource.indexOf('manager-task-depleted-copy');
    const imageColIdx = nodesSource.indexOf('data-gathering-task-depleted-image-column');
    assert.ok(rowIdx >= 0, 'an inline row wraps the depleted-behavior block');
    assert.ok(copyIdx > rowIdx && imageColIdx > rowIdx, 'the title/hint copy and the image column both sit inside the inline row');
  });

  it('authors the optional defaultEnvironmentId select wired from the parent', () => {
    // The hook rides the converted trigger, so `gathering-task-editor-stepper-mounted` asserts its
    // presence on the rendered DOM rather than this suite matching it in markup, and `clears the
    // default environment back to the sentinel` there drives the empty-to-null coercion and the
    // setter that lives on the Overview tab.
    // The parent feeds the system environments into the editor.
    assert.match(rootSource, /environmentOptions=\{gathering\.selectedSystemEnvironmentOptions\}/, 'parent passes environmentOptions to the task editor');
  });

  it('adds the depleted-behavior + default-environment + drop-dialog i18n keys', () => {
    const econ = lang.FABRICATE.Admin.Manager.Economy;
    assert.equal(typeof econ.DepletedBehaviorTitle, 'string');
    // The delete-marker behavior was removed: its i18n keys must be gone.
    assert.ok(!('DepletedDeleteToken' in econ), 'the DepletedDeleteToken key is removed');
    assert.ok(!('DepletedDeleteWarning' in econ), 'the DepletedDeleteWarning key is removed');
    assert.equal(typeof econ.DepletedSwapImage, 'string');
    assert.equal(typeof econ.DepletedSwapImageClear, 'string');

    const tasks = lang.FABRICATE.Admin.Manager.Environment.Tasks;
    assert.equal(typeof tasks.DefaultEnvironment, 'string');
    assert.ok(typeof tasks.DefaultEnvironmentNone === 'string');
    assert.ok(typeof tasks.DefaultEnvironmentHint === 'string');

    const canvas = lang.FABRICATE.Canvas.Interactable;
    assert.ok(canvas.EnvironmentAutoResolved.includes('{environment}'), 'the auto-resolve notification names the environment');
    assert.ok(typeof canvas.EnvironmentDialogTitle === 'string');
    assert.ok(typeof canvas.EnvironmentDialogConfirm === 'string');
  });

  it("shows the per-task DC override only under the system's routed mode, or Simple's with its check on", () => {
    assert.match(editorSource, /resolutionMode\s*=\s*null/, 'the system mode is a prop, null before the upgrade');
    assert.match(editorSource, /isGatheringRunMode\(resolutionMode\)/, 'the editor reads only the system mode');
    const guard = "{#if taskResolutionMode === 'routed' || (taskResolutionMode === 'simple' && checkConfig)}";
    assert.match(requirementsSource.slice(requirementsSource.indexOf(guard)), /^\{#if[^}]*\}\s*<GatheringTaskCheckOverrideCard/, 'the DC card renders only where a check reads a difficulty');
    const guardIdx = requirementsSource.indexOf(guard);
    const dcCardIdx = overrideSource.indexOf('data-gathering-task-dc');
    const dcFieldIdx = overrideSource.indexOf('data-gathering-task-dc-override');
    assert.ok(guardIdx >= 0, 'the DC card is guarded by the routed mode');
    assert.ok(dcCardIdx !== -1, 'the override card is the DC card');
    assert.ok(dcFieldIdx > dcCardIdx, 'the numeric DC override input renders inside it');
  });

  it('persists the DC override through onUpdateTask: null when blank, truncated integer otherwise', () => {
    assert.match(overrideSource, /function updateDcOverride/, 'has a DC override setter');
    assert.match(overrideSource, /onUpdateTask\(\{ dcOverride: null \}\)/, 'a blank DC clears the override (null = system default)');
    assert.match(overrideSource, /dcOverride:\s*Number\.isFinite\(next\)\s*\?\s*Math\.trunc\(next\)\s*:\s*null/, 'a numeric DC is truncated to an integer');
    assert.match(rootSource, /resolutionMode=\{gathering\.gatheringTaskResolutionMode\}/, 'parent passes the selected task mode to the task editor');
  });

  it('adds the per-task DC override i18n keys', () => {
    const keys = lang.FABRICATE.Admin.Manager.Gathering;
    assert.ok(typeof keys.TaskDcOverrideHint === 'string' && keys.TaskDcOverrideHint.length > 0, 'the DC override hint exists');
    assert.ok(typeof keys.TaskDcOverridePlaceholder === 'string' && keys.TaskDcOverridePlaceholder.length > 0, 'the DC override placeholder exists');
  });

  it('retires the legacy node respawn i18n keys', () => {
    const keys = lang.FABRICATE.Admin.Manager.Economy;
    // The nonRegenerating policy reuses the RespawnNone key for its "does not regenerate" label.
    // The legacy labels are absent.
    assert.equal(keys.RespawnElapsed, undefined);
    assert.equal(keys.RespawnProbability, undefined);
    assert.equal(keys.RespawnManualElapsed, undefined);
  });
});
