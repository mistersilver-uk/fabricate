/**
 * The three GM canvas windows: the interactable browser, the config sheet and the interactables manager.
 */

import { ANCHORED_POPOVER_SOURCES } from './caseConstants.js';
import {
  browserCase,
  chooseSelectOption,
  configCase,
  interactablesManagerCase,
  managerCase,
} from './caseFactories.js';

/** The config panel opened on a seeded interactable with one state toggle pressed. */
function stateToggleCase(pressed, unpressed, description) {
  return configCase({
    id: `interactables-config-${pressed}`,
    label: `Interactable config — ${description}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { interactable: pressed },
    // The state row sits below the window's fold.
    steps: [{ selector: `[data-interactable-state-toggle="${pressed}"]`, scroll: true }],
    expectSelector:
      `.fabricate-interactable-config:has([data-interactable-state-toggle="${unpressed}"][aria-pressed="false"]) ` +
      `[data-interactable-state-toggle="${pressed}"][aria-pressed="true"]`,
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/InteractableConfigRoot\.svelte$/,
      /^src\/ui\/InteractableConfigApp\.svelte\.js$/,
    ],
  });
}

export const CASES = Object.freeze([
  // Registered before the design-system adoption that re-skins them, and the ordering is not a preference.
  browserCase({
    id: 'interactables-browser-tools',
    label: 'Interactable browser — Tools tab, populated',
    // `beyond`: the smoke never opens the Interactable browser, so there is no counterpart to fall short of.
    reaches: 'beyond',
    smokeLabels: [],
    steps: [],
    // The populated list, not merely the window: an empty `fab-ib-list` renders a different screen in the same chrome.
    expectSelector: '.fabricate-interactable-browser .fab-ib-list .fab-ib-row',
    // The narrowest window in the registry gates its own spill.
    expectNoHorizontalOverflow: ['.fabricate-interactable-browser', '.fab-ib-list'],
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/InteractableBrowserRoot\.svelte$/,
      /^src\/ui\/InteractableBrowserApp\.svelte\.js$/,
    ],
  }),
  browserCase({
    // The window's second tab, which nothing photographed.
    id: 'interactables-browser-tasks',
    label: 'Interactable browser — Gathering tasks tab, populated',
    reaches: 'beyond',
    smokeLabels: [],
    // One step, and it is the tab button's own id rather than a positional `:nth-child`.
    steps: [{ selector: '#fab-ib-tab-tasks' }],
    // Scoped inside the panel: `.fab-ib-list .fab-ib-row` alone is satisfied by the tab this case navigated away from.
    expectSelector: '#fab-ib-panel-tasks .fab-ib-list .fab-ib-row',
    expectNoHorizontalOverflow: ['.fabricate-interactable-browser', '.fab-ib-list'],
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/InteractableBrowserRoot\.svelte$/,
      /^src\/ui\/InteractableBrowserApp\.svelte\.js$/,
    ],
  }),
  browserCase({
    id: 'interactables-browser-filtered',
    label: 'Interactable browser — search filtered to one Tool',
    reaches: 'beyond',
    smokeLabels: [],
    steps: [
      // The system is chosen rather than inherited.
      ...chooseSelectOption(
        '[data-interactable-browser-system]',
        'lab-smithing',
        '.fabricate-interactable-browser-app'
      ),
      // `Forge` matches exactly one smithing Tool, so the filtered list is one row rather than a shorter one.
      { selector: '[data-interactable-browser-search]', fill: 'Forge' },
    ],
    expectSelector: '.fabricate-interactable-browser .fab-ib-list .fab-ib-row',
    expectNoHorizontalOverflow: ['.fabricate-interactable-browser', '.fab-ib-list'],
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/InteractableBrowserRoot\.svelte$/,
      /^src\/ui\/InteractableBrowserApp\.svelte\.js$/,
    ],
  }),
  browserCase({
    id: 'interactables-browser-kind-section',
    label: "Interactable browser — a test companion's kind section, grouped",
    reaches: 'beyond',
    smokeLabels: [],
    // Registers the lab's test kind, which no companion does until the seam is published.
    query: { interactableKinds: 'populated' },
    steps: [],
    expectSelector:
      '.fabricate-interactable-browser [data-interactable-browser-kind="fabricate:lab-posts"] ' +
      '[data-interactable-browser-kind-group="People"] [data-interactable-browser-entry="ferryman"]',
    expectNoHorizontalOverflow: ['.fabricate-interactable-browser'],
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/interactables\/InteractableKindSections\.svelte$/,
      /^src\/ui\/svelte\/apps\/InteractableBrowserRoot\.svelte$/,
      /^src\/ui\/InteractableBrowserApp\.svelte\.js$/,
      /^src\/canvas\/interactableExtensions\.js$/,
    ],
  }),
  browserCase({
    id: 'interactables-browser-kind-empty',
    label: "Interactable browser — a test companion's kind with nothing to place",
    reaches: 'beyond',
    smokeLabels: [],
    query: { interactableKinds: 'empty' },
    steps: [],
    expectSelector:
      '[data-interactable-browser-kind="fabricate:lab-posts"] ' +
      '.manager-empty.is-note[data-interactable-browser-empty="no-kind-entries"]',
    expectNoHorizontalOverflow: ['.fabricate-interactable-browser'],
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/interactables\/InteractableKindSections\.svelte$/,
      /^src\/canvas\/interactableExtensions\.js$/,
    ],
  }),
  browserCase({
    id: 'interactables-browser-no-matches',
    label: 'Interactable browser — search matches no Tool',
    reaches: 'beyond',
    smokeLabels: [],
    steps: [
      ...chooseSelectOption(
        '[data-interactable-browser-system]',
        'lab-smithing',
        '.fabricate-interactable-browser-app'
      ),
      { selector: '[data-interactable-browser-search]', fill: 'zzzz' },
    ],
    // The search-empty note, which is not the system-has-no-tools note.
    expectSelector:
      '#fab-ib-panel-tools .manager-empty.is-note[data-interactable-browser-empty="no-matches"]',
    expectNoHorizontalOverflow: ['.fabricate-interactable-browser', '#fab-ib-panel-tools'],
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/InteractableBrowserRoot\.svelte$/,
      /^src\/ui\/InteractableBrowserApp\.svelte\.js$/,
    ],
  }),
  configCase({
    id: 'interactables-config-configured',
    label: 'Interactable config — configured gathering-task interactable',
    // `window`, not `exact`.
    reaches: 'window',
    smokeLabels: [
      'interactable-config-linked',
      'interactable-config-unlinked',
      'interactable-config-source-configured',
    ],
    query: { interactable: 'configured' },
    steps: [],
    // Both halves matter.
    expectSelector:
      '.fabricate-interactable-config:not(:has([data-interactable-needs-config])) ' +
      '[data-interactable-node-section] [data-interactable-node-link][aria-pressed="true"]',
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/InteractableConfigRoot\.svelte$/,
      /^src\/ui\/InteractableConfigApp\.svelte\.js$/,
    ],
  }),
  configCase({
    id: 'interactables-config-needs-configuration',
    label: 'Interactable config — needs configuration',
    reaches: 'window',
    smokeLabels: ['interactable-config-needs-configuration'],
    // What Foundry's own Region > Behaviors > Add Behavior path produces: an empty system, born valid and inert.
    query: { interactable: 'unconfigured' },
    steps: [],
    // The banner and the identity body it force-opens: the banner alone passes on a panel whose picker never rendered.
    expectSelector:
      '.fabricate-interactable-config:has([data-interactable-needs-config]) ' +
      '[data-interactable-identity-body] [data-interactable-identity-type]',
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/InteractableConfigRoot\.svelte$/,
      /^src\/ui\/InteractableConfigApp\.svelte\.js$/,
    ],
  }),
  configCase({
    id: 'interactables-config-source-open',
    label: 'Interactable config — source picker open, portalled onto the window frame',
    // `beyond`: the smoke never opens one of these panels, so there is no counterpart to fall short of.
    reaches: 'beyond',
    smokeLabels: [],
    query: { interactable: 'configured' },
    steps: [
      // Expand the collapsed identity section, then open the crafting-system picker inside it.
      { selector: '[data-interactable-identity-toggle]' },
      { selector: '[data-interactable-identity-system]' },
    ],
    // The one frame that proves the portal resolves, and the `>` is the whole assertion.
    expectSelector:
      '.fabricate-interactable-config-app > .fabricate-select-popover [data-popover-option]',
    kinds: ['canvas', 'interactables'],
    // The positioning seam belongs here; its absence was a routing gap rather than a judgement.
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/InteractableConfigRoot\.svelte$/,
      /^src\/ui\/InteractableConfigApp\.svelte\.js$/,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  configCase({
    id: 'interactables-config-tool',
    label: 'Interactable config — tool-sourced interactable',
    // `beyond`: the smoke never opens one of these panels, so there is no counterpart to fall short of.
    reaches: 'beyond',
    smokeLabels: [],
    query: { interactable: 'tool' },
    steps: [],
    // The linked-source fact, which names the Tool by the shared display precedence.
    expectSelector: '.fabricate-interactable-config .fab-ic-facts .fab-ic-fact-name',
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/InteractableConfigRoot\.svelte$/,
      /^src\/ui\/InteractableConfigApp\.svelte\.js$/,
    ],
  }),
  configCase({
    id: 'interactables-config-extension',
    label: "Interactable config — a test companion's entry, with the kind's hint",
    reaches: 'beyond',
    smokeLabels: [],
    query: { interactable: 'extension', interactableKinds: 'placed' },
    steps: [],
    expectSelector:
      '.fabricate-interactable-config:not(:has([data-interactable-identity-section])) ' +
      '[data-interactable-kind-section] [data-interactable-kind-hint]',
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/InteractableConfigKind\.svelte$/,
      /^src\/ui\/svelte\/apps\/InteractableConfigRoot\.svelte$/,
      /^src\/canvas\/interactableExtensionRows\.js$/,
    ],
  }),
  configCase({
    id: 'interactables-config-extension-off',
    label: "Interactable config — an entry whose companion's kind is not active",
    reaches: 'beyond',
    smokeLabels: [],
    query: { interactable: 'extensionOff', interactableKinds: 'placed' },
    steps: [],
    expectSelector: '[data-interactable-kind-section] [data-interactable-kind-status="kind-off"]',
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/InteractableConfigKind\.svelte$/,
      /^src\/canvas\/interactableExtensionRows\.js$/,
    ],
  }),
  configCase({
    id: 'interactables-config-extension-unreadable',
    label: "Interactable config — an entry whose companion's kind does not answer",
    reaches: 'beyond',
    smokeLabels: [],
    query: { interactable: 'extensionUnreadable', interactableKinds: 'placed' },
    steps: [],
    expectSelector: '[data-interactable-kind-section] [data-interactable-kind-status="unreadable"]',
    // The lab's notices kind throws by design, and the registry logs that once.
    allowedConsoleErrors: [/Interactable kind "fabricate" failed in listEntries/],
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/interactables\/kindStatusCopy\.js$/,
      /^src\/canvas\/interactableExtensionRows\.js$/,
    ],
  }),
  stateToggleCase('locked', 'disabled', 'a locked Tool interactable, Locked pressed'),
  stateToggleCase(
    'disabled',
    'locked',
    'a disabled Tool interactable whose marker is missing, Disabled pressed'
  ),
  interactablesManagerCase({
    id: 'interactables-manager-list',
    label: 'Manage Interactables — populated scene list',
    // `window`: one interactable resolves and locks, one has a missing marker, one has a deleted source and one is unconfigured, so every badge the row draws is photographed.
    reaches: 'window',
    smokeLabels: ['interactables-manager-list'],
    steps: [],
    // A row with its actions and the unresolved-source chip, so a list that loses either fails here rather than publishing as healthy.
    expectSelector:
      '.fabricate-interactables-manager-body ' +
      '.fab-im-list:has([data-interactable-manager-chip-marker="missing"]):has([data-interactable-manager-chip-source="unresolved"]) .fab-im-row ' +
      '.fab-im-row-actions [data-interactable-manager-delete]',
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/interactables\//,
      /^src\/ui\/InteractablesManagerApp\.svelte\.js$/,
      /^src\/canvas\/regions\/interactableSceneScan\.js$/,
    ],
  }),
  interactablesManagerCase({
    id: 'interactables-manager-extension-rows',
    label:
      "Manage Interactables — a test companion's rows: listed, missing, unreadable, not active",
    // `beyond`: no companion registers a kind until the seam is published, so the smoke has none.
    reaches: 'beyond',
    smokeLabels: [],
    query: { interactableKinds: 'placed' },
    steps: [],
    expectSelector:
      '.fab-im-list:has([data-interactable-manager-chip-source="missing"]):has(' +
      '[data-interactable-manager-chip-source="unreadable"]) ' +
      '[data-interactable-manager-chip-source="kind-off"]',
    // The lab's notices kind throws by design, and the registry logs that once.
    allowedConsoleErrors: [/Interactable kind "fabricate" failed in listEntries/],
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/interactables\/InteractableRowChips\.svelte$/,
      /^src\/canvas\/regions\/interactableSceneScan\.js$/,
      /^src\/canvas\/interactableExtensionRows\.js$/,
    ],
  }),
  interactablesManagerCase({
    id: 'interactables-manager-promote-kind',
    label: "Manage Interactables — promote to a test companion's entry, its entries grouped",
    reaches: 'beyond',
    smokeLabels: [],
    query: { interactableKinds: 'populated' },
    steps: [
      { selector: '[data-interactable-manager-promote-toggle]' },
      { selector: '[data-interactable-manager-source-type-option="kind:fabricate:lab-posts"]' },
      { selector: '[data-interactable-manager-source]' },
    ],
    expectSelector:
      '.fabricate-interactables-manager > .fabricate-select-popover ' +
      '[data-popover-option="ferryman"]',
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/interactables\/promoteKindSources\.js$/,
      /^src\/ui\/svelte\/apps\/interactables\/InteractablesManagerRoot\.svelte$/,
    ],
  }),
  interactablesManagerCase({
    id: 'interactables-manager-promote-kind-empty',
    label: "Manage Interactables — promote to a test companion's kind that lists nothing",
    reaches: 'beyond',
    smokeLabels: [],
    query: { interactableKinds: 'empty' },
    steps: [
      { selector: '[data-interactable-manager-promote-toggle]' },
      { selector: '[data-interactable-manager-source-type-option="kind:fabricate:lab-posts"]' },
    ],
    expectSelector: '.fab-im-promote [data-interactable-manager-source]',
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/interactables\/promoteKindSources\.js$/,
      /^src\/ui\/svelte\/apps\/interactables\/InteractablesManagerRoot\.svelte$/,
    ],
  }),
  interactablesManagerCase({
    id: 'interactables-manager-promote-no-regions',
    label: 'Manage Interactables — promote on a scene with no region drawn',
    reaches: 'beyond',
    smokeLabels: [],
    query: { interactableKinds: 'bare' },
    steps: [{ selector: '[data-interactable-manager-promote-toggle]' }],
    expectSelector: '.fab-im-promote [data-interactable-manager-no-regions]',
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/interactables\/promoteKindSources\.js$/,
      /^src\/ui\/svelte\/apps\/interactables\/InteractablesManagerRoot\.svelte$/,
    ],
  }),
  interactablesManagerCase({
    id: 'interactables-manager-promote-many-types',
    label: 'Manage Interactables — four source types, offered as a select',
    reaches: 'beyond',
    smokeLabels: [],
    query: { interactableKinds: 'many' },
    steps: [
      { selector: '[data-interactable-manager-promote-toggle]' },
      { selector: '[data-interactable-manager-source-type]' },
    ],
    expectSelector:
      '.fabricate-interactables-manager > .fabricate-select-popover ' +
      '[data-popover-option="kind:fabricate:lab-people"]',
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/interactables\/promoteKindSources\.js$/,
      /^src\/ui\/svelte\/apps\/interactables\/InteractablesManagerRoot\.svelte$/,
    ],
  }),
  interactablesManagerCase({
    id: 'interactables-manager-promote-long-entry',
    label: "Manage Interactables — a companion's long entry name, trimmed in its picker",
    reaches: 'beyond',
    smokeLabels: [],
    query: { interactableKinds: 'many' },
    steps: [
      { selector: '[data-interactable-manager-promote-toggle]' },
      ...chooseSelectOption('[data-interactable-manager-source-type]', 'kind:fabricate:lab-people'),
      ...chooseSelectOption('[data-interactable-manager-source]', 'warden'),
    ],
    expectSelector: '.fab-im-promote [data-interactable-manager-source]',
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/interactables\/promoteKindSources\.js$/,
      /^src\/ui\/svelte\/apps\/interactables\/InteractablesManagerRoot\.svelte$/,
    ],
  }),
  interactablesManagerCase({
    id: 'interactables-manager-promote',
    label: 'Manage Interactables — promote panel, ready to promote',
    reaches: 'window',
    smokeLabels: ['interactables-manager-promote'],
    steps: [
      { selector: '[data-interactable-manager-promote-toggle]' },
      // The one selection the panel cannot make for itself: system and source auto-pick, and the region does not.
      ...chooseSelectOption(
        '[data-interactable-manager-region]',
        'deep-gate',
        '.fabricate-interactables-manager'
      ),
    ],
    // `:not([disabled])` asserts `canPromote` — region and system and source — so a broken auto-pick fails here.
    expectSelector:
      '[data-interactable-manager-promote] ' +
      '[data-interactable-manager-promote-confirm]:not([disabled])',
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/interactables\//,
      /^src\/ui\/InteractablesManagerApp\.svelte\.js$/,
    ],
  }),
  interactablesManagerCase({
    // The widest trigger in the three windows, with its panel open.
    id: 'interactables-manager-region-open',
    label: 'Manage Interactables — promote region picker open under a full-width trigger',
    // `beyond`: the smoke opens the promote card but never rests on a panel, so there is no counterpart.
    reaches: 'beyond',
    smokeLabels: [],
    steps: [
      { selector: '[data-interactable-manager-promote-toggle]' },
      { selector: '[data-interactable-manager-region]' },
    ],
    expectSelector:
      '.fabricate-interactables-manager > .fabricate-select-popover ' +
      '[data-popover-option="deep-gate"]',
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/interactables\//,
      /^src\/ui\/InteractablesManagerApp\.svelte\.js$/,
      ...ANCHORED_POPOVER_SOURCES,
    ],
  }),
  interactablesManagerCase({
    id: 'interactables-manager-delete-made-marker',
    label: 'Manage Interactables — delete confirm for an interactable with a made marker',
    // `beyond`: the smoke never deletes an interactable, so there is no counterpart.
    reaches: 'beyond',
    smokeLabels: [],
    steps: [
      {
        selector:
          '.fab-im-row:has([data-interactable-manager-chip-marker="Tile"]) ' +
          '[data-interactable-manager-delete]',
      },
    ],
    // `dialog: 'open'` leaves the confirmation standing: the dialog is the state.
    query: { dialog: 'open' },
    expectSelector: '.application.dialog',
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/InteractablesManagerApp\.svelte\.js$/,
      /^src\/canvas\/regions\/interactableDeletion\.js$/,
    ],
  }),
  interactablesManagerCase({
    id: 'interactables-manager-empty',
    label: 'Manage Interactables — scene with no interactables',
    reaches: 'window',
    smokeLabels: ['interactables-manager-empty'],
    // A world whose scene carries no `fabricate.interactable` behaviour at all.
    query: { noInteractables: '1' },
    steps: [],
    expectSelector:
      '.fabricate-interactables-manager-body .fab-im-list-section .manager-empty:not(.is-note):not(.is-filtered)[data-interactable-manager-empty]',
    kinds: ['canvas', 'interactables'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/interactables\//,
      /^src\/ui\/InteractablesManagerApp\.svelte\.js$/,
    ],
  }),
  managerCase({
    id: 'interaction-prompt-kind-specimen',
    label:
      "Specimen — the Interact prompt for a test companion's entry, its label as the action, above a Tool station's",
    // Beyond the smoke: no companion registers a kind until the seam is published.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'interaction-prompt' },
    steps: [],
    expectSelector: '.fabricate-interaction-prompt[aria-label="Read Guildhall board"]',
    kinds: ['canvas', 'specimen'],
    sourceMatches: [
      /^src\/ui\/InteractionPromptApp\.svelte\.js$/,
      /^src\/canvas\/regionEnterPrompt\.js$/,
    ],
  }),
]);
