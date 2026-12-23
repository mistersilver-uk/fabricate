/**
 * String-shape coverage for the GM Manage Interactables app
 * + root, mirroring the `interactable-browser-app.test.js` convention (the Svelte
 * components are not compiled in the Node test runner, so we assert their source
 * shape). The pure decisions (scene-scan rows, promote) are unit-tested directly
 * under tests/canvas/regions/.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SMOKE_SOURCE,
  assertLocatorsEmitted,
  emittingHalfOf,
  prefixedTokensIn,
} from '../helpers/interactablesSmokeLocators.js';
import {
  MANAGE_PANEL_CONTRACT,
  assertWindowContract,
} from '../helpers/interactablesWindowContract.js';
import { componentAstOf } from '../helpers/parsedSource.js';
import { defineStructureContract } from '../helpers/structureContract.js';
import { attributeNames, importsModule, rendersComponent } from '../helpers/svelteStructureContract.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const appSource = readFileSync(
  resolve(__dirname, '../../src/ui/InteractablesManagerApp.svelte.js'),
  'utf8'
);
const rootSource = readFileSync(
  resolve(__dirname, '../../src/ui/svelte/apps/interactables/InteractablesManagerRoot.svelte'),
  'utf8'
);

/** The row's chip strip, which the root renders as one component. */
const CHIPS_FILE = 'src/ui/svelte/apps/interactables/InteractableRowChips.svelte';

/** The shared radio primitive this panel's three fieldsets use. */
const segmentedSource = readFileSync(
  resolve(__dirname, '../../src/ui/svelte/components/SegmentedControl.svelte'),
  'utf8'
);
const selectSource = readFileSync(
  resolve(__dirname, '../../src/ui/svelte/components/Select.svelte'),
  'utf8'
);

