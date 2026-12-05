// ratchet-exempt(file-size): every harness mounting RunDetail needs its header-meta module (issue 3212)
// Shared harness for mounted Svelte component tests.
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compile, compileModule } from 'svelte/compiler';
import { createClassComponent } from 'svelte/legacy';
import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import { setupDOM, teardownDOM } from './svelte-dom.js';
import { rewriteClientImports } from './rewriteClientImports.js';
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';

const STATIC_IMPORT_PATTERN = /(?:^|[;\n])\s*(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;

function toRepoPath(repoRoot, absolutePath) {
  return relative(repoRoot, absolutePath).replaceAll('\\', '/');
}

function resolveLocalModule(repoRoot, importerPath, specifier) {
  const absolutePath = resolve(repoRoot, dirname(importerPath), specifier);
  const candidates = [
    absolutePath,
    `${absolutePath}.js`,
    `${absolutePath}.svelte`,
    `${absolutePath}.svelte.js`,
    join(absolutePath, 'index.js'),
    join(absolutePath, 'index.svelte')
  ];
  const match = candidates.find((candidate) => existsSync(candidate));
  return match ? toRepoPath(repoRoot, match) : null;
}

// Modules a component needs that no suite's list repeats, so the harness adds them beside it: the
// one shared focus-tooltip lifecycle for its users (issue 2868; `ListRow`'s, issue 3013, with the
// tooltip context's key) and `Chip`'s root frame (issue 2317).
const COMPONENTS = 'src/ui/svelte/components';
const FOCUS_TOOLTIP_MODULE = 'src/ui/svelte/util/focusTooltip.svelte.js';
const CHIP_FRAME_MODULE = `${COMPONENTS}/ChipFrame.svelte`;
const RUN_DETAIL = 'src/ui/svelte/apps/journal/RunDetail.svelte';
const HEADER_META_MODULE = 'src/ui/svelte/apps/journal/journalHeaderMeta.js';
const IMPLIED_MODULES = Object.freeze(
  new Map([
    ...['Button', 'IconButton', 'Stepper'].map((name) => [
      `${COMPONENTS}/${name}.svelte`,
      [FOCUS_TOOLTIP_MODULE],
    ]),
    [`${COMPONENTS}/ListRow.svelte`, [FOCUS_TOOLTIP_MODULE, 'src/ui/svelte/util/appLocalizer.js']],
    [`${COMPONENTS}/Chip.svelte`, [CHIP_FRAME_MODULE]],
    [RUN_DETAIL, [HEADER_META_MODULE]],
  ])
);

/** The modules a tree rendering `paths` needs beyond its lists, in `declared`'s list kind only. */
function impliedModules(paths, declared, isKind) {
  return [...new Set(paths.flatMap((path) => IMPLIED_MODULES.get(path) ?? []))].filter(
    (module) => isKind(module) && !declared.includes(module)
  );
}

function declarationListFor(modulePath) {
  if (modulePath.endsWith('.svelte.js')) return 'runeModules';
  if (modulePath.endsWith('.svelte')) return 'compiledModules';
  return 'rawModules';
}

function formatImporterChain(importerChain) {
  return importerChain.join(' -> ');
}

function validateMountedComponentDependencies({ repoRoot, rawModules, runeModules, compiledModules, componentPath }) {
  const declaredModules = new Set([...rawModules, ...runeModules, ...compiledModules, componentPath]);
  const pending = [
    ...[...declaredModules]
      .filter((modulePath) => modulePath !== componentPath)
      .map((modulePath) => ({ modulePath, importerChain: [modulePath] })),
    { modulePath: componentPath, importerChain: [componentPath] }
  ];
  const visited = new Set();
  const missing = [];

  while (pending.length > 0) {
    const { modulePath: importerPath, importerChain } = pending.pop();
    if (visited.has(importerPath)) continue;
    visited.add(importerPath);

    const sourcePath = resolve(repoRoot, importerPath);
    if (!existsSync(sourcePath)) {
      missing.push(`declared module ${importerPath} does not exist`);
      continue;
    }

    const source = readFileSync(sourcePath, 'utf8');
    for (const match of source.matchAll(STATIC_IMPORT_PATTERN)) {
      const specifier = match[1];
      if (!specifier.startsWith('.')) continue;

      const importedPath = resolveLocalModule(repoRoot, importerPath, specifier);
      if (!importedPath) {
        missing.push(`${importerPath} imports ${specifier}, but no local module resolves from it`);
        continue;
      }
      if (!declaredModules.has(importedPath)) {
        missing.push(
          `${formatImporterChain([...importerChain, importedPath])}; ${importerPath} imports ${specifier} (${importedPath}); add it to ${declarationListFor(importedPath)}`
        );
        continue;
      }
      pending.push({ modulePath: importedPath, importerChain: [...importerChain, importedPath] });
    }
  }

  if (missing.length > 0) {
    throw new Error(`Mounted Svelte harness dependency closure is incomplete:\n- ${missing.join('\n- ')}`);
  }
}

/**
 * Re-exported from its own leaf so mount suites keep importing it from here, while store suites
 * reach it without pulling in `svelte/legacy` and happy-dom.
 */
export { rewriteClientImports };

/**
 * Guard the whole CLIENT/SERVER split every mounted suite depends on. Svelte's exports are
 * condition-mapped: the `browser` condition selects the real client build and every other condition
 * (including Node's default) selects a server build. `npm test` passes `--conditions=browser`; a
 * bare `node --test <file>` does not, and `svelte/reactivity` is the canary for the whole set.
 *
 * @throws {Error} when the process did not resolve `svelte/reactivity` under `browser`.
 */
export function assertClientSvelteReactivity() {
  const packagePath = fileURLToPath(import.meta.resolve('svelte/package.json'));
  const browserTarget = JSON.parse(readFileSync(packagePath, 'utf8')).exports?.['./reactivity']?.browser;
  if (!browserTarget) {
    throw new Error(
      "The installed Svelte no longer declares a 'browser' condition for 'svelte/reactivity'; "
        + 'the vacuous-pass guard in tests/helpers/svelte-component-harness.js needs updating.'
    );
  }
  const expected = resolve(dirname(packagePath), browserTarget);
  const actual = fileURLToPath(import.meta.resolve('svelte/reactivity'));
  if (actual !== expected) {
    throw new Error(
      `'svelte/reactivity' resolved to ${actual}, not the client build ${expected}. `
        + 'Without the browser export condition, SvelteSet IS globalThis.Set and every '
        + 'reactivity assertion passes vacuously. Run the suite via `npm test` (which passes '
        + '--conditions=browser), or add --conditions=browser to a bare `node --test` run.'
    );
  }
}

/**
 * Install the minimal Foundry/DOM globals that mounted component tests rely on.
 * Call after `setupDOM()` so `document` exists.
 */
export function installComponentTestGlobals() {
  assertClientSvelteReactivity();
  globalThis.Text = document.createTextNode('').constructor;
  globalThis.Comment = document.createComment('').constructor;
  const labels = {
    'FABRICATE.App.Crafting.Detail.Duration': 'Duration',
    'FABRICATE.App.Crafting.Detail.TotalDuration': 'Total duration'
  };
  globalThis.game = {
    i18n: {
      localize: (key) => labels[key] ?? key,
      format: (key, data) => `${key}:${JSON.stringify(data)}`
    }
  };
}

/**
 * Build the compile/write helpers bound to a repo root and a (lazily read) temp dir. `getTempRoot`
 * is a thunk so callers can declare the temp dir up front and assign it inside `before()`.
 */
export function createSvelteCompiler(repoRoot, getTempRoot) {
  function writeCompiledSvelte(sourcePath) {
    // A suite compiling a component gets the modules it implies beside it (issues 2868, 2317).
    for (const implied of impliedModules([sourcePath], [], () => true)) {
      if (implied.endsWith('.svelte.js')) writeCompiledModule(implied);
      else if (implied.endsWith('.js')) writeRawModule(implied);
      else writeCompiledSvelte(implied);
    }
    const source = readFileSync(resolve(repoRoot, sourcePath), 'utf8');
    const compiled = compile(source, { filename: sourcePath, generate: 'client', dev: true, css: 'injected' });
    const destination = join(getTempRoot(), `${sourcePath}.js`);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, rewriteClientImports(compiled.js.code));
  }

  function writeRawModule(modulePath) {
    const destination = join(getTempRoot(), modulePath);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, readFileSync(resolve(repoRoot, modulePath), 'utf8'));
  }

  // Compile a runes `.svelte.js` store/module (which cannot run un-compiled) into
  // the SAME temp tree as the mounted component, so a real store instance shares
  // the component's Svelte signal runtime.
  function writeCompiledModule(modulePath) {
    const source = readFileSync(resolve(repoRoot, modulePath), 'utf8');
    const compiled = compileModule(source, { filename: modulePath, generate: 'client', dev: true });
    const destination = join(getTempRoot(), `${modulePath}.js`);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, rewriteClientImports(compiled.js.code));
  }

  return { writeCompiledSvelte, writeRawModule, writeCompiledModule };
}

