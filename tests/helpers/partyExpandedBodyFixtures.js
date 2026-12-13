/** `PartyExpandedBody` mounted on its own: the harness options, the party and actor fixtures, the drivers. */
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from './foundryBridgeModules.js';

/** The body's compiled tree, a frozen roster so the mounted-harness primitive guard reads it. */
export const PARTY_BODY_COMPILED_MODULES = Object.freeze([
  // The manager's one chip and one no-state primitive.
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/EmptyState.svelte',
  'src/ui/svelte/components/Button.svelte',
  'src/ui/svelte/components/Kicker.svelte',
  'src/ui/svelte/components/Well.svelte',
  'src/ui/svelte/components/ListRow.svelte',
  'src/ui/svelte/components/Medallion.svelte',
  'src/ui/svelte/components/SearchablePopover.svelte',
  'src/ui/svelte/components/SearchablePopoverPanel.svelte',
  'src/ui/svelte/apps/manager/RealmOverridePicker.svelte',
  'src/ui/svelte/components/Field.svelte',
  'src/ui/svelte/apps/manager/InlineRenameField.svelte',
  'src/ui/svelte/apps/manager/PartyMemberRow.svelte',
  'src/ui/svelte/apps/manager/PartyAddMemberPanel.svelte',
  'src/ui/svelte/apps/manager/PartyTravelActorPanel.svelte',
  'src/ui/svelte/apps/manager/PartyExpandedBody.svelte',
]);

/** The module closure `createMountedComponentHarness` needs to mount the body. */
export const PARTY_BODY_MODULES = Object.freeze({
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/apps/manager/recordPickerOptions.js',
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/util/iconPickerPopover.js',
    'src/ui/svelte/util/listboxNavigation.js',
    'src/ui/svelte/util/pickerOptionModel.js',
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/svelte/util/dropUtils.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/actions/anchoredPopover.js',
    'src/ui/svelte/util/overlayBounds.js',
    'src/ui/svelte/actions/dragDrop.js',
  ],
  componentPath: 'src/ui/svelte/apps/manager/PartyExpandedBody.svelte',
});

export function makeParty(overrides = {}) {
  return {
    id: 'p1',
    name: 'Wardens',
    enabled: false,
    memberCards: [],
    memberActorUuids: [],
    memberCount: 0,
    travelActor: null,
    travelActorUuid: '',
    staleTravelActor: null,
    overrideMode: 'none',
    overrideRealmIds: [],
    ...overrides,
  };
}

export function member(overrides = {}) {
  return { uuid: 'Actor.a', name: 'Alara', img: '', stale: false, ...overrides };
}

// The projection the manager app hands down carries an `isPlayerCharacter` boolean and no raw
// `type` — that field is dropped precisely because it is what an `actor.type === 'character'`
// filter grows back out of. The fixtures mirror the real projection, so a component that read
// `type` would filter everything out rather than pass.
export const actors = [
  { uuid: 'Actor.a', id: 'a', name: 'Alara', img: 'icons/a.webp', isPlayerCharacter: true },
  { uuid: 'Actor.b', id: 'b', name: 'Bromm', img: '', isPlayerCharacter: true },
  { uuid: 'Actor.n', id: 'n', name: 'Nasty NPC', img: '', isPlayerCharacter: false },
  { uuid: 'Actor.u', id: 'u', name: 'Unprojected Ancient', img: '' },
];

/** Mounts the body on `harness` over a disabled, empty party, with `props` on top. */
export const bodyMounter =
  (harness) =>
  (props = {}) =>
    harness.mount({
      party: makeParty(),
      parties: [],
      actorOptions: [],
      saving: false,
      ...props,
    });

export function optionNames(root) {
  return [
    ...root.querySelectorAll(':scope .manager-travel-option .manager-travel-option-name'),
  ].map((node) => node.textContent.trim());
}
