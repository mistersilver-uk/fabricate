/**
 * System scope: knowledge, progressive components, the import report and the remaining settings routes.
 */

import {
  BULK_EDIT_CHROME_PATTERN,
  COMPONENT_BULK_EDIT_MODEL_MATCH,
  COMPONENT_EDITOR_MATCHES,
} from './caseConstants.js';
import { chooseSelectOption, managerCase } from './caseFactories.js';

/** The manager shell, whose systems-page header opens the Publish modal. */
const SHELL_MATCH =
  /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/;

/** Every source a Publish frame draws: the host, the modal, its summary and rows, and the plan behind them. */
const PUBLISH_MODULE_MATCHES = Object.freeze([
  SHELL_MATCH,
  /^src\/ui\/svelte\/apps\/manager\/(?:PublishModuleHost|PublishModuleModal|PublishModuleDetails|PublishModuleFieldError|PublishModuleGuidance|PublishModuleNotice|PublishModuleSummary|PublishModuleSystemCell|ReferenceTable)\.svelte$/,
  /^src\/ui\/model\/publishModuleModel\.js$/,
  /^src\/publishing\/(?:publishController|publicationBuilder|publicationPlan|referenceRewriter|moduleManifest|moduleZipFilename|moduleInstallDocs)\.js$/,
  /^src\/bootstrap\/publications\.js$/,
  /^src\/ui\/svelte\/stores\/adminStore\.js$/,
]);

/** What every Publish modal case shares: opened from the systems header, over the systems view. */
const PUBLISH_MODAL = Object.freeze({
  smokeLabels: [],
  // The Foundry smoke has no Publish frame to stand in for.
  reaches: 'beyond',
  expectView: 'systems',
  kinds: ['manager', 'systems', 'publish-module'],
  sourceMatches: PUBLISH_MODULE_MATCHES,
});
const OPEN_EXPORT_MENU = { selector: '[data-manager-export]' };
const OPEN_PUBLISH = [
  OPEN_EXPORT_MENU,
  { selector: '[role="menuitem"][data-menu-item="publish-module"]' },
];
const TICK_URL = { selector: '[data-publish-url-toggle]' };
/** The query that fills the world to 20 systems, so the systems table pages. */
const PAGED_WORLD = { publishSystems: '20' };

const ore = (id, componentId, quantity) => ({ id, componentId, quantity });
/** The import report case's tasks: two d100, one direct task that converts, one switched off. */
const IMPORTED_GATHERING_TASKS = [
  { id: 'imp-sift-ash', name: 'Sift Ash', resolutionMode: 'd100', dropRows: [] },
  { id: 'imp-pan-silt', name: 'Pan Silt', resolutionMode: 'd100', dropRows: [] },
  {
    id: 'imp-pick-emberglass',
    name: 'Pick Emberglass',
    resolutionMode: 'straight',
    resultGroups: [{ id: 'g', name: 'Yield', results: [ore('r1', 'imp-emberglass', 1)] }],
  },
  {
    id: 'imp-excavation',
    name: 'Thoroughly Investigate the Abandoned Dwarven Mithril Excavation',
    resolutionMode: 'straight',
    itemSelectionMode: 'highest',
    resultGroups: [
      {
        id: 'g',
        name: 'Yield',
        results: [ore('r1', 'imp-emberglass', 1), ore('r2', 'imp-quenching-salt', 2)],
      },
    ],
  },
];
const routedSet = (id, name, componentId) => ({
  id,
  name,
  results: [{ id: `${id}-r`, componentId, quantity: 1 }],
});