// The raw `.js` modules + compiled `.svelte` modules a `SearchablePopover`-based picker needs in a
// mounted test. Shared so picker test files do not each repeat the dependency list verbatim.
export const SEARCHABLE_POPOVER_RAW_MODULES = Object.freeze([
  ...FOUNDRY_BRIDGE_RAW_MODULES,
  // The listbox cursor's arithmetic (issue 1503).
  'src/ui/svelte/util/listboxNavigation.js',
  'src/ui/svelte/util/pickerOptionModel.js',
  // The app root's localizer context, which localizes the picker's own copy (issue 2454).
  'src/ui/svelte/util/appLocalizer.js',
  'src/ui/svelte/util/listReorderAnnouncement.js',
  'src/ui/svelte/util/iconPickerPopover.js',
  'src/ui/svelte/util/overlayHost.js',
  'src/ui/svelte/actions/dismissOnOutsideClick.js',
  'src/ui/svelte/actions/portal.js',
  'src/ui/svelte/actions/anchoredPopover.js',
  // The typeahead combobox's portalled suggestion list, a wrapper over the action above.
  'src/ui/svelte/actions/typeaheadPanel.js',
  'src/ui/svelte/util/overlayBounds.js'
]);

/** The typeahead combobox's controller, compiled into every tree that renders a typeahead field. */
export const TYPEAHEAD_RUNE_MODULES = Object.freeze([
  'src/ui/svelte/util/typeaheadCombobox.svelte.js'
]);

// The compiled `.svelte` modules `SearchablePopover` ITSELF needs when it is the component under
// test — the three primitives it renders, plus itself (issue 1371).
export const SEARCHABLE_POPOVER_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/EmptyState.svelte',
  'src/ui/svelte/components/Button.svelte',
  'src/ui/svelte/components/SearchablePopover.svelte',
  'src/ui/svelte/components/SearchablePopoverPanel.svelte'
]);

// THE APP'S ONE SELECT, plus `Field` (its labelled-form wrapper) and the popover closure above —
// the whole compiled graph a `<Select>` composes (issue 1504).
export const SELECT_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/components/Select.svelte',
  'src/ui/svelte/components/Field.svelte',
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/EmptyState.svelte',
  'src/ui/svelte/components/Button.svelte',
  'src/ui/svelte/components/SearchablePopover.svelte',
  'src/ui/svelte/components/SearchablePopoverPanel.svelte'
]);

// The pager's compiled closure: the arrow buttons and the segmented page-size control it composes.
export const PAGINATION_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/components/IconButton.svelte',
  'src/ui/svelte/components/SegmentedControl.svelte',
  'src/ui/svelte/components/Pagination.svelte'
]);

// The requirement row's `or…` kind menu (issue 1516): `PickerRow` imports it whether or not a
// caller passes `allowAny`, so every tree that compiles the row compiles these too.
export const KIND_MENU_RAW_MODULES = Object.freeze(['src/ui/svelte/util/actionMenuLayout.js']);
export const KIND_MENU_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/components/IconButton.svelte',
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/ActionMenu.svelte',
  'src/ui/svelte/components/PickerRowKindMenu.svelte'
]);

// The result rows beyond `<Select>` (issue 1516): the requirement row, its amount slot, its kind
// menu and the amount floor their callers read. A tree rendering result or salvage rows spreads
// both lists, which restate the kind menu's paths: the harness guard follows one spread level.
export const RESULT_ROW_RAW_MODULES = Object.freeze([
  'src/ui/svelte/util/actionMenuLayout.js',
  // The expression field's reading and its announcement (issue 2465).
  'src/ui/svelte/util/announceAfterFocus.js',
  // Issue 1521: the card and the requirement row localize through `localizeOr`.
  ...LOCALIZE_OR_RAW_MODULES,
  'src/ui/svelte/components/pickerRowKinds.js',
  'src/ui/svelte/components/resultRows.js',
  'src/ui/presenters/recipeCurrency.js',
  'src/systems/characterModifierPrerequisiteCopy.js',
  'src/systems/characterPrerequisites.js',
  'src/utils/scalars.js',
  'src/models/Result.js',
  'src/utils/choiceGroupShape.js',
  'src/models/reconstructibleDefaults.js',
  'src/utils/rollFormulaRollability.js',
  // Issue 1773: a recipe result renders through the result-side `ChoiceGroup`, whose edits and
  // essence offer (read by its ingredient form) it imports.
  'src/ui/svelte/components/resultGroupEdits.js',
  'src/ui/model/essenceValidation.js',
  // ... and normalises an essence option's icon through the shared normaliser and its catalogue.
  'src/ui/svelte/util/essenceIcons.js',
  'src/ui/svelte/util/foundryIconVocabulary.js',
  'src/ui/svelte/util/foundryIconCatalogue.js',
  'src/ui/svelte/util/foundryIconCatalogue.json',
  // Issue 2511: the shared draft-id mint and pending focus the card and the group read.
  'src/ui/svelte/util/draftId.js',
  'src/utils/randomId.js',
  'src/ui/svelte/util/pendingFocus.js'
]);

