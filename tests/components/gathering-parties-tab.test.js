import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SEARCHABLE_POPOVER_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';
import { PICKER_SCROLLER_SELECTOR } from '../../src/ui/svelte/util/overlayBounds.js';
import { choosePageSize, pageSizeValues } from '../helpers/page-size-control.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');

// `createMountedComponentHarness` validates the full static dependency closure BEFORE mounting,
// so a `.svelte` this tree renders that the list omits fails with a named error instead of
// hanging the suite at the 300s timeout with `# cancelled N` and `# fail 0`.
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-parties-tab-',
  rawModules: [
    // The raw closure the shared `<Select>` reaches through `SearchablePopover`.
    ...SEARCHABLE_POPOVER_RAW_MODULES,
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
  compiledModules: [
    ...PAGINATION_COMPILED_MODULES,
    // The searchable popover's compiled closure.
    ...SEARCHABLE_POPOVER_COMPILED_MODULES,
    'src/ui/svelte/components/IconButton.svelte',
    // The pane's search is the shared field and its refusal banner the shared
    // notice. A component the tree renders and this list omits HANGS the suite (reported as
    // `# cancelled`) rather than failing it.
    'src/ui/svelte/components/SearchField.svelte',
    'src/ui/svelte/components/Notice.svelte',
    'src/ui/svelte/apps/manager/RealmOverridePicker.svelte',
    'src/ui/svelte/components/Field.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/Well.svelte',
    'src/ui/svelte/components/ListRow.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/apps/manager/InlineRenameField.svelte',
    'src/ui/svelte/apps/manager/PartyMemberRow.svelte',
    'src/ui/svelte/apps/manager/PartyAddMemberPanel.svelte',
    'src/ui/svelte/apps/manager/PartyTravelActorPanel.svelte',
    'src/ui/svelte/apps/manager/PartyExpandedBody.svelte',
    'src/ui/svelte/apps/manager/GatheringPartiesTab.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/GatheringPartiesTab.svelte',
});

function makeParty(overrides = {}) {
  return {
    id: 'p1',
    name: 'Vanguard',
    enabled: false,
    memberCards: [],
    memberActorUuids: [],
    memberCount: 0,
    travelActor: null,
    travelActorUuid: '',
    staleTravelActor: null,
    overrideMode: 'none',
    overrideRealmIds: [],
    currentRealmEvidence: { source: 'unresolved', resolved: false, realms: [], staleRealmIds: [] },
    ...overrides,
  };
}

function makeParties(count) {
  return Array.from({ length: count }, (_, index) =>
    makeParty({ id: `p${index + 1}`, name: `Party ${index + 1}` })
  );
}

const pageOf = (page, total) =>
  rendered('FABRICATE.Admin.Manager.Pagination.PageOf', { page, total });
const matchCount = (matched, total) =>
  rendered('FABRICATE.Admin.Manager.World.Parties.Search.Count', { matched, total });
const pickerCount = (matched, total) =>
  rendered('FABRICATE.Admin.Manager.World.Parties.TravelActor.PickerCount', { matched, total });

// Pagination reads the app root's localizer from context.
let appContext;

function mountTab(props = {}) {
  return harness.mount(
    { parties: [], systemId: 'sys-1', systemRealms: [], ...props },
    { context: appContext }
  );
}

function cards(root) {
  return root.querySelectorAll('.manager-travel-parties-row');
}

// The hook on the input. The field is `SearchField`.
function typeSearch(root, value) {
  const input = root.querySelector('[data-manager-party-search]');
  input.value = value;
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();
  return input;
}

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
  const { APP_LOCALIZER } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
  const { localize } = await harness.loadRawModule('src/ui/svelte/util/foundryBridge.js');
  appContext = new Map([[APP_LOCALIZER, localize]]);
});
after(() => {
  restoreI18n?.();
  return harness.teardown();
});
afterEach(() => harness.remount());