/** A Routed system exported before `1.39.0`: one outcome names two sets, one set names none. */
const ROUTED_TIER_PAYLOAD = JSON.stringify({
  schemaVersion: 2,
  fabricateVersion: '1.38.0',
  runtimeStateIncluded: false,
  system: {
    id: 'lab-imported-quarry',
    name: 'Imported Quarry',
    summary: 'A Routed system exported before its sets listed outcomes.',
    enabled: true,
    components: [
      { id: 'imp-ore', name: 'Iron Ore', essences: {}, tags: [] },
      { id: 'imp-gem', name: 'Rough Garnet', essences: {}, tags: [] },
    ],
    essences: [],
    componentCategories: [],
    itemTags: [],
    gatheringCraftingCheck: {
      enabled: true,
      routed: {
        type: 'relative',
        rollFormula: '1d20',
        relativeOutcomes: [
          { id: 'imp-rich', name: 'Rich Vein', success: true, dc: 5 },
          { id: 'imp-poor', name: 'Poor Vein', success: false, dc: 0 },
        ],
        fixedOutcomes: [],
      },
    },
  },
  recipes: [],
  gatheringEnvironments: [],
  gatheringConfig: {
    system: {
      resolutionMode: 'routed',
      tasks: [
        {
          id: 'imp-dig',
          name: 'Dig the Old Shaft',
          resultGroups: [
            routedSet('imp-dig-rich', 'Rich Vein', 'imp-ore'),
            routedSet('imp-dig-rich-2', 'rich vein', 'imp-gem'),
          ],
        },
        {
          id: 'imp-pry',
          name: 'Pry Loose the Collapsed Seam Beneath the Abandoned Dwarven Mithril Excavation',
          resultGroups: [
            routedSet('imp-pry-rich', 'Rich Vein', 'imp-ore'),
            routedSet('imp-pry-bountiful', 'Bountiful Seam of Unusually Bright Garnets', 'imp-gem'),
          ],
        },
      ],
    },
    shared: {},
  },
});

const ROUTED_TIER_IMPORT_SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/(?:ImportReportModal|ReferenceTable)\.svelte$/,
  /^src\/ui\/presenters\/importReportContent\.js$/,
  /^src\/migration\/migrateGatheringRoutedTierIds\.js$/,
]);

/** A d100 system exported before `1.41.0`: one of three places and one of three tasks stored
 * their own rules against the rest, so the import names each as now following its system's. */
const SYSTEM_RULES_PAYLOAD = JSON.stringify({
  schemaVersion: 2,
  fabricateVersion: '1.40.0',
  runtimeStateIncluded: false,
  system: {
    id: 'lab-imported-mire',
    name: 'Imported Mire',
    summary: 'A d100 system exported while its places kept their own event rules.',
    enabled: true,
    components: [{ id: 'imp-peat', name: 'Peat Brick', essences: {}, tags: [] }],
    essences: [],
    componentCategories: [],
    itemTags: [],
  },
  recipes: [],
  gatheringEnvironments: [
    ['imp-glade', 'Mossback Glade', 'successWithEvent'],
    ['imp-fen', 'Sunken Fen', 'failureWithEvent'],
    ['imp-moor', 'Grey Moor', 'failureWithEvent'],
  ].map(([id, name, eventPolicy]) => ({
    id,
    name,
    craftingSystemId: 'lab-imported-mire',
    selectionMode: 'targeted',
    eventPolicy,
  })),
  gatheringConfig: {
    system: {
      resolutionMode: 'd100',
      tasks: ['Cut Peat', 'Dredge the Old Channel Beneath the Drowned Abbey', 'Rake Bog'].map(
        (name, index) => ({
          id: `imp-task-${index}`,
          name,
          itemSelectionMode: index === 0 ? 'highestRankedDrop' : 'allDrops',
          dropRows: [
            { id: `imp-row-${index}`, componentId: 'imp-peat', quantity: 1, dropRate: 50 },
          ],
        })
      ),
    },
    shared: {},
  },
});