export const RESULT_ROW_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/components/IconButton.svelte',
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/ActionMenu.svelte',
  'src/ui/svelte/components/PickerRowKindMenu.svelte',
  'src/ui/svelte/components/SegmentedControl.svelte',
  'src/ui/svelte/components/Stepper.svelte',
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/RollDataExpressionInput.svelte',
  'src/ui/svelte/components/PickerRowAmount.svelte',
  'src/ui/svelte/components/PickerRowNameField.svelte',
  'src/ui/svelte/components/Field.svelte',
  'src/ui/svelte/components/PickerRowRewardBody.svelte',
  'src/ui/svelte/components/PickerRow.svelte',
  // Issue 1773: a recipe result set's one adder, the shared kind adder since issue 2367.
  'src/ui/svelte/components/Button.svelte',
  'src/ui/svelte/components/KindAdder.svelte',
  // …and its choice group, with the award header, the range cell and the progressive statement.
  'src/ui/svelte/components/Callout.svelte',
  'src/ui/svelte/components/PickerRowRangeCell.svelte',
  'src/ui/svelte/components/ChoiceGroupAwardHeader.svelte',
  'src/ui/svelte/components/ChoiceGroup.svelte'
]);

// Issue 1773: what `ChoiceGroup`'s result-side form adds to every tree compiling the group — its
// award header and range cell, the edits they write and the amount floor they read. Restated as
// literals, because the harness guard follows a nested spread one level only.
export const CHOICE_GROUP_RAW_MODULES = Object.freeze([
  'src/ui/svelte/util/announceAfterFocus.js',
  'src/ui/svelte/components/resultGroupEdits.js',
  'src/ui/svelte/components/resultRows.js',
  'src/ui/svelte/components/pickerRowKinds.js',
  'src/ui/presenters/recipeCurrency.js',
  // The essence option icon is read through the normaliser and its catalogue.
  'src/ui/svelte/util/essenceIcons.js',
  'src/ui/svelte/util/foundryIconVocabulary.js',
  'src/ui/svelte/util/foundryIconCatalogue.js',
  'src/ui/svelte/util/foundryIconCatalogue.json',
  'src/utils/choiceGroupShape.js',
  'src/models/Result.js',
  'src/models/reconstructibleDefaults.js',
  'src/utils/rollFormulaRollability.js',
  'src/systems/characterModifierPrerequisiteCopy.js',
  'src/systems/characterPrerequisites.js',
  'src/utils/scalars.js',
  'src/ui/svelte/util/draftId.js',
  'src/utils/randomId.js',
  'src/ui/svelte/util/pendingFocus.js'
]);

export const CHOICE_GROUP_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/components/Button.svelte',
  'src/ui/svelte/components/KindAdder.svelte',
  'src/ui/svelte/components/Field.svelte',
  'src/ui/svelte/components/SegmentedControl.svelte',
  'src/ui/svelte/components/Stepper.svelte',
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/RollDataExpressionInput.svelte',
  'src/ui/svelte/components/PickerRowAmount.svelte',
  'src/ui/svelte/components/PickerRowRangeCell.svelte',
  'src/ui/svelte/components/ChoiceGroupAwardHeader.svelte'
]);

// THE ONE TONE MAP the retired status pill's call sites read (issue 1506). THE QUANTITY READINGS
// RIDE WITH IT (issue 1506).
export const STATUS_TONE_RAW_MODULES = Object.freeze([
  'src/ui/svelte/util/statusChipTone.js',
  'src/ui/svelte/util/craftingQuantityReading.js'
]);

// THE MARKS AND NOTICES the design-system pass of issue 1505 closed, as ONE closure.
export const MARKS_AND_NOTICES_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/StatBox.svelte',
  'src/ui/svelte/components/Notice.svelte',
  'src/ui/svelte/components/Callout.svelte',
]);

// The crafting check card's whole compiled closure: its strip, the strip's kicker and chip, and the
// danger notice beneath it (issue 1521).
export const CHECK_CARD_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/Notice.svelte',
  'src/ui/svelte/components/InfoStrip.svelte',
  'src/ui/svelte/apps/crafting/detail/CraftingCheckCard.svelte',
]);

// THE SHARED PRIMITIVES THE PLAYER WINDOW'S TREES RENDER, as ONE closure (issue 1514).
export const PLAYER_APP_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/components/Callout.svelte',
  'src/ui/svelte/components/EmptyState.svelte',
  'src/ui/svelte/components/SegmentedControl.svelte',
  'src/ui/svelte/apps/PlayerViewState.svelte',
  'src/ui/svelte/components/Avatar.svelte',
  'src/ui/svelte/components/FillBar.svelte',
  'src/ui/svelte/components/Meter.svelte',
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/Medallion.svelte',
  'src/ui/svelte/components/Notice.svelte',
  // The identity row every player detail pane leads with (issue 1518), and the primary it draws.
  'src/ui/svelte/apps/PlayerDetailHeader.svelte',
  'src/ui/svelte/components/Button.svelte',
  // The search field, card box and switch the player controls converted onto (issue 1518), and
  // the `Field` its labelled form renders (issue 1782).
  'src/ui/svelte/components/SearchField.svelte',
  'src/ui/svelte/components/Field.svelte',
  'src/ui/svelte/components/InspectorCard.svelte',
  'src/ui/svelte/components/StatusToggle.svelte',
  // The requirement chooser the crafting rail renders (issue 1518), the tile it draws and its well.
  'src/ui/svelte/components/RequirementChooser.svelte',
  'src/ui/svelte/components/SlotTile.svelte',
  'src/ui/svelte/components/Well.svelte',
  // The strip of current values the stamina pool and the check card draw (issue 1521), and its chip.
  'src/ui/svelte/components/InfoStrip.svelte',
  'src/ui/svelte/components/Chip.svelte',
  // The rail's icon variant (issue 1777), and the labelled rows part it imports.
  'src/ui/svelte/components/NavSidebar.svelte',
  'src/ui/svelte/components/NavSidebarRows.svelte',
  // The row the Journal's Active list draws each run through (issue 1778).
  'src/ui/svelte/components/ListRow.svelte',
]);

// The routed ladder's raw closure (issue 2257): its yield mark's art resolution and glyph tint.
export const OUTCOME_LADDER_RAW_MODULES = Object.freeze([
  'src/ui/svelte/util/craftingArtResolution.js',
  'src/ui/svelte/util/craftingImageDefaults.js',
  'src/ui/svelte/util/essenceTint.js',
]);