describe('InteractablesManagerApp singleton window', () => {
  defineStructureContract(
    'names a row source through the shared label resolver',
    { file: 'src/ui/InteractablesManagerApp.svelte.js', member: '_resolveSourceLabel' },
    {
      calls: ['resolveInteractableSourceLabel'],
      callsNo: ['listSystemTools', 'listSystemComponents'],
      callsWith: [['resolveInteractableSourceLabel', 'system']],
    }
  );

  it('is an ApplicationV2 + SvelteApplicationMixin app keyed by a stable id', () => {
    assert.ok(appSource.includes('SvelteApplicationMixin('), 'uses the SvelteApplicationMixin');
    assert.ok(appSource.includes('foundry.applications.api.ApplicationV2'), 'extends ApplicationV2');
    assert.ok(
      appSource.includes('static SVELTE_COMPONENT = InteractablesManagerRoot'),
      'mounts the manager root'
    );
    assert.ok(appSource.includes("id: 'fabricate-interactables-manager'"), 'stable window id');
    assert.ok(
      appSource.includes(
        "classes: ['fabricate', 'fabricate-interactables-manager', 'fabricate-app']"
      ),
      'carries the namespaced app-root class for the CSS gate, plus the shared `fabricate-app` ' +
        'area class, set at the FRAME. The area class is what `resolveOverlayHost` ' +
        'walks to, so a converted control that portals a panel lands inside this window instead ' +
        'of on `<body>`; putting it on the Svelte root would satisfy a source reader while ' +
        'resolving a non-positioned host. It carries no size floor — that is on ' +
        '`fabricate-app-window`, which only the player window emits.'
    );
  });

  it('tracks a single shared instance and re-focuses on show() with the V13 re-entrancy guard', () => {
    assert.ok(appSource.includes('static _instance = null'), 'tracks a single instance');
    assert.ok(appSource.includes('static _renderPromise = null'), 'tracks an in-flight render');
    assert.ok(appSource.includes('static async show()'), 'exposes a static show()');
    assert.ok(appSource.includes('existing.bringToFront()'), 're-show brings the existing window to front');
    const newIdx = appSource.indexOf('new InteractablesManagerApp()');
    const guardIdx = appSource.indexOf('if (existing) {');
    assert.ok(newIdx > guardIdx, 'the only construct sits after the existing-instance guard');
  });

  it('clears the singleton on close() and the _onClose safety net', () => {
    assert.ok(appSource.includes('InteractablesManagerApp._instance = null;'), 'clears the singleton');
    assert.ok(appSource.includes('_onClose(options)'), 'has the _onClose safety net');
  });

  it('self-registers via the app factory (no static import chain into Node tests)', () => {
    assert.ok(
      appSource.includes('registerInteractablesManagerApp(InteractablesManagerApp)'),
      'registers with the factory'
    );
  });

  it('builds list rows through the pure scene-scan helper (reuse, no reinvented scan)', () => {
    assert.ok(appSource.includes("import { scanSceneInteractables }"), 'imports the pure scene-scan');
    assert.ok(appSource.includes('scanSceneInteractables(scene, {'), 'listRows delegates to the scan');
    assert.ok(
      appSource.includes('resolveSourceLabel:') && appSource.includes('resolveVisualResolved:'),
      'injects the source-label + visual-resolution lookups'
    );
    assert.ok(
      appSource.includes('resolveLinkedVisual(system, { scene }) !== null'),
      'marker status resolves the live linked visual'
    );
  });

  it('opens the rich config from the list (the missing entry point) by ref', () => {
    assert.ok(
      appSource.includes('getInteractableConfigAppClass().show({ ref })'),
      'openConfig opens the existing rich editor by ref'
    );
  });

  it('jumps to a region via the canvas pan (reusing the shape-centre pan)', () => {
    assert.ok(appSource.includes('jumpToRegion:'), 'exposes a jump seam');
    assert.ok(appSource.includes('canvas?.animatePan?.('), 'jump pans the canvas to the region centre');
  });

  it('routes delete through services.confirmDialog (DialogV2.confirm), never globalThis.confirm()', () => {
    assert.ok(appSource.includes('await confirmDialog('), 'delete confirms through the DialogV2 bridge');
    assert.ok(!appSource.includes('globalThis.confirm('), 'never calls globalThis.confirm()');
  });

  it('routes delete through the provenance-aware plan/execute helpers, never a bare region.delete', () => {
    assert.ok(
      appSource.includes('planRowRemoval(region, behavior)'),
      'delete decides scope via the one row-removal plan Config and removeInteractable share'
    );
    assert.ok(
      /final = planRowRemoval\(region, behavior\);\s*const \{ removed, markerRemoved \} = await executeInteractableRemoval\(region, final\.plan, \{\s*madeMarker: final\.madeMarker,?\s*\}\)/.test(appSource),
      'delete plans again after the confirm and applies that plan, then the made marker'
    );
    assert.ok(
      !appSource.includes('region.delete?.()'),
      'never wholesale-deletes the region directly (would destroy a promoted user region)'
    );
    assert.ok(
      appSource.includes('deletionPromptSuffix(plan, madeMarker)'),
      'confirm copy tells the GM whether the region or only the behaviour is removed'
    );
  });

  it('promotes through the pure decision + the SHARED behaviour-system builder (no second builder)', () => {
    assert.match(appSource, /import \{[^}]*\bdecidePromoteRegion\b[^}]*\}/, 'imports the pure promote decision');
    assert.ok(appSource.includes('decidePromoteRegion({'), 'promote delegates to the pure decision');
    assert.ok(appSource.includes('decidePromoteExtension({'), "a kind's entry takes its own decision");
    assert.ok(
      appSource.includes('buildBehaviorSystem: (spawn) => buildInteractableBehaviorSystem(spawn)'),
      'promotion uses the same buildInteractableBehaviorSystem builder'
    );
    assert.ok(
      appSource.includes('attachPromotedBehavior(region, decision.behaviorSystem)'),
      'attaches the behaviour to the existing (any-shape) region, and writes nothing else to it'
    );
  });

  it('runs the gathering-task environment-resolution precedence for a task promotion', () => {
    assert.ok(appSource.includes("import { resolveDropEnvironment }"), 'imports the env precedence');
    assert.ok(appSource.includes('resolveDropEnvironment({'), 'resolves the env via the shared precedence');
    assert.ok(appSource.includes("import { promptDropEnvironment }"), 'reuses the env dialog edge');
  });

  it('creates the optional promote marker via the existing recreate-tile/drawing seams', () => {
    assert.ok(
      appSource.includes('recreateLinkedTile') && appSource.includes('recreateLinkedDrawing'),
      'reuses the existing recreate seams for the marker'
    );
    assert.ok(
      appSource.includes('applyBehaviorUpdate: applyInteractableBehaviorUpdate'),
      'marker recreate writes the linkedVisual ref back via the active-GM edge'
    );
  });

  it("reads a companion's rows and kinds from the registry, and gives its marker the entry's options", () => {
    assert.ok(
      appSource.includes('const reader = createKindReader();') &&
        appSource.includes('describeExtension: ({ system }) => describeExtensionRow(system, { reader })'),
      'each extension row reads its kind and entry, through one reader per listing'
    );
    assert.ok(
      appSource.includes('listExtensionKinds: () => interactableExtensions.listKindSections()'),
      'the promote picker lists every registered kind'
    );
    assert.equal(
      appSource.match(/\.\.\.kindMarker \}/g)?.length ?? 0,
      2,
      "both promote markers take the entry's texture and markerHidden"
    );
  });

  it('reuses the SHARED browser source enumeration (Tools + Gathering Tasks) for the picker', () => {
    assert.ok(
      appSource.includes("from './interactableSourceLibrary.js'"),
      'imports the same shared source enumeration the browser uses'
    );
    assert.ok(
      appSource.includes('listSystems: () => listSystemOptions(this._sourceDeps())'),
      'listSystems delegates to the shared system enumeration'
    );
    assert.ok(
      appSource.includes('listToolsForSystem: (systemId) => listToolSourceOptions(this._sourceDeps(), systemId)'),
      'the promote Tool picker delegates to the shared Tool enumeration (the No-sources fix)'
    );
    assert.ok(
      appSource.includes('listTasksForSystem: (systemId) => listTaskSourceOptions(this._sourceDeps(), systemId)'),
      'the promote Task picker delegates to the shared Task enumeration'
    );
    assert.ok(
      appSource.includes('getGatheringConfig: () => getSetting(SETTING_KEYS.GATHERING_CONFIG)'),
      'the shared deps bag wires the persisted gathering config for Tasks'
    );
  });

  it('gates every mutating seam on GM', () => {
    assert.ok(appSource.includes('_assertGM()'), 'mutating seams assert GM');
    assert.ok(appSource.includes("game?.user?.isGM === true"), 'GM gate reads the live user');
  });
});