describe('GatheringPartiesTab (mounted)', () => {
  it('renders the shared empty state with a create action when there are no parties', async () => {
    const created = [];
    const root = await mountTab({ parties: [], onCreateParty: () => created.push(true) });
    assert.equal(cards(root).length, 0);
    assert.ok(root.querySelector('[data-travel-parties-none]'), 'no-parties panel renders');
    root.querySelector('[data-manager-party-create]').click();
    flushSync();
    assert.deepEqual(created, [true]);
  });

  it('draws each party as a card, its add panel as a well in it, and its eyebrows as kickers', async () => {
    const root = await mountTab({
      parties: [makeParty({ id: 'p1', enabled: true }), makeParty({ id: 'p2', name: 'Scouts' })],
      actorOptions: [{ uuid: 'Actor.a', id: 'a', name: 'Alara', img: '', isPlayerCharacter: true }],
    });
    assert.equal(cards(root).length, 2);
    for (const card of cards(root)) {
      assert.ok(card.classList.contains('fabricate-card'));
      assert.ok(!card.parentElement.closest('.fabricate-card'), 'a card never holds a card');
    }

    root.querySelector('[data-manager-party-add-open="p1"]').click();
    flushSync();
    const panel = root.querySelector('[data-manager-party-add]');
    assert.ok(panel.classList.contains('fab-well'), 'the add panel is a well');
    assert.ok(Boolean(panel.closest('.fabricate-card')), 'the well sits inside a card');
    for (const well of root.querySelectorAll('.fab-well')) {
      assert.ok(!well.parentElement.closest('.fab-well'), 'a well never holds a well');
    }
    assert.ok(
      Boolean(panel.querySelector('[data-manager-party-candidate].fabricate-list-row-open')),
      'a candidate is a list row'
    );

    for (const hook of [
      'data-manager-party-actor-eyebrow',
      'data-manager-party-override-eyebrow',
    ]) {
      const eyebrows = root.querySelectorAll(`[${hook}]`);
      assert.equal(eyebrows.length, 2, hook);
      for (const node of eyebrows) assert.ok(node.classList.contains('fab-kicker'), hook);
    }
  });

  it('suppresses the search bar at one party and shows it at two', async () => {
    let root = await mountTab({ parties: makeParties(1) });
    assert.ok(!root.querySelector('[data-manager-party-search]'), 'no search bar at one party');
    harness.remount();

    root = await mountTab({ parties: makeParties(2) });
    assert.ok(Boolean(root.querySelector('[data-manager-party-search]')), 'search bar at two');
  });

  it('reports MATCHED of TOTAL, not page of total', async () => {
    const root = await mountTab({ parties: makeParties(5) });
    // Page size is 3, so a page-of-total counter would read "3 of 5".
    assert.equal(
      root.querySelector('[data-manager-party-match-count]').textContent.trim(),
      matchCount(5, 5)
    );
    typeSearch(root, 'Party 3');
    assert.equal(
      root.querySelector('[data-manager-party-match-count]').textContent.trim(),
      matchCount(1, 5)
    );
  });

  it('matches a member name as well as a party name', async () => {
    const root = await mountTab({
      parties: [
        makeParty({ id: 'p1', name: 'Wardens' }),
        makeParty({
          id: 'p2',
          name: 'Scouts',
          memberCards: [{ uuid: 'Actor.a', name: 'Alara', img: '', stale: false }],
          memberActorUuids: ['Actor.a'],
          memberCount: 1,
        }),
      ],
    });
    typeSearch(root, 'alara');
    assert.equal(cards(root).length, 1);
    assert.equal(cards(root)[0].getAttribute('data-manager-travel-party-id'), 'p2');
  });

  it('matches a travel-actor name', async () => {
    const root = await mountTab({
      parties: [
        makeParty({ id: 'p1', name: 'Wardens' }),
        makeParty({
          id: 'p2',
          name: 'Scouts',
          travelActorUuid: 'Actor.v',
          travelActor: { uuid: 'Actor.v', name: 'Vosk', img: '' },
        }),
      ],
    });
    typeSearch(root, 'vosk');
    assert.equal(cards(root).length, 1);
    assert.equal(cards(root)[0].getAttribute('data-manager-travel-party-id'), 'p2');
  });

  it('renders the shared filtered panel and NO card list when nothing matches', async () => {
    const root = await mountTab({ parties: makeParties(3) });
    // The negative control for the pager assertion below.
    assert.ok(Boolean(root.querySelector('.fabricate-pagination')), 'the matched pane pages');

    const query = 'zzz';
    typeSearch(root, `  ${query} `);
    const noMatch = root.querySelector('[data-travel-parties-no-match]');
    assert.ok(Boolean(noMatch), 'filtered panel');
    assert.equal(
      noMatch.textContent.trim(),
      rendered('FABRICATE.Admin.Manager.World.Parties.NoMatch', { query }),
      'the hint names the trimmed query'
    );
    assert.ok(!root.querySelector('.manager-travel-parties-list'), 'no card list');
    assert.equal(cards(root).length, 0);
    // `tpl:2545` is `pager: { show: matched.length > 0 }`. Outside the matched branch the
    // pager drew "Showing 0-0 of 0 / Page 1 of 1" under the no-match panel — and the
    // zero-parties state above already draws no pager, so it was inconsistent with itself.
    assert.ok(!root.querySelector('.fabricate-pagination'), 'nothing matched, so nothing to page');
  });

  it('returns to page 1 on a search keystroke', async () => {
    const root = await mountTab({ parties: makeParties(9) });
    root.querySelector('[data-pagination-next]').click();
    flushSync();
    assert.equal(root.querySelector('[data-pagination-page]').textContent.trim(), pageOf(2, 3));
    typeSearch(root, 'Party');
    assert.equal(root.querySelector('[data-pagination-page]').textContent.trim(), pageOf(1, 3));
  });

  it('returns to page ONE on a page-size change, where the clamp cannot do it for us', async () => {
    // 13 parties, walked to page 3 of 5 at size 3.
    const root = await mountTab({ parties: makeParties(13) });
    root.querySelector('[data-pagination-next]').click();
    flushSync();
    root.querySelector('[data-pagination-next]').click();
    flushSync();
    assert.equal(root.querySelector('[data-pagination-page]').textContent.trim(), pageOf(3, 5));

    choosePageSize(root, '', 6);

    assert.equal(root.querySelector('[data-pagination-page]').textContent.trim(), pageOf(1, 3));
    assert.equal(
      cards(root)[0].getAttribute('data-manager-travel-party-id'),
      'p1',
      'the first party is back on screen, so the index really reset'
    );
  });

  it('holds the pager back below three matches, and brings it in at three', async () => {
    let root = await mountTab({ parties: makeParties(2) });
    // Two parties are one page at every offered size.
    // "Showing 1–2 of 2 · Page 1 of 1" over a list the GM is already seeing in full.
    assert.ok(!root.querySelector('[data-manager-party-pagination]'), 'no footer at two');
    harness.remount();

    root = await mountTab({ parties: makeParties(3) });
    assert.ok(Boolean(root.querySelector('[data-manager-party-pagination]')), 'footer at three');

    // The gate reads the FILTERED set — the set every number in the bar counts.
    typeSearch(root, 'Party 1');
    assert.equal(cards(root).length, 1);
    assert.ok(!root.querySelector('[data-manager-party-pagination]'), 'and goes with the match');
  });

  it('clears the query when the search gate closes, so a delete cannot strand the pane', async () => {
    const root = await mountTab({ parties: makeParties(2) });
    typeSearch(root, 'Party 2');
    assert.equal(cards(root).length, 1);

    // The second party is deleted upstream: the search bar unmounts with it.
    await harness.setProps({ parties: makeParties(1) });
    assert.ok(!root.querySelector('[data-manager-party-search]'), 'search bar is gone');
    assert.ok(!root.querySelector('[data-travel-parties-no-match]'), 'not stranded in no-match');
    assert.equal(cards(root).length, 1);
  });

  it('offers exactly 3/6/9 per page and defaults to 3', async () => {
    const root = await mountTab({ parties: makeParties(9) });
    // Counted, not merely present.
    assert.deepEqual(pageSizeValues(root), ['3', '6', '9']);
    assert.equal(cards(root).length, 3);
  });

  it('force-closes page-local controls and resets actor search on a page-SIZE change', async () => {
    const root = await mountTab({
      parties: [
        makeParty({
          id: 'p1',
          name: 'Wardens',
          memberCards: [{ uuid: 'Actor.a', name: 'Alara', img: '', stale: false }],
          memberActorUuids: ['Actor.a'],
          memberCount: 1,
        }),
        ...makeParties(4).map((party, index) => makeParty({ id: `q${index}`, name: `Q${index}` })),
      ],
      actorOptions: [
        { uuid: 'Actor.a', id: 'a', name: 'Alara', img: '', isPlayerCharacter: true },
        { uuid: 'Actor.b', id: 'b', name: 'Bromm', img: '', isPlayerCharacter: true },
        { uuid: 'Actor.w', id: 'w', name: 'Wagon', img: '', isPlayerCharacter: false },
      ],
    });

    root.querySelector('.manager-party-member-move').click();
    flushSync();
    root.querySelector('[data-manager-party-actor-trigger="p1"]').click();
    flushSync();
    assert.ok(Boolean(root.querySelector('[data-manager-party-move-drawer]')), 'drawer opened');
    assert.ok(Boolean(root.querySelector('.manager-travel-popover')), 'picker opened');
    const pickerSearch = root.querySelector('.manager-travel-picker-inline input');
    pickerSearch.value = 'bromm';
    pickerSearch.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
    assert.equal(root.querySelectorAll('.manager-travel-option').length, 1, 'picker is filtered');
    // 2, not 3: the Wagon is not of a configured player-character type.
    assert.equal(
      root.querySelector('[data-popover-filtered-count]').textContent.trim(),
      pickerCount(1, 2)
    );

    // A page CHANGE would unmount the keyed cards and close both incidentally.
    choosePageSize(root, '', 6);

    assert.ok(!root.querySelector('[data-manager-party-move-drawer]'), 'drawer closed');
    assert.ok(!root.querySelector('.manager-travel-popover'), 'picker closed');

    root.querySelector('[data-manager-party-actor-trigger="p1"]').click();
    flushSync();
    assert.equal(
      root.querySelectorAll('.manager-travel-option').length,
      2,
      'the surviving card reopens with every eligible actor option'
    );
    assert.equal(
      root.querySelector('[data-popover-filtered-count]').textContent.trim(),
      pickerCount(2, 2)
    );
  });

  it('places the persistent pager in a full-width sibling footer outside the card scroller', async () => {
    const root = await mountTab({ parties: makeParties(5) });
    const scroller = root.querySelector('.manager-travel-parties-content');
    const footer = root.querySelector('[data-manager-party-pagination]');
    const pager = footer.querySelector('.fabricate-pagination');

    assert.equal(footer.parentElement, root.querySelector('.manager-travel-parties'));
    assert.ok(!scroller.contains(footer), 'the footer cannot scroll over cards');
    assert.equal(pager.parentElement, footer, 'the shared paginator fills that footer');
  });

  it('routes a rejected member add to the card that issued it, and to no other', async () => {
    const root = await mountTab({
      parties: makeParties(2),
      actorOptions: [{ uuid: 'Actor.a', id: 'a', name: 'Alara', img: '', isPlayerCharacter: true }],
    });
    root.querySelector('[data-manager-party-add-open="p2"]').click();
    flushSync();
    root.querySelector('[data-manager-party-candidate="Actor.a"]').click();
    flushSync();

    await harness.setProps({
      travelError: 'This actor already belongs to another enabled party.',
      travelFieldErrors: { members: 'This actor already belongs to another enabled party.' },
    });

    const second = cards(root)[1];
    assert.ok(Boolean(second.querySelector('#party-member-error-p2')), 'error on the issuing card');
    assert.ok(!cards(root)[0].querySelector('.manager-party-field-error'), 'and on no other card');
    assert.ok(
      !root.querySelector('[data-manager-party-summary-error]'),
      'a field error does not also render the pane summary'
    );
  });

  it('keeps an existing card error attributed when another card action is cancelled', async () => {
    const parties = [
      makeParty({ id: 'p1', name: 'Wardens' }),
      makeParty({
        id: 'p2',
        name: 'Scouts',
        memberCards: [{ uuid: 'Actor.b', name: 'Bromm', img: '', stale: false }],
        memberActorUuids: ['Actor.b'],
        memberCount: 1,
      }),
    ];
    const root = await mountTab({
      parties,
      actorOptions: [
        { uuid: 'Actor.a', id: 'a', name: 'Alara', img: '', isPlayerCharacter: true },
        { uuid: 'Actor.b', id: 'b', name: 'Bromm', img: '', isPlayerCharacter: true },
      ],
      onDeleteParty: async () => false,
      onAddMember: async () => false,
      onMoveMember: async () => false,
    });

    root.querySelector('[data-manager-party-travel-actor="p1"]').dispatchEvent(
      Object.assign(new window.Event('drop', { bubbles: true }), {
        dataTransfer: {
          getData: () => JSON.stringify({ type: 'Actor', uuid: 'Actor.a' }),
        },
      })
    );
    flushSync();
    await harness.setProps({
      travelError: 'This travel actor is already used by another enabled party.',
      travelFieldErrors: {
        travelActor: 'This travel actor is already used by another enabled party.',
      },
    });
    assert.ok(Boolean(root.querySelector('#party-travel-actor-error-p1')));

    root.querySelector('[data-manager-party-delete="p2"]').click();
    await Promise.resolve();
    flushSync();
    assert.ok(Boolean(root.querySelector('#party-travel-actor-error-p1')), 'delete cancel');

    root.querySelector('[data-manager-party-add-open="p2"]').click();
    flushSync();
    root.querySelector('[data-manager-party-candidate="Actor.a"]').click();
    await Promise.resolve();
    flushSync();
    assert.ok(Boolean(root.querySelector('#party-travel-actor-error-p1')), 'add/move cancel');

    root.querySelector('.manager-party-member-move').click();
    flushSync();
    root.querySelector('.manager-party-move-target').click();
    await Promise.resolve();
    flushSync();
    assert.ok(Boolean(root.querySelector('#party-travel-actor-error-p1')), 'move cancel');
    assert.ok(!root.querySelector('#party-travel-actor-error-p2'));
  });

  it('routes a rejected travel-actor assignment beneath that card travel-actor panel', async () => {
    const root = await mountTab({ parties: makeParties(2) });
    const tile = root.querySelector('[data-manager-party-travel-actor="p2"]');
    const drop = new window.Event('drop', { bubbles: true });
    drop.preventDefault = () => {};
    drop.dataTransfer = { getData: () => JSON.stringify({ type: 'Actor', uuid: 'Actor.x' }) };
    tile.dispatchEvent(drop);
    flushSync();

    await harness.setProps({
      travelError: 'This travel actor is already used by another enabled party.',
      travelFieldErrors: {
        travelActor: 'This travel actor is already used by another enabled party.',
      },
    });

    assert.ok(Boolean(root.querySelector('#party-travel-actor-error-p2')));
    assert.equal(
      root.querySelector('[data-manager-party-travel-actor="p2"]').getAttribute('aria-describedby'),
      'party-travel-actor-error-p2'
    );
    assert.ok(!root.querySelector('#party-travel-actor-error-p1'));
  });

  it('renders a rejected ENABLE as the pane-level summary above the list', async () => {
    // `setPartyEnabled` passes no field context.
    const root = await mountTab({
      parties: [
        makeParty({ id: 'p1', name: 'Wardens', enabled: true, travelActorUuid: 'Actor.v' }),
        makeParty({ id: 'p2', name: 'Scouts' }),
      ],
    });
    root.querySelector('[data-manager-party-enable="p1"]').click();
    flushSync();

    const travelError = 'Only one enabled party may hold this actor.';
    await harness.setProps({ travelError });
    const summary = root.querySelector('[data-manager-party-summary-error]');
    assert.ok(Boolean(summary), 'a context-free error renders once above the card list');
    assert.equal(summary.textContent.trim(), travelError);
  });

  it('falls back to the pane summary when the issuing card is filtered off the page', async () => {
    const root = await mountTab({
      parties: [makeParty({ id: 'p1', name: 'Wardens' }), makeParty({ id: 'p2', name: 'Scouts' })],
      actorOptions: [{ uuid: 'Actor.a', id: 'a', name: 'Alara', img: '', isPlayerCharacter: true }],
    });
    root.querySelector('[data-manager-party-add-open="p2"]').click();
    flushSync();
    root.querySelector('[data-manager-party-candidate="Actor.a"]').click();
    flushSync();
    await harness.setProps({
      travelError: 'This actor already belongs to another enabled party.',
      travelFieldErrors: { members: 'This actor already belongs to another enabled party.' },
    });
    typeSearch(root, 'wardens');

    assert.ok(!root.querySelector('#party-member-error-p2'), 'the issuing card is gone');
    assert.ok(
      Boolean(root.querySelector('[data-manager-party-summary-error]')),
      'so the error falls back to the summary rather than disappearing'
    );
  });

  it('keeps the realm-override gate lock inside [data-travel-panel="parties"]', async () => {
    const hint = 'Enable Travel & Realms to set a current-realm override.';
    const root = await mountTab({
      parties: makeParties(1),
      realmOverridesAvailable: false,
      realmOverridesUnavailableHint: hint,
    });
    const lock = root.querySelector(
      '[data-travel-panel="parties"] [data-party-realm-override-unavailable]'
    );
    assert.ok(
      Boolean(lock),
      "the `manager-world-parties-no-selection` case's `expectSelector` matches on exactly this pair"
    );
    assert.equal(
      lock.querySelector(':scope > span:not([data-manager-party-override-eyebrow])').textContent,
      hint
    );
    assert.equal(
      lock.querySelector('[data-manager-party-override-eyebrow]').textContent.trim(),
      rendered('FABRICATE.Admin.Manager.World.Parties.Override.Eyebrow')
    );
    assert.ok(!root.querySelector('.manager-travel-parties-override-trigger'));
  });

  it('keeps the realm-override picker on the value-bearing trigger with an in-popover search', async () => {
    // NOT a characterization of the primitive's untouched path any more.
    const chosen = [];
    const systemRealms = [
      { id: 'r1', name: 'Northreach', enabled: true },
      { id: 'r2', name: 'Ashen March', enabled: true },
    ];
    const root = await mountTab({
      parties: [makeParty({ id: 'p1', name: 'Wardens' })],
      systemRealms,
      onSetRealmOverride: (partyId, systemId, ids) => chosen.push([partyId, systemId, ids]),
    });

    const trigger = root.querySelector('.manager-travel-parties-override-trigger');
    assert.equal(trigger.getAttribute('aria-haspopup'), 'dialog');
    trigger.click();
    flushSync();

    assert.ok(
      Boolean(root.querySelector('.manager-travel-popover-search input')),
      'in-popover search'
    );
    assert.ok(
      Boolean(root.querySelector('.manager-travel-parties-override-trigger')),
      'the trigger button stays mounted in the default mode'
    );
    Array.from(root.querySelectorAll('.manager-travel-option'))
      .find((option) => option.textContent.trim() === systemRealms[1].name)
      .click();
    flushSync();
    assert.deepEqual(chosen, [['p1', 'sys-1', ['r2']]]);
  });

  it('teaches SearchablePopover the pane scroller so a card picker is bounded by the pane', () => {
    // happy-dom returns a zero-valued `getBoundingClientRect`.
    assert.match(PICKER_SCROLLER_SELECTOR, /\.manager-table-scroll/);
    assert.match(PICKER_SCROLLER_SELECTOR, /\.manager-travel-parties/);

    const source = readFileSync(
      resolve(repoRoot, 'src/ui/svelte/components/SearchablePopover.svelte'),
      'utf8'
    );
    assert.match(
      source,
      /bounds = pickerScrollerBounds/,
      'SearchablePopover no longer defaults to the shipped scroller walk'
    );
  });
});
