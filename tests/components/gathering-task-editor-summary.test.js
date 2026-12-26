import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');
const editorPath = resolve(repoRoot, 'src/ui/svelte/apps/manager/GatheringTaskEditView.svelte');
const economyPath = resolve(repoRoot, 'src/ui/svelte/apps/manager/GatheringEconomyView.svelte');
const rootPath = resolve(repoRoot, 'src/ui/svelte/apps/manager/CraftingSystemManagerRoot.svelte');
// The inspector leaves; the root's facts here are the editor mount and the draft.
const taskInspectorPath = resolve(
  repoRoot,
  'src/ui/svelte/apps/manager/environment/GatheringTaskInspector.svelte'
);
const eventInspectorPath = resolve(
  repoRoot,
  'src/ui/svelte/apps/manager/environment/GatheringEventInspector.svelte'
);
const langPath = resolve(repoRoot, 'lang/en.json');

// The editor with the tabs and cards it renders, read as one source.
const taskPartsDir = resolve(repoRoot, 'src/ui/svelte/apps/manager/gathering-task');
const editorSource = [
  editorPath,
  ...readdirSync(taskPartsDir)
    .filter((name) => name.endsWith('.svelte'))
    .map((name) => resolve(taskPartsDir, name)),
]
  .map((path) => readFileSync(path, 'utf8'))
  .join('\n');
const economySource = readFileSync(economyPath, 'utf8');
const rootSource = readFileSync(rootPath, 'utf8');
const taskInspectorSource = readFileSync(taskInspectorPath, 'utf8');
const browseInspectorPath = resolve(
  repoRoot,
  'src/ui/svelte/apps/manager/environment/GatheringTaskBrowseInspector.svelte'
);
const inspectorSource = [taskInspectorPath, browseInspectorPath, eventInspectorPath]
  .map((path) => readFileSync(path, 'utf8'))
  .join('\n');
const lang = JSON.parse(readFileSync(langPath, 'utf8'));

describe('Selected gathering task — editor and inspector', () => {
  it('draws no region fact in either inspector', () => {
    // Region is not a composition fact in either inspector, and the three needles are one fact,
    // asked of every inspector leaf at once.
    for (const needle of [
      'recordRegions(',
      'data-gathering-task-fact="region"',
      'data-gathering-event-fact="region"',
    ]) {
      assert.equal(inspectorSource.includes(needle), false, `region fact ${needle} is removed`);
    }
  });

  it('removes the drops summary from the task editor view', () => {
    assert.equal(
      editorSource.includes('data-task-drops-summary'),
      false,
      'editor should not render the drops summary card'
    );
    assert.equal(
      editorSource.includes('dropSummaryRows'),
      false,
      'editor should not derive dropSummaryRows'
    );
    assert.equal(
      editorSource.includes('referencingEnvironments'),
      false,
      'editor should not derive referencingEnvironments'
    );
    assert.equal(
      /environments\s*=\s*\[\]/.test(editorSource),
      false,
      'editor should not accept an environments prop'
    );
    assert.equal(
      /selectedSystemId\s*=\s*''/.test(editorSource),
      false,
      'editor should not accept a selectedSystemId prop'
    );
  });

  it('keeps one shared Active environments key', () => {
    const keys = lang.FABRICATE.Admin.Manager.Environment.Tasks;
    assert.equal(keys.ActiveEnvironments, undefined, 'the Tasks copy of the shared key is folded away');
  });

  it('does not pass environments/selectedSystemId to the task editor mount', () => {
    const editorMountIndex = rootSource.indexOf('<GatheringTaskEditView');
    assert.ok(editorMountIndex >= 0, 'editor mount should be present in the manager root');
    const editorMountSlice = rootSource.slice(editorMountIndex, editorMountIndex + 2000);
    assert.equal(
      /\benvironments=\{(?:gathering\.)?environmentList\}/.test(editorMountSlice),
      false,
      'editor mount should not pass environments'
    );
  });

  it("draws no per-task mode on the task editor, reads the system's, and keeps the economy inert", () => {
    assert.equal(editorSource.includes('data-gathering-task-resolution-mode'), false);
    assert.equal(editorSource.includes('onUpdateTask({ resolutionMode'), false);
    assert.ok(editorSource.includes('isGatheringRunMode(resolutionMode) ? resolutionMode : null'));
    assert.equal(economySource.includes('data-gathering-resolution-mode'), false);
    assert.equal(economySource.includes('setResolutionMode'), false);
  });

  it('routes task-mode authoring to the correct persisted result source', () => {
    assert.ok(editorSource.includes("taskResolutionMode === 'd100'"));
    assert.ok(editorSource.includes("taskResolutionMode === 'straight'"));
    assert.ok(editorSource.includes("taskResolutionMode === 'routed'"));
    assert.ok(editorSource.includes('<RecipeResultsSection'));
    assert.ok(editorSource.includes('<RecipeResultGroupCard'));
    assert.equal(editorSource.includes('checkOutcomeIds'), false);
    assert.ok(taskInspectorSource.includes('const dropMode = $derived(taskResolutionMode);'));
    // The lede lives in `headerModel.svelte.js`; its key is the contract here, not its wording.
    assert.equal(typeof lang.FABRICATE.Admin.Manager.Environment.Tasks.EditSubtitle, 'string');
  });

  it('reads the header Save`s own validation for its readiness', () => {
    assert.ok(editorSource.includes('validation = null'));
    assert.ok(editorSource.includes('data-gathering-task-results-validation'));
    assert.ok(rootSource.includes('validation={gathering.gatheringTaskValidation}'));
  });
});