/** The import report for that bundle, `width` wide; each id is written whole. */
function systemRulesImportCase(id, width, height) {
  return managerCase({
    id,
    label: `Manager — Import report: places and tasks that now follow their system's rules, ${width} wide`,
    // Beyond the smoke: no smoke scenario imports a bundle made before 1.41.0.
    reaches: 'beyond',
    smokeLabels: [],
    query: { dialog: 'open' },
    steps: [
      { selector: '[data-manager-import-system]' },
      { selector: 'input[name="importFile"]', upload: SYSTEM_RULES_PAYLOAD },
      { selector: '.application.dialog button[data-action="ok"]' },
    ],
    expectView: 'systems',
    expectSelector: '[data-import-report-references] [data-import-report-group]',
    position: { width, height },
    kinds: ['manager', 'systems'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/(?:ImportReportModal|ReferenceTable)\.svelte$/,
      /^src\/ui\/presenters\/importReportContent\.js$/,
      /^src\/migration\/migrateGatheringSystemRules\.js$/,
    ],
  });
}

/** The import report for that bundle, `width` wide. */
function routedTierImportCase(width, height) {
  return managerCase({
    id: `manager-import-report-routed-tiers-${width}`,
    label: `Manager — Import report: Routed sets listed by name, ${width} wide`,
    // Beyond the smoke: no smoke scenario imports a Routed bundle made before 1.39.0.
    reaches: 'beyond',
    smokeLabels: [],
    query: { dialog: 'open' },
    steps: [
      { selector: '[data-manager-import-system]' },
      { selector: 'input[name="importFile"]', upload: ROUTED_TIER_PAYLOAD },
      { selector: '.application.dialog button[data-action="ok"]' },
    ],
    expectView: 'systems',
    expectSelector: '[data-import-report-references] [data-import-report-group]',
    position: { width, height },
    kinds: ['manager', 'systems'],
    sourceMatches: ROUTED_TIER_IMPORT_SOURCES,
  });
}