// The iterative attempt store (issue 3011) and the presenters it words its notices with, which the
// journal store imports. The supply modules are the store's own closure, not only the view's.
export const ITERATIVE_ATTEMPT_RAW_MODULES = Object.freeze([
  'src/systems/iterative/counterRule.js',
  'src/systems/normalize/iterativeRecord.js',
  'src/systems/normalize/iterativeCounterRule.js',
  'src/systems/iterative/sessionSupply.js',
  'src/systems/iterative/iterativeRefusals.js',
  'src/systems/runLifecycleState.js',
  'src/ui/svelte/stores/journalLegacyCommands.js',
  'src/ui/presenters/iterative/iterativeFocusTarget.js',
  'src/ui/presenters/iterative/iterativeMaterials.js',
  'src/ui/presenters/iterative/iterativeNotice.js',
  'src/ui/presenters/iterative/iterativeRefusalCopy.js',
  'src/ui/presenters/iterative/iterativeRuleText.js',
  'src/ui/presenters/iterative/iterativeSupply.js',
  'src/ui/presenters/iterative/iterativeVerdict.js',
]);

// An Iterative Attempt's preflight and what it judges (issue 3088): Character Prerequisites, Action
// Adjustments and the expression, every-session and status phases they read.
export const ITERATIVE_PREFLIGHT_RAW_MODULES = Object.freeze([
  'src/systems/iterative/preflightAttempt.js',
  'src/systems/iterative/iterativeRefusals.js',
  'src/systems/iterative/actionAdjustments.js',
  'src/systems/iterative/attemptPrerequisites.js',
  'src/systems/iterative/expression.js',
  'src/systems/iterative/everySessionPhase.js',
  'src/systems/iterative/workpieceStatusPhase.js',
  'src/systems/characterPrerequisites.js',
  'src/systems/toolCheckBonus.js',
  'src/systems/expressionReader.js',
]);

// The Workpiece view an active iterative run's detail draws (issue 3011): its own parts, a closed
// run's record, the moved crafting yield preview, the primitives they render and their helpers.
export const WORKPIECE_VIEW_RAW_MODULES = Object.freeze([
  ...OUTCOME_LADDER_RAW_MODULES,
  ...ITERATIVE_PREFLIGHT_RAW_MODULES,
  // The route ladder's rows (issue 3013), and what they read.
  'src/models/iterativeStepConfig.js',
  'src/systems/normalize/iterativeCheck.js',
  'src/systems/normalize/checkEvaluation.js',
  'src/systems/iterative/stepTerms.js',
  'src/systems/iterative/circumstanceAdvance.js',
  'src/systems/iterative/counterRule.js',
  'src/systems/normalize/iterativeRecord.js',
  'src/systems/normalize/iterativeCounterRule.js',
  'src/systems/iterative/routing.js',
  'src/systems/normalize/iterativeLibrary.js',
  'src/systems/normalize/iterativeRuleLists.js',
  'src/systems/normalize/iterativeSessionSupply.js',
  'src/systems/normalize/iterativeCircumstances.js',
  'src/systems/iterative/actionCategory.js',
  'src/systems/normalize/iterativeAdjustments.js',
  'src/systems/normalize/iterativeStartRules.js',
  'src/systems/normalize/everySessionEffects.js',
  'src/systems/normalize/workpieceStatuses.js',
  'src/ui/presenters/iterative/iterativeMaterials.js',
  'src/ui/presenters/iterative/iterativeRest.js',
  'src/ui/presenters/iterative/iterativeRoutes.js',
  'src/ui/presenters/iterative/iterativeRuleText.js',
  'src/ui/presenters/iterative/iterativeSupply.js',
  'src/ui/presenters/iterative/iterativeVerdict.js',
  // The statuses row's chips and the status sentences (issue 3089).
  'src/ui/presenters/iterative/workpieceStatuses.js',
  // The circumstance banner's reading (issue 3090).
  'src/ui/presenters/iterative/iterativeCircumstance.js',
  'src/systems/iterative/sessionSupply.js',
  'src/systems/iterative/iterativeRefusals.js',
  'src/config/flags.js',
  // The verdict of a resting step joins the workpiece's own notices.
  'src/ui/presenters/iterative/iterativeNotice.js',
  'src/ui/presenters/iterative/iterativeRestNotice.js',
  'src/ui/presenters/iterative/iterativeRefusalCopy.js',
  // A contributing step start's sentence, each counter its own node (issue 3088).
  'src/ui/presenters/iterative/iterativeStartParts.js',
  'src/utils/checkAdjustmentFormat.js',
  'src/ui/presenters/additionalDicePrompt.js',
  'src/systems/additionalDiceReach.js',
  'src/systems/countEvaluation.js',
  'src/systems/countTriggerReach.js',
  'src/systems/checkEvaluation.js',
  'src/systems/checkTarget.js',
  'src/systems/expressionReader.js',
  'src/ui/svelte/apps/journal/iterative/workpieceBar.js',
  'src/ui/svelte/apps/journal/iterative/workpieceFocus.js',
  'src/ui/presenters/iterative/workpieceStepCard.js',
  'src/ui/presenters/iterative/attemptCheckKind.js',
]);
export const WORKPIECE_VIEW_COMPILED_MODULES = Object.freeze([
  // An action card's material choice (issue 3070).
  'src/ui/svelte/components/ChoiceOptionList.svelte',
  'src/ui/svelte/components/IconButton.svelte',
  'src/ui/svelte/components/SegmentedControl.svelte',
  'src/ui/svelte/components/Pagination.svelte',
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/DataTable.svelte',
  'src/ui/svelte/components/EmptyState.svelte',
  'src/ui/svelte/components/FillBar.svelte',
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/ListRow.svelte',
  'src/ui/svelte/components/Medallion.svelte',
  'src/ui/svelte/components/Meter.svelte',
  'src/ui/svelte/components/OutcomeLadder.svelte',
  'src/ui/svelte/components/RunProgress.svelte',
  'src/ui/svelte/components/StageBars.svelte',
  'src/ui/svelte/components/StageCard.svelte',
  'src/ui/svelte/components/StageNav.svelte',
  'src/ui/svelte/components/Well.svelte',
  'src/ui/svelte/apps/journal/JournalFactRow.svelte',
  'src/ui/svelte/apps/journal/CraftingYieldPreview.svelte',
  'src/ui/svelte/apps/journal/iterative/ActionCard.svelte',
  'src/ui/svelte/apps/journal/iterative/AttemptLedger.svelte',
  // The run notice's evidence, which draws the ledger (issue 3088).
  'src/ui/svelte/apps/journal/RunNoticeEvidence.svelte',
  'src/ui/svelte/apps/journal/iterative/CounterCard.svelte',
  'src/ui/svelte/apps/journal/iterative/CounterSection.svelte',
  // The "Started with" sentence the caption, the started notice and the Preview draw (issue 3088).
  'src/ui/svelte/apps/journal/iterative/StartedSentence.svelte',
  'src/ui/svelte/apps/journal/iterative/SessionSupplyStatus.svelte',
  'src/ui/svelte/apps/journal/iterative/AttemptTable.svelte',
  'src/ui/svelte/apps/journal/iterative/WorkpieceStep.svelte',
  'src/ui/svelte/apps/journal/iterative/WorkpieceStatusRow.svelte',
  // The circumstance banner, a Well and a Chip (issue 3090).
  'src/ui/svelte/apps/journal/iterative/CircumstanceBanner.svelte',
  'src/ui/svelte/apps/journal/iterative/WorkpieceView.svelte',
  'src/ui/svelte/apps/journal/iterative/WorkpieceRecord.svelte',
]);