describe('InteractablesManagerRoot body', () => {
  // Table-driven source-shape assertions.
  const expectAll = (pairs) => {
    for (const [needle, label] of pairs) {
      assert.ok(rootSource.includes(needle), label);
    }
  };

  it('reads everything through the injected services bag (no duplicate data access)', () => {
    expectAll([
      ['services?.listRows?.()', 'rows via services'],
      ['services?.listRegions?.()', 'regions via services'],
      ['services?.listSystems?.()', 'systems via services'],
      ['services?.listToolsForSystem?.(', 'tools via services'],
      ['services?.listTasksForSystem?.(', 'tasks via services'],
    ]);
  });

  it('renders each row with a name', () => {
    expectAll([['row.name', 'row name']]);
  });

  it('each row exposes keyboard-actionable open-config / jump / delete buttons', () => {
    expectAll([
      ['openConfig(row.ref)', 'open config action'],
      ['jump(row.ref)', 'jump action'],
      ['remove(row.ref)', 'delete action'],
      ['FABRICATE.Canvas.Manage.OpenConfig', 'localized open-config label'],
      ['FABRICATE.Canvas.Manage.JumpToRegion', 'localized jump label'],
      ['FABRICATE.Canvas.Manage.Delete', 'localized delete label'],
    ]);
  });

  // The pickers are shared controls.
  it('surfaces the promote affordance + source picker (region, system, type, source, marker)', () => {
    expectAll([
      ['FABRICATE.Canvas.Manage.PromoteToggle', 'promote toggle'],
      ['onChange={(next) => (selectedRegionId = next)}', 'region picker'],
      ['onChange={(next) => (selectedSystemId = next)}', 'system picker'],
      ['onChange={(next) => (sourceType = next)}', 'source-type chooser (tool / task)'],
      ['onChange={(next) => (selectedReferenceId = next)}', 'source picker'],
      ['onChange={(next) => (visualMode = next)}', 'marker vs region-only'],
      ['onChange={(next) => (markerKind = next)}', 'Tile vs Drawing marker kind'],
      ['services?.promote?.(', 'confirm calls the promote seam'],
    ]);
  });

  // The three fieldsets are segmented tracks, and the chain is asserted end to end.
  it('renders the three promote choices as shared segmented tracks with their group names intact', () => {
    const tracks = rootSource.split('<SegmentedControl').slice(1);
    assert.ok(tracks.length === 3, 'exactly three segmented tracks (source type, marker, marker kind)');
    for (const name of ['fab-im-source-type', 'fab-im-visual-mode', 'fab-im-marker-kind']) {
      assert.ok(
        rootSource.includes(`groupName="${name}"`),
        `${name} survives as the radio group's DOM identity`
      );
    }
    // Each track NAMES ITSELF, because a `<label>` around a radiogroup names nothing - a
    // radiogroup is not a labelable element - so the visible caption in the `<Field as="div">`
    // beside it is not an accessible name.
    assert.ok(
      tracks.every((track) =>
        track.split('/>', 1)[0].includes("ariaLabel={text('FABRICATE.Canvas.Manage.Promote")
      ),
      'all three tracks carry their own accessible name'
    );
    // The primitive's half: it renders REAL radios inside a radiogroup.
    assert.ok(segmentedSource.includes('role="radiogroup"'), 'SegmentedControl is a radiogroup');
    assert.ok(/\n\s*type="radio"/.test(segmentedSource), 'SegmentedControl renders real radios');
    // ANCHORED AT ITS OWN LINE, not matched as a substring: `name` is a suffix of `data-name`.
    assert.ok(/\n\s*name=\{groupName \|\| /.test(segmentedSource), 'SegmentedControl honours groupName');
  });

  // The panel's styling contract. The statement and this panel's
  // own allow-list both live in `tests/helpers/interactablesWindowContract.js`, shared with the
  // browser's and the config panel's copies of this clause.
  it('renders the shared control primitives and keeps only its own layout classes', () => {
    assertWindowContract({ componentFile: 'src/ui/svelte/apps/interactables/InteractablesManagerRoot.svelte', contract: MANAGE_PANEL_CONTRACT });
    const chipsAst = componentAstOf(CHIPS_FILE);
    assert.ok(importsModule(chipsAst, '../../components/Chip.svelte'), 'the chip strip imports Chip');
    assert.ok(rendersComponent(chipsAst, 'Chip'), 'and draws every one of its chips with it');
  });

  // The promote card is one column of one control width.
  it('fills the promote column with its pickers and opens their panels to match', () => {
    assert.ok(
      /\.fabricate-interactables-manager-body\s*\n?\s*:global\(\.fabricate-select-field \.fabricate-select-trigger\)\s*\{\s*width:\s*100%/.test(
        rootSource
      ),
      'the trigger fills the column, rooted at an element this file actually writes'
    );
    assert.ok(
      rootSource.includes('class="fabricate-interactables-manager-body"'),
      'and that root class is on an element rather than passed to a component'
    );
    assert.ok(
      rootSource.includes('const OPTION_PANEL_MAX_WIDTH = 560'),
      "the panel cap is this window's declared width, so it never binds and the trigger decides"
    );
    // The emitting half, as its two sibling clauses read it.
    const selects = emittingHalfOf(rootSource).match(/<Select\b[\s\S]*?\/>/g) ?? [];
    // Region, system and source, and the source type once it no longer fits a track.
    assert.equal(selects.length, 4, 'the promote card renders four shared selects');
    for (const tag of selects) {
      assert.ok(
        tag.includes('maxWidth={OPTION_PANEL_MAX_WIDTH}'),
        `a select opens at the primitive's 340px band under a full-width trigger:\n${tag}`
      );
    }
    assert.ok(
      selectSource.includes('maxWidth={maxWidth || band.maxWidth}'),
      'a caller-supplied cap wins over the rung band'
    );
  });

  // Every locator the smoke uses is still emitted.
  it('still emits every locator the Foundry smoke drives against this panel', () => {
    // The chip strip's hooks are read off its parsed attributes; the rest off the root's text.
    const chipHooks = attributeNames(componentAstOf(CHIPS_FILE));
    const hooks = prefixedTokensIn(SMOKE_SOURCE, 'data-interactable-manager-');
    assertLocatorsEmitted({
      locators: hooks.filter((hook) => !chipHooks.has(hook)),
      rootSource,
      floor: 3,
      what: 'manage-panel hooks',
      root: 'the interactables manager root',
    });
    assert.ok(hooks.some((hook) => chipHooks.has(hook)), 'the strip emits a smoke hook');
    assertLocatorsEmitted({
      locators: prefixedTokensIn(SMOKE_SOURCE, 'fab-im-'),
      rootSource,
      floor: 3,
      what: 'manage-panel layout classes',
      root: 'the interactables manager root',
    });
    // The window's own root container.
    assert.ok(
      SMOKE_SOURCE.includes('.fabricate-interactables-manager'),
      'the smoke keys on the window root'
    );
  });

  it('disambiguates same-named systems and defaults to a source-bearing one', () => {
    expectAll([
      ["from '../../util/systemDisambiguation.js'", 'uses the shared disambiguation helper'],
      ['buildSystemLabelMap(systems)', 'builds the disambiguated label map'],
      ['systemDisplayLabel(system, systemLabels)', 'renders the disambiguated label in the promote system picker'],
      ['pickDefaultSystemId(systems, systemHasSources)', 'default selection prefers a source-bearing system'],
      ['function systemHasSources(systemId)', 'tests for selectable sources of the current source type'],
    ]);
  });

  it('renders an empty state when the scene has no interactables', () => {
    expectAll([
      ['{#if rows.length === 0}', 'empty branch'],
      ['FABRICATE.Canvas.Manage.Empty', 'localized empty-state copy'],
    ]);
  });
});