export const CASES = Object.freeze([
  managerCase({
    id: 'manager-knowledge-owned-copies',
    label: 'Manager — Knowledge owned copies',
    smokeLabels: ['manager-knowledge-owned-copies'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    steps: ['Crafting', { selector: '#manager-crafting-nav-knowledge' }],
    expectView: 'knowledge',
    position: { width: 1280, height: 900 },
    kinds: ['manager', 'knowledge'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/KnowledgeView\.svelte$/],
  }),
  managerCase({
    id: 'manager-knowledge-empty-tab',
    label: 'Manager — Knowledge empty tab',
    smokeLabels: ['manager-knowledge-empty-tab'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    // Idrin carries knowledge and no copies, the only route to the Recipe-items tab's dashed empty state.
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-knowledge' },
      { selector: '[data-knowledge-actor="lab-actor-idrin"]' },
      { selector: '[data-knowledge-tab="recipeItems"]' },
    ],
    expectView: 'knowledge',
    position: { width: 1280, height: 900 },
    kinds: ['manager', 'knowledge'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/KnowledgeView\.svelte$/],
  }),
  managerCase({
    id: 'manager-knowledge-learned-lost-copy',
    label: 'Manager — Knowledge learned lost copy',
    smokeLabels: ['manager-knowledge-learned-lost-copy'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    // The same character on the other tab, and the only frame that renders a learned row.
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-knowledge' },
      { selector: '[data-knowledge-actor="lab-actor-idrin"]' },
      { selector: '[data-knowledge-tab="learnedRecipes"]' },
    ],
    expectView: 'knowledge',
    position: { width: 1280, height: 900 },
    kinds: ['manager', 'knowledge'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/KnowledgeView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/knowledge\//,
      /^src\/ui\/SvelteCraftingSystemManagerApp\.svelte\.js$/,
      // The snapshot projection this frame renders moved out of the shell.
      /^src\/systems\/knowledgeSnapshot\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-knowledge-party-pool-warning',
    label: 'Manager — Knowledge party pool warning',
    smokeLabels: ['manager-knowledge-party-pool-warning'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    // Vosk's `total`-scope codex is still the source of a learned entry, the one arrangement raising the ordering-hazard band.
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-knowledge' },
      { selector: '[data-knowledge-actor="lab-actor-vosk"]' },
      { selector: '[data-knowledge-tab="recipeItems"]' },
    ],
    expectView: 'knowledge',
    position: { width: 1280, height: 900 },
    kinds: ['manager', 'knowledge'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/KnowledgeView\.svelte$/],
  }),
  managerCase({
    id: 'manager-knowledge-delete-armed',
    label: 'Manager — Knowledge delete armed',
    smokeLabels: ['manager-knowledge-delete-armed'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    // Delete armed to its confirm face.
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-knowledge' },
      { selector: '[data-knowledge-tab="recipeItems"]' },
      { selector: '[data-arm-token="delete:copy-primer-partial"]' },
    ],
    expectView: 'knowledge',
    position: { width: 1280, height: 900 },
    kinds: ['manager', 'knowledge'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/KnowledgeView\.svelte$/],
  }),
  managerCase({
    id: 'manager-knowledge-narrow',
    label: 'Manager — Knowledge narrow',
    smokeLabels: ['manager-knowledge-narrow'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    steps: ['Crafting', { selector: '#manager-crafting-nav-knowledge' }],
    expectView: 'knowledge',
    position: { width: 880, height: 900 },
    expectLayout: {
      containerSelector: '.fabricate-manager',
      gridSelector: '.manager-body',
      expectedTracks: 3,
      fillSelector: '.manager-rail',
    },
    kinds: ['manager', 'knowledge', 'responsive'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/KnowledgeView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/knowledge\//,
    ],
  }),
  managerCase({
    id: 'manager-knowledge-scope-switch',
    label: 'Manager — Knowledge after a scope switch',
    // `beyond`: the smoke never switches systems with the Knowledge surface open.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism' },
    steps: [
      'Crafting',
      { selector: '#manager-crafting-nav-knowledge' },
      ...chooseSelectOption('[data-manager-scope-select]', 'lab-alchemy', '.fabricate-manager'),
      // Parks the pointer on the rail's label, off the row the closed option list sat over.
      { selector: '[data-manager-rail-section]' },
    ],
    expectView: 'knowledge',
    position: { width: 1280, height: 900 },
    kinds: ['manager', 'knowledge'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/KnowledgeView\.svelte$/,
      /^src\/ui\/svelte\/stores\/adminKnowledgeSection\.js$/,
      /^src\/ui\/svelte\/stores\/adminStore\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-knowledge-loading',
    label: 'Manager — Knowledge loading',
    // `beyond`: the smoke cannot hold the snapshot read in flight.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', knowledgeLoading: '1' },
    steps: ['Crafting', { selector: '#manager-crafting-nav-knowledge' }],
    expectView: 'knowledge',
    expectSelector:
      '.fabricate-manager [data-knowledge-view][aria-busy="true"]' +
      ':has([data-knowledge-loading]):has([data-knowledge-roster-loading])',
    position: { width: 1280, height: 900 },
    kinds: ['manager', 'knowledge'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/KnowledgeView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/knowledge\//,
      /^src\/ui\/svelte\/stores\/adminKnowledgeSection\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-knowledge-error',
    label: 'Manager — Knowledge load error',
    // `beyond`: the smoke cannot make the snapshot read reject.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', knowledgeError: '1' },
    steps: ['Crafting', { selector: '#manager-crafting-nav-knowledge' }],
    expectView: 'knowledge',
    expectSelector:
      '.fabricate-manager [data-knowledge-view]:not([aria-busy])' +
      ':has([data-knowledge-error][role="status"]):not(:has(.manager-empty))',
    // The store rethrows the rejected read, and the capture fails if that rejection is swallowed.
    allowedConsoleErrors: [/view lab: knowledge read failed/],
    position: { width: 1280, height: 900 },
    kinds: ['manager', 'knowledge'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/KnowledgeView\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/knowledge\//,
      /^src\/ui\/svelte\/stores\/adminKnowledgeSection\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-components-progressive',
    label: 'Manager — Components progressive',
    smokeLabels: ['manager-components-progressive'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    steps: [{ selector: '#manager-nav-component-rules' }],
    expectView: 'components',
    position: { width: 1280, height: 900 },
    kinds: ['manager', 'components'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/Component/,
      /^src\/ui\/svelte\/apps\/manager\/components?\//,
    ],
  }),
  managerCase({
    id: 'manager-components-bulk-edit-progressive',
    label: 'Manager — Components bulk edit progressive',
    smokeLabels: ['manager-components-bulk-edit-progressive'],
    reaches: 'exact',
    query: { system: 'lab-herbalism' },
    // Progressive DC renders only for a progressive difficulty axis, which is why this case sits on herbalism.
    steps: [
      { selector: '#manager-nav-component-rules' },
      { selector: 'label:has(input[data-component-select="hb-moonleaf"])' },
      { selector: 'label:has(input[data-component-select="hb-sunroot"])' },
      // The progressive DC well sits at the panel's foot.
      { selector: '.manager-component-bulk-dc-row', scroll: true },
    ],
    expectView: 'components',
    position: { width: 1280, height: 900 },
    kinds: ['manager', 'components'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/Component/,
      /^src\/ui\/svelte\/apps\/manager\/components?\//,
      BULK_EDIT_CHROME_PATTERN,
      COMPONENT_BULK_EDIT_MODEL_MATCH,
    ],
  }),
  managerCase({
    id: 'manager-component-edit-difficulty',
    label: 'Manager — Component edit difficulty',
    smokeLabels: ['manager-component-edit-difficulty'],
    reaches: 'exact',
    query: {},
    steps: [
      { selector: '#manager-nav-component-rules' },
      {
        selector: '.manager-component-row[data-component-id="sm-ruby"] [data-component-edit]',
      },
    ],
    expectView: 'component-edit',
    position: { width: 1280, height: 900 },
    kinds: ['manager', 'components'],
    sourceMatches: COMPONENT_EDITOR_MATCHES,
  }),
  // The DC card at its own placement, after the salvage card. The frame above's system
  // reads no DC, so this one borrows a check state that resolves Smithing's recipes progressively.
  managerCase({
    id: 'manager-component-edit-difficulty-card',
    label: 'Manager — Component edit difficulty, the DC card after the salvage card',
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing', checkPreviewState: 'dice-pool-extended' },
    steps: [
      { selector: '#manager-nav-component-rules' },
      {
        selector: '.manager-component-row[data-component-id="sm-ruby"] [data-component-edit]',
      },
      { selector: '[data-component-edit-section="difficulty"]', scroll: true },
    ],
    expectView: 'component-edit',
    expectSelector:
      '.fabricate-manager [data-component-edit-panel="rules"] > [data-component-edit-section="difficulty"]',
    position: { width: 1280, height: 900 },
    kinds: ['manager', 'components'],
    sourceMatches: COMPONENT_EDITOR_MATCHES,
  }),
  managerCase({
    id: 'manager-import-report',
    label: 'Manager — Import report',
    smokeLabels: ['manager-import-report'],
    // The uploaded payload is a real export envelope, because `validateImportData` rejects anything else.
    reaches: 'exact',
    query: { dialog: 'open' },
    steps: [
      { selector: '[data-manager-import-system]' },
      {
        selector: 'input[name="importFile"]',
        upload: JSON.stringify({
          schemaVersion: 2,
          fabricateVersion: '1.1.0',
          runtimeStateIncluded: false,
          system: {
            id: 'lab-imported-forge',
            name: 'Imported Forge',
            summary: 'A system that arrived by file.',
            enabled: true,
            // Dangling `originItemUuid`s on purpose.
            components: [
              {
                id: 'imp-emberglass',
                name: 'Emberglass Shard',
                originItemUuid: 'Item.absent-emberglass',
                essences: {},
                tags: [],
              },
              {
                id: 'imp-quenching-salt',
                name: 'Quenching Salt',
                originItemUuid: 'Item.absent-quenching-salt',
                essences: {},
                tags: [],
              },
            ],
            essences: [],
            componentCategories: [],
            itemTags: [],
          },
          // No recipes.
          recipes: [],
          gatheringEnvironments: [],
          // Tasks with their own modes, so the import elects d100: one converts and one, under a
          // long name, is switched off for the longest reason the editor gives.
          gatheringConfig: { system: { tasks: IMPORTED_GATHERING_TASKS } },
        }),
      },
      { selector: '.application.dialog button[data-action="ok"]' },
    ],
    expectView: 'systems',
    // The systems browser sits underneath the report, so `expectView` alone cannot tell the two apart.
    expectSelector: '[data-import-report-references] [data-import-report-group]',
    kinds: ['manager', 'systems'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
      /^src\/ui\/svelte\/stores\/adminStore\.js$/,
      /^src\/ui\/svelte\/apps\/manager\/(?:ImportReportModal|ReferenceTable)\.svelte$/,
      /^src\/ui\/presenters\/importReportContent\.js$/,
      // The prompt, run and report sequence this frame drives.
      /^src\/ui\/managerServices\.js$/,
      /^src\/ui\/svelte\/apps\/manager\/importFlowModel\.svelte\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-import-folder-mapping',
    label: 'Manager — Import folder mapping',
    smokeLabels: ['manager-import-folder-mapping'],
    // The one case on this branch whose blocker is a missing verb rather than a fixture shape.
    reaches: 'window',
    query: {},
    steps: [{ selector: '#manager-nav-component-rules' }],
    expectView: 'components',
    kinds: ['manager', 'components'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
      /^src\/ui\/svelte\/stores\/adminStore\.js$/,
      /^src\/ui\/svelte\/apps\/manager\/ImportFolderMappingModal\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/importFlowModel\.svelte\.js$/,
      /^src\/ui\/model\/matchFolderVocabulary\.js$/,
    ],
  }),
  managerCase({
    id: 'manager-alchemy-settings',
    label: 'Manager — Alchemy settings',
    smokeLabels: ['manager-alchemy-settings'],
    reaches: 'exact',
    query: { system: 'lab-alchemy' },
    steps: ['Crafting', { selector: '#manager-crafting-nav-settings' }],
    expectView: 'crafting-settings',
    kinds: ['manager', 'crafting-settings'],
    sourceMatches: [/^src\/ui\/svelte\/apps\/manager\/CraftingSettingsView\.svelte$/],
  }),
  managerCase({
    id: 'manager-experimental-off',
    label: 'Manager — Experimental off',
    smokeLabels: ['manager-experimental-off'],
    reaches: 'exact',
    query: { experimental: '0' },
    steps: [],
    expectView: 'systems',
    kinds: ['manager', 'systems'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/(?:(CraftingSystemManagerRoot|ManagerHeaderActions|ManagerHeaderCraftingActions|ManagerHeaderGatheringActions|ManagerPageHeader)\.svelte|headerBreadcrumbs\.js)$/,
      /^src\/ui\/svelte\/stores\/adminStore\.js$/,
    ],
  }),
  // The record seeds an earlier publication of two clean systems: prefilled, suggested, ready.
  managerCase({
    id: 'manager-publish-module',
    label: 'Manager — Publish as module',
    ...PUBLISH_MODAL,
    query: { publishRecord: '1' },
    // The region scrolled to its end: the settled summary, then the rights and install callouts.
    steps: [...OPEN_PUBLISH, { selector: '[data-publish-install-docs]', scroll: true }],
    expectSelector: '[data-publish-module] [data-publish-headline]',
    expectCenterHit: ['[data-publish-download]', '[data-publish-install-docs]'],
  }),
  // No record, so every system is planned, and the lab's real references block the Download.
  managerCase({
    id: 'manager-publish-module-blocked',
    label: 'Manager — Publish as module blocked',
    ...PUBLISH_MODAL,
    query: {},
    steps: [...OPEN_PUBLISH],
    expectSelector: '[data-publish-module] [data-publish-blocked]',
    expectCenterHit: '[data-publish-blocked] [data-notice-action]',
  }),
  // Verrin Alchemy joins the two clean systems: its images outside the module warn, never block.
  managerCase({
    id: 'manager-publish-module-warnings',
    label: 'Manager — Publish as module warnings',
    ...PUBLISH_MODAL,
    query: { publishRecord: '1' },
    steps: [
      ...OPEN_PUBLISH,
      { selector: '[data-publish-select="lab-alchemy"]' },
      {
        selector: '[data-publish-findings] [data-publish-finding-system="lab-alchemy"]',
        scroll: true,
      },
    ],
    expectSelector: '[data-publish-findings] [data-publish-finding-system="lab-alchemy"]',
    expectCenterHit: '[data-publish-download]',
  }),
  managerCase({
    id: 'manager-publish-module-invalid',
    label: 'Manager — Publish as module invalid fields',
    ...PUBLISH_MODAL,
    query: { publishRecord: '1' },
    steps: [
      ...OPEN_PUBLISH,
      { selector: '[data-publish-version="lab-runework"]', fill: '1.0' },
      { selector: '[data-publish-field="id"]', fill: 'Lab Pack!' },
      TICK_URL,
      { selector: '[data-publish-field="url"]', fill: 'example.invalid/pack' },
    ],
    expectSelector: '[data-publish-module] [data-publish-field-error="url"]',
  }),
  // A window shorter than the modal's 640px cap: the modal caps at the window less 64px, the scroll
  // region gives way, and the game system above it and the footer below it stay in view.
  managerCase({
    id: 'manager-publish-module-short',
    label: 'Manager — Publish as module short window',
    ...PUBLISH_MODAL,
    query: { publishRecord: '1' },
    steps: [...OPEN_PUBLISH],
    position: { width: 1280, height: 640 },
    expectSelector: '[data-publish-module] [data-publish-headline]',
    expectCenterHit: '[data-publish-download]',
  }),
  // A long module id and title, and a long invalid URL, wrap inside their fields and error lines.
  managerCase({
    id: 'manager-publish-module-long',
    label: 'Manager — Publish as module long names',
    ...PUBLISH_MODAL,
    query: { publishRecord: 'long' },
    steps: [
      ...OPEN_PUBLISH,
      TICK_URL,
      {
        selector: '[data-publish-field="url"]',
        fill: 'not-a-url/the-collected-crafting-traditions-of-the-ashfall-rune-smiths-and-the-tidewrack-distillers',
      },
      { selector: '[data-publish-field-error="url"]', scroll: true },
    ],
    expectSelector: '[data-publish-module] [data-publish-field-error="url"]',
  }),
  // The project URL unticked: its field disabled under the well's hint.
  managerCase({
    id: 'manager-publish-module-url-off',
    label: 'Manager — Publish as module project URL off',
    ...PUBLISH_MODAL,
    query: { publishRecord: '1' },
    steps: [...OPEN_PUBLISH, { selector: '[data-publish-url]', scroll: true }],
    expectSelector: '[data-publish-module] [data-publish-field="url"]:disabled',
    expectCenterHit: '[data-publish-url-toggle]',
  }),
  // The project URL ticked and holding a project address: no error.
  managerCase({
    id: 'manager-publish-module-url-on',
    label: 'Manager — Publish as module project URL on',
    ...PUBLISH_MODAL,
    query: { publishRecord: '1' },
    steps: [
      ...OPEN_PUBLISH,
      TICK_URL,
      {
        selector: '[data-publish-field="url"]',
        fill: 'https://gitlab.com/lab-gm/lab-crafting-pack',
      },
      { selector: '[data-publish-url]', scroll: true },
    ],
    expectSelector: '[data-publish-module] [data-publish-field="url"]:enabled',
  }),
  // Twenty systems page the systems table at eight; the first selected system's page opens.
  managerCase({
    id: 'manager-publish-module-paged',
    label: 'Manager — Publish as module paged systems',
    ...PUBLISH_MODAL,
    query: PAGED_WORLD,
    steps: [
      ...OPEN_PUBLISH,
      { selector: '[data-publish-systems] [data-pagination-next]', scroll: true },
    ],
    expectSelector: '[data-publish-systems] .fabricate-pagination',
    expectCenterHit: '[data-publish-systems] [data-pagination-next]',
  }),
  // The same table at sixteen a page.
  managerCase({
    id: 'manager-publish-module-paged-16',
    label: 'Manager — Publish as module sixteen systems a page',
    ...PUBLISH_MODAL,
    query: PAGED_WORLD,
    steps: [
      ...OPEN_PUBLISH,
      { selector: '[data-publish-systems] [data-pagination-size-option="16"]' },
      { selector: '[data-publish-systems] .fabricate-pagination', scroll: true },
    ],
    expectSelector: '[data-publish-systems] [data-pagination-size-option="16"] input:checked',
  }),
  // Every system's warnings and blockers fill more than one page of the References table.
  managerCase({
    id: 'manager-publish-module-references-paged',
    label: 'Manager — Publish as module paged references',
    ...PUBLISH_MODAL,
    query: PAGED_WORLD,
    steps: [
      ...OPEN_PUBLISH,
      { selector: '[data-publish-findings] [data-pagination-next]', scroll: true },
    ],
    expectSelector: '[data-publish-findings] .fabricate-pagination',
    expectCenterHit: '[data-publish-findings] [data-pagination-next]',
  }),
  // A typed version that differs from the suggestion offers to restore it.
  managerCase({
    id: 'manager-publish-module-restore',
    label: 'Manager — Publish as module restore suggestion',
    ...PUBLISH_MODAL,
    query: { publishRecord: '1' },
    steps: [
      ...OPEN_PUBLISH,
      { selector: '[data-publish-version="lab-runework"]', fill: '2.0.0' },
      { selector: '[data-publish-restore="lab-runework"]', scroll: true },
    ],
    expectSelector: '[data-publish-module] [data-publish-restore="lab-runework"]',
    expectCenterHit: '[data-publish-restore="lab-runework"]',
  }),
  // Typing the suggestion itself offers no restore: the reason chip stands.
  managerCase({
    id: 'manager-publish-module-restore-equal',
    label: 'Manager — Publish as module typed suggestion',
    ...PUBLISH_MODAL,
    query: { publishRecord: '1' },
    steps: [
      ...OPEN_PUBLISH,
      { selector: '[data-publish-version="lab-runework"]', fill: '1.0.1' },
      { selector: '[data-publish-system="lab-runework"] [data-publish-suggested]', scroll: true },
    ],
    expectSelector: '[data-publish-system="lab-runework"] [data-publish-suggested="changed"]',
  }),
  // No system to export or publish: the Export trigger stays focusable and says why it is unavailable.
  managerCase({
    id: 'manager-publish-module-unavailable',
    label: 'Manager — Publish as module unavailable',
    ...PUBLISH_MODAL,
    query: { clearSystem: '1' },
    steps: [],
    expectSelector: '[data-manager-export].is-unavailable',
  }),
  // The narrowest window the systems header holds its three actions in.
  managerCase({
    id: 'manager-header-narrow',
    label: 'Manager — Systems header narrow',
    smokeLabels: [],
    reaches: 'beyond',
    query: {},
    steps: [],
    position: { width: 960, height: 820 },
    expectView: 'systems',
    expectCenterHit: '[data-manager-export]',
    kinds: ['manager', 'systems'],
    sourceMatches: [SHELL_MATCH, /^src\/ui\/svelte\/stores\/adminStore\.js$/],
  }),
  routedTierImportCase(1280, 900),
  routedTierImportCase(1000, 760),
  routedTierImportCase(640, 820),
  systemRulesImportCase('manager-import-report-system-rules-1280', 1280, 900),
  systemRulesImportCase('manager-import-report-system-rules-640', 640, 820),
]);