// The run detail's whole tree, shared by the suites that mount `RunDetail.svelte` itself (issue
// 3011): its shipped stages, actions, history and recovery, and the Workpiece view.
export const RUN_DETAIL_RAW_MODULES = Object.freeze([
  ...WORKPIECE_VIEW_RAW_MODULES,
  'src/ui/svelte/util/rollPromptOrigin.js',
  // Issue 1644: a candidate and its slot tile keep focus across a pending command.
  'src/ui/svelte/util/focusWhenEnabled.js',
  // Issue 1504/1506: the raw closure the shared `<Select>` reaches through `SearchablePopover`.
  ...SEARCHABLE_POPOVER_RAW_MODULES,
  ...FOUNDRY_BRIDGE_RAW_MODULES,
  ...LOCALIZE_OR_RAW_MODULES,
  // Issue 1648: the shared authority-refusal wording the Journal panels and stores read.
  'src/ui/presenters/journalRunReasons.js',
  'src/ui/svelte/util/listReorderAnnouncement.js',
  'src/ui/svelte/util/formatDuration.js',
  'src/ui/presenters/worldTimeLabel.js',
  'src/systems/foundryCalendar.js',
  'src/ui/presenters/runStageAnchor.js',
  'src/ui/svelte/apps/journal/journalRunStatus.js',
  'src/ui/svelte/apps/journal/historyPresentation.js',
  // Issue 1773: a reward row's glyph, and the award face's rows.
  'src/ui/presenters/resultKindGlyphs.js',
  'src/ui/svelte/apps/journal/runStateNotice.js',
  'src/ui/presenters/awardChoiceRows.js',
  'src/ui/svelte/apps/journal/runDetailPresentation.js',
  // The roll line signs an executed margin with the shared formatter (issue 2005).
  'src/utils/checkAdjustmentFormat.js',
  'src/utils/scalars.js',
  'src/systems/runLifecycleState.js',
  'src/ui/svelte/apps/journal/stageHeading.js',
  'src/ui/svelte/apps/journal/runRecovery.js',
  // Issue 1506: the run's status is a `<Chip>` now.
  ...STATUS_TONE_RAW_MODULES,
]);
export const RUN_DETAIL_COMPILED_MODULES = Object.freeze([
  ...WORKPIECE_VIEW_COMPILED_MODULES,
  // Issue 1506: the journal's status pill retired into the shared chip.
  ...SEARCHABLE_POPOVER_COMPILED_MODULES,
  ...PLAYER_APP_COMPILED_MODULES,
  'src/ui/svelte/components/IconButton.svelte',
  'src/ui/svelte/components/InspectorCard.svelte',
  'src/ui/svelte/components/Stepper.svelte',
  'src/ui/svelte/components/RadioCardGroup.svelte',
  'src/ui/svelte/components/RunActionBar.svelte',
  'src/ui/svelte/components/Button.svelte',
  'src/ui/svelte/components/SlotTile.svelte',
  'src/ui/svelte/components/SlotRow.svelte',
  'src/ui/svelte/components/ChoiceOptionList.svelte',
  'src/ui/svelte/components/EssencePool.svelte',
  'src/ui/svelte/components/YieldScale.svelte',
  'src/ui/svelte/apps/journal/JournalCard.svelte',
  'src/ui/svelte/apps/journal/StepTimeline.svelte',
  'src/ui/svelte/apps/journal/StepDetails.svelte',
  'src/ui/svelte/apps/journal/TimeRemainingBox.svelte',
  'src/ui/svelte/apps/journal/ActionsPanel.svelte',
  'src/ui/svelte/apps/journal/RunDetail.svelte', 'src/ui/svelte/apps/journal/GatheringYieldPreview.svelte', 'src/ui/svelte/apps/journal/RunSummary.svelte', 'src/ui/svelte/apps/journal/StageFutureInputs.svelte',
  'src/ui/svelte/apps/journal/RunAwardChoice.svelte',
  'src/ui/svelte/apps/journal/HistoricalRunDetail.svelte',
  'src/ui/svelte/apps/journal/RecoveryEvidence.svelte',
  'src/ui/svelte/apps/journal/ThisRun.svelte',
]);

// The gathering find section (issue 1644): the shared scale, its rows, the one disclosure beneath
// them and the per-drop breakdown it opens.
export const GATHERING_DROPS_COMPILED_MODULES = Object.freeze([
  'src/ui/svelte/components/ListRow.svelte',
  'src/ui/svelte/components/YieldScale.svelte',
  'src/ui/svelte/components/RowDisclosure.svelte',
  'src/ui/svelte/apps/gathering/GatheringDropModifiers.svelte',
  'src/ui/svelte/apps/gathering/GatheringTaskDrops.svelte',
]);

// The raw `.js` modules the player Crafting tab tree needs in a mounted test.
/** `src/systems/checkTarget.js` and its import closure. */
export const CHECK_TARGET_RAW_MODULES = Object.freeze([
  'src/systems/checkTarget.js',
  'src/systems/checkEvaluation.js',
  'src/systems/expressionReader.js',
  'src/systems/normalize/checkEvaluation.js',
  'src/utils/localizeWithFallback.js',
]);

/** The result boxes' executed check evidence rows (issue 2005) and their import closure. */
export const CHECK_EVIDENCE_RAW_MODULES = Object.freeze([
  'src/ui/presenters/checkEvidenceRows.js',
  // A count check's rows and its die tiles (issue 2006).
  'src/ui/presenters/countEvidenceRows.js',
  'src/ui/presenters/countDiceTiles.js',
  'src/ui/presenters/htmlEscape.js',
  'src/ui/svelte/apps/crafting/rollPromptTarget.js',
  // The count line the prompt target settles through the router and the pool floor (issue 2006).
  'src/systems/checkModifierRouter.js',
  'src/systems/countEvaluation.js',
  ...CHECK_TARGET_RAW_MODULES,
  'src/utils/fillPlaceholders.js',
  'src/ui/svelte/apps/manager/checks/checkAdjustmentLabel.js',
  'src/utils/checkAdjustmentFormat.js',
  'src/utils/scalars.js',
]);

/**
 * The additional-dice notice the player stores and views raise (issue 2008): the prompt presenter
 * and the prompt-safe reach leaf it words refusals through. Their remaining closure is
 * `CHECK_EVIDENCE_RAW_MODULES`, which every list spreading this one also carries.
 */
export const ADDITIONAL_DICE_NOTICE_RAW_MODULES = Object.freeze([
  'src/ui/presenters/additionalDicePrompt.js',
  'src/ui/presenters/journalRunReasons.js',
  'src/systems/additionalDiceReach.js',
  'src/systems/countTriggerReach.js',
]);

// The iterative recipe's Crafting-tab face (issue 3011) and the check formula display the listing
// builder delegates to: what `CraftingListingBuilder` imports to project a workpiece's goal and run.
export const ITERATIVE_CRAFTING_FACE_RAW_MODULES = Object.freeze([
  'src/ui/presenters/craftingFormulaDisplay.js',
  'src/ui/presenters/iterative/iterativeCraftingFace.js',
  'src/ui/presenters/iterative/iterativeWorkpieceKicker.js',
  'src/ui/presenters/craftingBrowseStatus.js',
  'src/ui/presenters/iterative/iterativeCounters.js',
  'src/ui/presenters/iterative/iterativeLabels.js',
  'src/ui/presenters/iterative/iterativeRuleText.js',
  'src/ui/presenters/iterative/iterativeRunRead.js',
  'src/models/iterativeStepConfig.js',
  'src/systems/normalize/iterativeCheck.js',
  'src/systems/normalize/checkEvaluation.js',
  'src/systems/iterative/stepTerms.js',
  'src/systems/iterative/counterRule.js',
  'src/systems/normalize/iterativeRecord.js',
  'src/systems/normalize/iterativeCounterRule.js',
  'src/systems/iterative/iterativeStepState.js',
  ...ITERATIVE_PREFLIGHT_RAW_MODULES,
  // The requirements a not-started face judges, on live roll data over the read union (issue 3088).
  'src/systems/characterLibraries.js',
  'src/systems/checkTarget.js',
  'src/systems/checkEvaluation.js',
  'src/utils/localizeWithFallback.js',
  'src/systems/normalize/iterativeLibrary.js',
  'src/systems/normalize/iterativeRuleLists.js',
  'src/systems/normalize/iterativeSessionSupply.js',
  'src/systems/normalize/iterativeCircumstances.js',
  'src/systems/iterative/actionCategory.js',
  'src/systems/normalize/iterativeAdjustments.js',
  'src/systems/normalize/iterativeStartRules.js',
  'src/systems/normalize/everySessionEffects.js',
  'src/systems/normalize/workpieceStatuses.js',
]);

export const CRAFTING_APP_RAW_MODULES = Object.freeze([
  ...ITERATIVE_CRAFTING_FACE_RAW_MODULES,
  // Issue 1504: the raw closure the shared `<Select>` reaches through `SearchablePopover`, spread
  // from the roster above rather than copied so the two cannot drift.
  ...SEARCHABLE_POPOVER_RAW_MODULES,
  // The progressive bodies localize through `localizeOr`; its two leaves are also the `APP_LOCALIZER`
  // copy's, which `Pagination` reads (issue 2646).
  ...LOCALIZE_OR_RAW_MODULES,
  'src/ui/svelte/util/craftingImageDefaults.js',
  // The art decision the retired `CraftingThumb` owned (issue 1506), now a pure leaf every
  // converted tile reads.
  'src/ui/svelte/util/craftingArtResolution.js',
  // Issue 1644: the stack picker's candidates keep focus across a pending command.
  'src/ui/svelte/util/focusWhenEnabled.js',
  'src/ui/svelte/util/essenceIcons.js',
  // The essence colour fold (issue 1036).
  'src/ui/svelte/util/essenceTint.js',
  'src/ui/svelte/util/foundryIconVocabulary.js',
  'src/ui/svelte/util/foundryIconCatalogue.js',
  'src/ui/svelte/util/foundryIconCatalogue.json',
  'src/ui/svelte/util/craftingRecipeStatus.js',
  // THE ONE TONE MAP (issue 1506), spread from its own roster rather than copied.
  ...STATUS_TONE_RAW_MODULES,
  // Issue 1648: the authority-refusal wording `craftingStore` falls back to when a craft is refused
  // with a `reason` and no `message`.
  'src/ui/presenters/journalRunReasons.js',
  'src/ui/svelte/util/ingredientOptionStatus.js',
  // The requirement rail's pure slot/consumption-plan projection (issue 917).
  'src/ui/svelte/util/requirementSlots.js',
  // The pool's surplus per essence, which the pool and the consumption plan both state.
  'src/ui/svelte/apps/crafting/detail/essenceOvershoot.js',
  // RecipeDetailHeader surfaces the recipe's authored craft duration pre-craft (issue 846) via this
  // formatter.
  'src/ui/svelte/util/recipeDuration.js',
  'src/systems/characterLibraries.js',
  'src/ui/presenters/CraftingListingBuilder.js',
  'src/ui/presenters/resultOutputRows.js',
  // Issue 1773: a reward row's glyph and its unit's display name, and the choice-group shape.
  'src/ui/presenters/resultKindGlyphs.js',
  'src/utils/choiceGroupShape.js',
  'src/systems/currencyProfile.js',
  'src/utils/randomId.js',
  'src/config/currencyPresets.js',
  // Issue 2005: the check card's roll-under or character-value target line.
  'src/ui/presenters/checkDescriptor.js',
  // Issue 2006: a count card's successes needed, read as the engine reads it.
  'src/systems/countCheck.js',
  // Issue 2139: whether the check refuses the character, which the browse status reads.
  'src/systems/craftingCheckRefusal.js',
  'src/ui/presenters/heldToolBonus.js',
  // Same rule, issue 1091: the browse-status vocabulary and its precedence rule moved out of the
  // builder into an import-free leaf so #1091's summary projection can share them without pulling
  // the builder in.
  'src/ui/presenters/craftingBrowseStatus.js',
  // Same rule, issue 1055: the builder resolves the displayed check formula through the
  // SAME check-modifier context the engine rolls, so it imports the resolver.
  'src/systems/checkModifierResolver.js',
  'src/systems/checkModifierRouter.js',
  // Issue 2003: the builder reads the check evaluation to hide the DC chip off sum/over/fixed.
  ...CHECK_TARGET_RAW_MODULES,
  // Issue 2004: it resolves a count check's pool for the formula line it shows.
  'src/systems/countEvaluation.js',
  // …and issue 1094 gave that resolver its first two imports, so one entry no longer suffices.
  'src/systems/toolCheckBonus.js',
  'src/utils/craftingCheckExpression.js',
  // …and issue 1118 a FOURTH: the resolver ranks a rolling modifier by the deterministic average
  // this import-free leaf computes, which is also what tells it that a modifier rolls at all.
  'src/utils/rollExpressionAverage.js',
  'src/utils/rollFormulaRollability.js',
  // Issue 1095 gave it a third: `resolveActiveSalvageCheckFormula` delegates to the ONE salvage
  // `(mode, checkUsable)` derivation rather than re-deriving the pair.
  'src/systems/salvageCheckUsability.js',
  'src/utils/checkModifierPicks.js',
  // Same rule, issue 917: the builder now shares its step->recipe view projection and
  // its active-run step read with CraftingEngine through this import-free leaf, so it
  // must be copied alongside the builder.
  'src/systems/stepRecipeView.js',
  // Same rule, issue 1075: the builder's SUMMARY phase projects each browsable recipe through
  // #1091's canonical summary, which reads held quantities from #1077's per-pass inventory
  // snapshot.
  'src/ui/presenters/summaryProjection.js',
  'src/ui/presenters/summaryToolPresence.js',
  'src/utils/componentCategories.js',
  // #1663: the ONE implementation behind both category shims; imports nothing.
  'src/utils/categoryNormalization.js',
  'src/systems/inventorySnapshot.js',
  'src/utils/itemEssences.js',
  'src/config/flags.js',
  'src/systems/itemStackQuantity.js',
  'src/config/stackQuantityPathPresets.js',
  'src/utils/objectPath.js',
  // Same rule, issue 1228: the builder no longer calls `buildInventorySnapshot` directly.
  'src/systems/passInventorySnapshot.js',
  'src/utils/sourceUuid.js',
  'src/utils/definitionIndex.js',
  'src/utils/sourceReferenceUnion.js',
  // CraftingListingBuilder imports these category helpers (issue 514); the builder is already in
  // the mounted graph, so this transitive dep must be copied too or the mounted crafting tests hang
  // (# cancelled).
  'src/utils/recipeCategories.js',
  // Same rule, issue 651: the builder now derives each progressive stage's cumulative "reached at
  // >=N" threshold through this helper.
  'src/utils/progressiveStageThresholds.js',
  // The player's stored stage order is reconciled against the authored list here.
  'src/utils/progressiveResultOrder.js',
  // Same rule, issue 1286: both progressive read-models attach each stage's player complication
  // forecast through this leaf, and `inventoryStore` marks the fired tense with its sibling export.
  'src/utils/progressiveStageComplications.js',
  'src/utils/complicationPlan.js',
  'src/utils/componentComplications.js',
  // Same rule, issue 1370: `CraftingListingBuilder` and `inventorySnapshot` no longer read
  // `system.components` directly.
  'src/systems/scopedEntityReads.js',
  'src/systems/componentScope.js',
  'src/systems/essenceScope.js',
  'src/systems/toolScope.js',
  'src/systems/SettingsBackedStore.js',
  'src/systems/scopedDefinitionStore.js',
  'src/utils/scalars.js',
  'src/systems/scopedDefinitions.js',
  'src/systems/worldScopeEntityGrouping.js',
  'src/ui/svelte/actions/dismissOnOutsideClick.js',
  // Issue 2053: the Craft button records the window a roll prompt opens in.
  'src/ui/svelte/util/rollPromptOrigin.js',
  // Issue 2008: `craftingStore` words a refused additional-dice choice through the prompt presenter.
  ...ADDITIONAL_DICE_NOTICE_RAW_MODULES,
  ...CHECK_EVIDENCE_RAW_MODULES
]);

// Every transitive `.svelte` module in the player Crafting tab tree (plus the shared Pagination
// component RecipeBrowser reuses).
export const CRAFTING_APP_COMPILED_MODULES = Object.freeze([
  ...PAGINATION_COMPILED_MODULES,
  // Restated as a literal: the allowlist guard follows one spread level, and this list is itself
  // spread by its callers.
  'src/ui/svelte/components/SegmentedControl.svelte',
  // Select's own compiled closure (issue 1504), spread rather than copied: the crafting browser's
  // category and system filters are `<Select>`s, so this PLAYER-app list reaches `Select`, `Field`,
  // `SearchablePopover`, the `Button` `SearchablePopover` renders its trigger through (issue
  // 1371), and the `Chip`/`EmptyState` pair the popover's list renders.
  ...SELECT_COMPILED_MODULES,
  // The manager's icon-only push-button (issue 1422).
  'src/ui/svelte/components/IconButton.svelte',
  // The search field and the card box the crafting controls converted onto (issue 1518).
  'src/ui/svelte/components/SearchField.svelte',
  'src/ui/svelte/components/InspectorCard.svelte',
  // The shared numeric stepper the essence pool's per-carrier rows are built on (issue 917).
  'src/ui/svelte/components/Stepper.svelte',
  // The two marks this tree reaches (issue 1505): the eyebrow nine `detail/` components render, and
  // the figure box the Shopping list's summary cards are, which composes that eyebrow.
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/StatBox.svelte',
  // The ONE art tile (issue 1506).
  'src/ui/svelte/components/Medallion.svelte',
  'src/ui/svelte/apps/crafting/RecipeListRow.svelte',
  'src/ui/svelte/apps/crafting/RecipeBrowser.svelte',
  'src/ui/svelte/apps/crafting/CraftButton.svelte',
  'src/ui/svelte/apps/crafting/RecipeDetailHeader.svelte',
  'src/ui/svelte/apps/crafting/detail/IngredientSetSelector.svelte',
  // Its route comparison (issue 1778), and the fieldset that group draws, flat for the guard below.
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/RadioCardGroup.svelte',
  'src/ui/svelte/components/Field.svelte',
  'src/ui/svelte/apps/crafting/detail/IngredientOptionSelector.svelte',
  // Issue 1644: the stack picker adapts the shared candidate radiogroup.
  'src/ui/svelte/components/ChoiceOptionList.svelte',
  'src/ui/svelte/apps/crafting/detail/CraftingCheckCard.svelte',
  // The check card is a strip of current values (issue 1521).
  'src/ui/svelte/components/InfoStrip.svelte',
  'src/ui/svelte/apps/crafting/detail/IoTable.svelte',
  // Its essence, tool and output groups' table (issue 1782).
  'src/ui/svelte/components/DataTable.svelte',
  // IoTable is the requirement surface's composition root (issue 917) and renders these; the
  // rail renders the shared chooser, which draws the shared slot tile.
  'src/ui/svelte/apps/crafting/detail/RequirementRail.svelte',
  'src/ui/svelte/components/RequirementChooser.svelte',
  'src/ui/svelte/components/SlotTile.svelte',
  'src/ui/svelte/components/Well.svelte',
  'src/ui/svelte/apps/crafting/detail/EssencePoolPanel.svelte',
  // The shared pool the panel adapts (issue 1644).
  'src/ui/svelte/components/EssencePool.svelte',
  'src/ui/svelte/apps/crafting/detail/ConsumptionPlanPanel.svelte',
  // The one "N Radiant" contribution chip both of the two panels above render. They
  // are already listed, so omitting this HANGS every mounted crafting suite.
  'src/ui/svelte/apps/crafting/detail/EssenceContribution.svelte',
  'src/ui/svelte/apps/crafting/detail/OutcomeTierTable.svelte',
  // The shared ladder the table above adapts (issue 1644), and the row the recipe list draws.
  'src/ui/svelte/components/OutcomeLadder.svelte',
  'src/ui/svelte/components/ListRow.svelte',
  'src/ui/svelte/apps/crafting/detail/RollResultBox.svelte',
  // Issue 1773: the one award pill the three above render.
  'src/ui/svelte/apps/crafting/detail/AwardPill.svelte',
  'src/ui/svelte/apps/crafting/detail/CheckEvidenceRows.svelte',
  'src/ui/svelte/components/DiceTiles.svelte',
  'src/ui/svelte/apps/journal/JournalFactRow.svelte',
  'src/ui/svelte/apps/crafting/detail/RecipeBodyShell.svelte',
  'src/ui/svelte/apps/crafting/detail/SimpleRecipeBody.svelte',
  // SimpleRecipeBody renders this for an explicit multi-step recipe (issue 765).
  'src/ui/svelte/apps/crafting/detail/StepRequirementsList.svelte',
  'src/ui/svelte/apps/crafting/detail/IngredientRoutedBody.svelte',
  'src/ui/svelte/apps/crafting/detail/RoutedByCheckBody.svelte',
  'src/ui/svelte/apps/crafting/detail/ProgressiveBody.svelte',
  'src/ui/svelte/apps/crafting/detail/IterativeRecipeBody.svelte',
  // ProgressiveBody's stage list (issue 651): the shared list and the row and band it composes.
  'src/ui/svelte/components/SortableList.svelte',
  'src/ui/svelte/apps/crafting/detail/ProgressiveStageRow.svelte',
  'src/ui/svelte/apps/crafting/detail/ProgressiveStageBand.svelte',
  // The per-stage complication band (issue 1286).
  'src/ui/svelte/apps/manager/ComplicationSummaryRow.svelte',
  'src/ui/svelte/components/RowDisclosure.svelte',
  'src/ui/svelte/apps/crafting/RecipeDetail.svelte',
  'src/ui/svelte/apps/crafting/ShoppingList.svelte',
  'src/ui/svelte/apps/crafting/RunSummaryPanel.svelte',
  'src/ui/svelte/apps/crafting/ComponentSourcesBar.svelte',
  // Its sources picker (issue 1782).
  'src/ui/svelte/components/SetPicker.svelte',
  // The ONE not-yet-ready chrome the five player views draw (issue 1514). `CraftingView` below
  // renders the composition, so this roster is where the crafting suites acquire it.
  'src/ui/svelte/components/Callout.svelte',
  'src/ui/svelte/apps/PlayerViewState.svelte',
  // What the Crafting tab reaches as of issue 1514's crafting phase.
  'src/ui/svelte/components/EmptyState.svelte',
  'src/ui/svelte/components/Avatar.svelte',
  'src/ui/svelte/components/FillBar.svelte',
  'src/ui/svelte/components/Meter.svelte',
  'src/ui/svelte/components/Notice.svelte',
  // The identity row `RecipeDetailHeader` composes (issue 1518).
  'src/ui/svelte/apps/PlayerDetailHeader.svelte',
  'src/ui/svelte/apps/crafting/CraftingView.svelte'
]);

/**
 * Full lifecycle harness for a single mounted Svelte component test file.
 *
 * @param {string} args.tmpPrefix mkdtemp prefix (e.g. 'fabricate-x-')
 * @param {string[]} [args.rawModules] repo-relative `.js` modules copied verbatim
 * @param {string[]} [args.compiledModules] repo-relative `.svelte` modules to compile
 * @param {string} args.componentPath repo-relative `.svelte` of the component under test
 * @param {string} [args.rootClass] application root class the mount target carries, for a component
 * whose production host is not the manager (see `mount()` below)
 */
export function createMountedComponentHarness({ repoRoot, tmpPrefix, rawModules: declaredRawModules = [], compiledModules: declaredCompiledModules = [], runeModules: declaredRuneModules = [], componentPath, rootClass = 'fabricate-manager' }) {
  const paths = [...declaredCompiledModules, componentPath];
  const isRaw = (module) => module.endsWith('.js') && !module.endsWith('.svelte.js');
  const rawModules = [...declaredRawModules, ...impliedModules(paths, declaredRawModules, isRaw)];
  const runeModules = [
    ...declaredRuneModules,
    ...impliedModules(paths, declaredRuneModules, (module) => module.endsWith('.svelte.js')),
  ];
  const compiledModules = [
    ...declaredCompiledModules,
    ...impliedModules(paths, declaredCompiledModules, (module) => !module.endsWith('.js')),
  ];
  let tempRoot = null;
  let mounted = null;
  let target = null;
  let Component = null;
  const { writeCompiledSvelte, writeRawModule, writeCompiledModule } = createSvelteCompiler(repoRoot, () => tempRoot);

  return {
    async setup() {
      validateMountedComponentDependencies({ repoRoot, rawModules, runeModules, compiledModules, componentPath });
      setupDOM();
      installComponentTestGlobals();
      tempRoot = mkdtempSync(join(tmpdir(), tmpPrefix));
      symlinkSync(resolve(repoRoot, 'node_modules'), join(tempRoot, 'node_modules'), 'junction');
      for (const modulePath of rawModules) writeRawModule(modulePath);
      for (const runeModule of runeModules) writeCompiledModule(runeModule);
      for (const componentModule of compiledModules) writeCompiledSvelte(componentModule);
      const imported = await import(pathToFileURL(join(tempRoot, `${componentPath}.js`)).href);
      Component = imported.default;
    },
    // Import a compiled runes `.svelte.js` module from the harness temp tree so a test can build a
    // REAL store that shares the mounted component's signal runtime.
    async loadRuneModule(modulePath) {
      return import(pathToFileURL(join(tempRoot, `${modulePath}.js`)).href);
    },
    // The same for a declared raw module, so a test reads the module state the mounted tree writes.
    loadRawModule: (modulePath) => import(pathToFileURL(join(tempRoot, modulePath)).href),
    teardown() {
      if (mounted) { mounted.$destroy(); mounted = null; }
      if (target) { target.remove(); target = null; }
      teardownDOM();
      if (tempRoot) { rmSync(tempRoot, { recursive: true, force: true }); tempRoot = null; }
    },
    // `context` is the Svelte context map a Fabricate root mounts its tree with (issue 2454);
    // `ownerDocument` is the document the target is made in, a second window's for a detached one.
    async mount(props = {}, { context, ownerDocument = document } = {}) {
      // Cross a macrotask boundary BEFORE building the next tree.
      await new Promise((resolve) => setImmediate(resolve));
      target = ownerDocument.createElement('div');
      // THE MOUNT TARGET IS AN APPLICATION ROOT (issue 1466).
      target.className = rootClass;
      ownerDocument.body.appendChild(target);
      mounted = createClassComponent({ component: Component, target, props, context });
      flushSync();
      await tick();
      flushSync();
      return target;
    },
    async setProps(props) {
      if (!mounted) throw new Error('Cannot update props before mounting a component');
      mounted.$set(props);
      flushSync();
      await tick();
      flushSync();
      return target;
    },
    remount() {
      if (mounted) { mounted.$destroy(); mounted = null; }
      if (target) { target.remove(); target = null; }
    },
    get target() { return target; },
    // The mounted instance, so a suite can call a component's `export function` — the seam an
    // application shell reaches for when it must act while the mount target is still connected
    // (`disposeBeforeRemoval`).
    get component() { return mounted; }
  };
}
