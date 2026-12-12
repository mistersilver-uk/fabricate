import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import {
  PARTY_BODY_COMPILED_MODULES,
  PARTY_BODY_MODULES,
  actors,
  bodyMounter,
  makeParty,
  member,
  optionNames,
} from '../helpers/partyExpandedBodyFixtures.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-party-body-',
  ...PARTY_BODY_MODULES,
  compiledModules: [...PARTY_BODY_COMPILED_MODULES],
});
const mountBody = bodyMounter(harness);

const PARTIES = 'FABRICATE.Admin.Manager.World.Parties';
const partyCopy = (name, data = {}) => rendered(`${PARTIES}.${name}`, data);
const VOSK = Object.freeze({ uuid: 'Actor.v', name: 'Vosk', img: '' });
/** The head's meta line, piece by piece. */
const metaPieces = (root) =>
  [...root.querySelectorAll('.manager-party-meta > span')].map((span) => span.textContent);

let restoreCopy;
before(async () => {
  await harness.setup();
  restoreCopy = installKeyedI18n({ fillSlots: true }); // the cards fill their own `{slot}`s
});
after(() => {
  restoreCopy();
  harness.teardown();
});
afterEach(() => harness.remount());

describe('PartyExpandedBody (mounted)', () => {
  it('renames the party from the always-editable name field (commits on blur)', async () => {
    const renamed = [];
    const root = await mountBody({ onRename: (id, name) => renamed.push([id, name]) });
    const input = root.querySelector('.manager-party-name-input');
    assert.equal(input.value, makeParty().name);
    assert.equal(input.getAttribute('aria-label'), partyCopy('NameLabel'));
    input.value = 'Vanguard';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    input.dispatchEvent(new window.Event('blur', { bubbles: true }));
    flushSync();
    assert.deepEqual(renamed, [['p1', 'Vanguard']]);
  });

  it('enables a party that has NO travel actor, and still states that it has none', async () => {
    const toggles = [];
    const root = await mountBody({ onSetEnabled: (id, next) => toggles.push([id, next]) });
    const pill = root.querySelector('[data-manager-party-enable="p1"]');

    assert.equal(pill.getAttribute('aria-pressed'), 'false');
    // The travel-actor gate is gone. A party with no travel actor senses no scene regions, so it
    // is a downtime party's point. Both halves of the old gate go: no `aria-disabled`, no hint.
    // is a downtime party's point. Both halves of the old gate go: no `aria-disabled`, no stand-in hint.
    assert.ok(!pill.hasAttribute('aria-disabled'), 'the pill is not gated');
    assert.equal(pill.getAttribute('aria-describedby'), null);
    assert.ok(root.querySelector('#party-enable-gate-p1') === null, 'no gate hint element');

    // The consequence stays VISIBLE even though the configuration is allowed.
    assert.deepEqual(metaPieces(root), [
      partyCopy('MetaMembers', { count: '0' }),
      '·',
      partyCopy('MetaTravelActor', { name: partyCopy('MetaTravelActorNone') }),
      partyCopy('MetaDisabledSuffix'),
    ]);

    // The name is the ACTION and names the party.
    assert.equal(
      pill.getAttribute('aria-label'),
      partyCopy('EnableToggleLabel', { name: makeParty().name })
    );

    pill.click();
    flushSync();
    assert.deepEqual(toggles, [['p1', true]], 'and the toggle reaches the store');
  });

  it('toggles enable when a travel actor IS linked', async () => {
    const toggles = [];
    const root = await mountBody({
      party: makeParty({ travelActorUuid: VOSK.uuid, travelActor: VOSK, memberCount: 1 }),
      onSetEnabled: (id, next) => toggles.push([id, next]),
    });
    const pill = root.querySelector('[data-manager-party-enable="p1"]');
    assert.ok(!pill.hasAttribute('aria-disabled'));
    assert.deepEqual(metaPieces(root), [
      partyCopy('MetaMembersOne'),
      '·',
      partyCopy('MetaTravelActor', { name: VOSK.name }),
      partyCopy('MetaDisabledSuffix'),
    ]);
    pill.click();
    flushSync();
    assert.deepEqual(toggles, [['p1', true]]);
  });

  it('routes delete through the shared confirm seam by party id', async () => {
    const deleted = [];
    const root = await mountBody({ onDelete: (id) => deleted.push(id) });
    const trash = root.querySelector('[data-manager-party-delete="p1"]');
    assert.equal(trash.getAttribute('aria-label'), partyCopy('Delete'));
    trash.click();
    flushSync();
    // `adminStore.deleteParty` is what titles and names the confirm.
    assert.deepEqual(deleted, ['p1']);
  });

  it('renders the member meta as the FIRST applicable fact, and omits it when none applies', async () => {
    const root = await mountBody({
      party: makeParty({
        travelActorUuid: 'Actor.a',
        travelActor: { uuid: 'Actor.a', name: 'Alara', img: '' },
        memberCards: [member(), member({ uuid: 'Actor.b', name: 'Bromm' })],
        memberActorUuids: ['Actor.a', 'Actor.b'],
        memberCount: 2,
      }),
      parties: [makeParty({ id: 'p2', name: 'Scouts' })],
    });
    const rows = root.querySelectorAll('.manager-party-member-row');
    assert.equal(
      rows[0].querySelector('.manager-party-member-meta').textContent.trim(),
      partyCopy('Members.TravelActor')
    );
    assert.ok(!rows[1].querySelector('.manager-party-member-meta'), 'no empty meta line');
  });

  it('reports multi-membership on a member the store also lists elsewhere', async () => {
    const root = await mountBody({
      party: makeParty({
        memberCards: [member()],
        memberActorUuids: ['Actor.a'],
        memberCount: 1,
      }),
      parties: [
        makeParty({ id: 'p1' }),
        makeParty({ id: 'p2', name: 'Scouts', memberActorUuids: ['Actor.a'] }),
      ],
    });
    assert.equal(
      root.querySelector('.manager-party-member-meta').textContent.trim(),
      partyCopy('Members.AlsoInOne')
    );
  });

  it('renders a stale member with no move control', async () => {
    const root = await mountBody({
      party: makeParty({
        memberCards: [member({ uuid: 'Actor.gone', name: '', stale: true })],
        memberActorUuids: ['Actor.gone'],
        memberCount: 1,
      }),
      parties: [makeParty({ id: 'p1' }), makeParty({ id: 'p2', name: 'Scouts' })],
    });
    const row = root.querySelector('.manager-party-member-row');
    assert.equal(
      row.querySelector('.manager-party-member-name').textContent.trim(),
      partyCopy('Members.Stale')
    );
    assert.ok(!row.querySelector('.manager-party-member-move'), 'a stale uuid has nowhere to move');
    assert.ok(Boolean(row.querySelector('.manager-party-member-remove')), 'but can be removed');
  });

  it('removes a member', async () => {
    const removed = [];
    const root = await mountBody({
      party: makeParty({ memberCards: [member()], memberActorUuids: ['Actor.a'], memberCount: 1 }),
      onRemoveMember: (id, uuid) => removed.push([id, uuid]),
    });
    root.querySelector('.manager-party-member-remove').click();
    flushSync();
    assert.deepEqual(removed, [['p1', 'Actor.a']]);
  });

  it('opens the move drawer IN the row, marks it selected, and annotates each target', async () => {
    const root = await mountBody({
      party: makeParty({ memberCards: [member()], memberActorUuids: ['Actor.a'], memberCount: 1 }),
      parties: [
        makeParty({ id: 'p1' }),
        makeParty({ id: 'p2', name: 'Scouts', enabled: true, memberCount: 3 }),
        makeParty({
          id: 'p3',
          name: 'Reserve',
          enabled: false,
          memberCount: 1,
          memberActorUuids: ['Actor.a'],
        }),
      ],
    });

    const row = root.querySelector('.manager-party-member-row');
    assert.ok(!row.querySelector('[data-manager-party-move-drawer]'));
    row.querySelector('.manager-party-member-move').click();
    flushSync();

    const drawer = row.querySelector('[data-manager-party-move-drawer="Actor.a"]');
    assert.ok(Boolean(drawer), 'the drawer expands inside the row, not in a portal');
    assert.ok(row.classList.contains('is-moving'), 'the row reads as selected while it is open');
    const eyebrow = drawer.querySelector('[data-manager-party-move-eyebrow]');
    assert.equal(
      eyebrow.textContent.trim(),
      partyCopy('Members.MoveHeading', { name: member().name })
    );

    const metas = Array.from(drawer.querySelectorAll('.manager-party-move-target-meta')).map(
      (node) => node.textContent.trim()
    );
    assert.equal(metas[0], partyCopy('Members.MoveTargetMeta', { count: '3' }));
    assert.equal(
      metas[1],
      ['MoveTargetMetaOne', 'MoveTargetDisabled', 'MoveTargetAlreadyMember']
        .map((name) => partyCopy(`Members.${name}`))
        .join('')
    );
  });

  it('opens the move drawer and EXPLAINS a one-party world instead of disabling the trigger', async () => {
    const root = await mountBody({
      party: makeParty({ memberCards: [member()], memberActorUuids: ['Actor.a'], memberCount: 1 }),
      parties: [makeParty({ id: 'p1' })],
    });
    const move = root.querySelector('.manager-party-member-move');
    assert.ok(!move.hasAttribute('disabled'), 'the trigger stays operable');
    move.click();
    flushSync();
    assert.equal(
      root.querySelector('.manager-party-move-none').textContent.trim(),
      partyCopy('Members.NoMoveTargets')
    );
  });

  it('closes the move drawer on Cancel without calling onMoveMember', async () => {
    const moved = [];
    const root = await mountBody({
      party: makeParty({ memberCards: [member()], memberActorUuids: ['Actor.a'], memberCount: 1 }),
      parties: [makeParty({ id: 'p1' }), makeParty({ id: 'p2', name: 'Scouts' })],
      onMoveMember: (from, to, uuid) => moved.push([from, to, uuid]),
    });
    root.querySelector('.manager-party-member-move').click();
    flushSync();
    const cancel = root.querySelector('.manager-party-move-cancel');
    assert.equal(cancel.textContent.trim(), partyCopy('Members.MoveCancel'));
    cancel.click();
    flushSync();
    assert.ok(!root.querySelector('[data-manager-party-move-drawer]'), 'drawer closed');
    assert.deepEqual(moved, []);
  });

  it('moves a member to the chosen target and closes the drawer', async () => {
    const moved = [];
    const root = await mountBody({
      party: makeParty({ memberCards: [member()], memberActorUuids: ['Actor.a'], memberCount: 1 }),
      parties: [makeParty({ id: 'p1' }), makeParty({ id: 'p2', name: 'Scouts' })],
      onMoveMember: (from, to, uuid) => moved.push([from, to, uuid]),
    });
    root.querySelector('.manager-party-member-move').click();
    flushSync();
    root.querySelector('.manager-party-move-target').click();
    flushSync();
    assert.deepEqual(moved, [['p1', 'p2', 'Actor.a']]);
    assert.ok(!root.querySelector('[data-manager-party-move-drawer]'));
  });

  it('offers Add a member on a zero-member party, beside the shared no-state hint', async () => {
    const root = await mountBody();
    assert.ok(Boolean(root.querySelector('[data-manager-party-members-empty]')), 'no-state hint');
    assert.ok(
      Boolean(root.querySelector('[data-manager-party-add-open="p1"]')),
      'add still offered'
    );
  });

  it('annotates add candidates as unassigned or already in another party', async () => {
    const root = await mountBody({
      party: makeParty({ id: 'p1' }),
      parties: [
        makeParty({ id: 'p1' }),
        makeParty({ id: 'p2', name: 'Scouts', memberActorUuids: ['Actor.b'] }),
      ],
      actorOptions: actors,
    });
    root.querySelector('[data-manager-party-add-open="p1"]').click();
    flushSync();

    const rows = Array.from(root.querySelectorAll('[data-manager-party-candidate]'));
    const byName = Object.fromEntries(
      rows.map((row) => [
        row.querySelector('.fabricate-list-row-name').textContent.trim(),
        row.querySelector('.fabricate-list-row-meta').textContent.trim(),
      ])
    );
    // The NPC and the UNPROJECTED actor are both excluded by the STRICT `isPlayerCharacter === true`
    // test; only the unprojected one fails under `!== false`, which an explicit `false` cannot.
    assert.deepEqual(Object.keys(byName).sort(), ['Alara', 'Bromm']);
    assert.equal(byName.Alara, partyCopy('Members.CandidateUnassigned'));
    assert.equal(byName.Bromm, partyCopy('Members.CandidateInParty', { name: 'Scouts' }));
  });

  it('adds (which the store resolves as add-or-MOVE) on choosing a candidate', async () => {
    const added = [];
    const root = await mountBody({
      parties: [
        makeParty({ id: 'p1' }),
        makeParty({ id: 'p2', name: 'Scouts', memberActorUuids: ['Actor.b'] }),
      ],
      actorOptions: actors,
      onAddMember: (id, uuid) => added.push([id, uuid]),
    });
    root.querySelector('[data-manager-party-add-open="p1"]').click();
    flushSync();
    root.querySelector('[data-manager-party-candidate="Actor.b"]').click();
    flushSync();
    // `adminStore.addOrMovePartyMember` confirms and MOVES rather than adding a second
    // membership, because an actor may be associated with at most one enabled party.
    assert.deepEqual(added, [['p1', 'Actor.b']]);
  });

  it('keeps THREE distinct add-panel empty reasons apart', async () => {
    // 1. no player-character actors configured at all — names the module setting.
    let root = await mountBody({
      actorOptions: [{ uuid: 'Actor.n', name: 'Nasty NPC', isPlayerCharacter: false }],
    });
    root.querySelector('[data-manager-party-add-open="p1"]').click();
    flushSync();
    let panel = root.querySelector('[data-manager-party-add-empty]');
    assert.equal(panel.getAttribute('data-manager-party-add-empty'), 'no-actors-configured');
    harness.remount();

    // 2. every configured character is already a member.
    root = await mountBody({
      party: makeParty({
        memberCards: [member(), member({ uuid: 'Actor.b', name: 'Bromm' })],
        memberActorUuids: ['Actor.a', 'Actor.b'],
        memberCount: 2,
      }),
      actorOptions: actors,
    });
    root.querySelector('[data-manager-party-add-open="p1"]').click();
    flushSync();
    panel = root.querySelector('[data-manager-party-add-empty]');
    assert.equal(panel.getAttribute('data-manager-party-add-empty'), 'all-already-members');
    assert.equal(panel.textContent.trim(), partyCopy('Members.AllAlreadyMembers'));
    harness.remount();

    // 3. the search matches none of the remaining candidates.
    root = await mountBody({ actorOptions: actors });
    root.querySelector('[data-manager-party-add-open="p1"]').click();
    flushSync();
    const search = root.querySelector('.manager-party-add-query');
    search.value = 'zzz';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
    panel = root.querySelector('[data-manager-party-add-empty]');
    assert.equal(panel.getAttribute('data-manager-party-add-empty'), 'no-search-match');
    assert.equal(panel.textContent.trim(), partyCopy('Members.NoAddMatches'));
  });

  it('splits the "no actors configured" reason across EmptyState\'s title and body', async () => {
    // The reason is two sentences, not one fused string, in this panel's own empty state.
    const root = await mountBody({
      actorOptions: [{ uuid: 'Actor.n', name: 'Nasty NPC', isPlayerCharacter: false }],
    });
    root.querySelector('[data-manager-party-add-open="p1"]').click();
    flushSync();
    const panel = root.querySelector('[data-manager-party-add] .manager-empty');
    assert.ok(Boolean(panel), 'the empty state renders');
    const title = panel.querySelector('h3');
    const detail = panel.querySelector('p');
    assert.equal(title?.textContent, partyCopy('Members.NoActorsConfigured'), 'renders a title');
    assert.equal(
      detail?.textContent,
      partyCopy('Members.NoActorsConfiguredHint'),
      'renders a detail'
    );
  });

  it('does not give the no-search-match reason a detail (negative control)', async () => {
    // The other branch is already a correct short title and must not gain a second
    // sentence — this is the load-bearing half: an unconditional detail forward passes
    // the test above but would also pass this one, silently.
    const root = await mountBody({ actorOptions: actors });
    root.querySelector('[data-manager-party-add-open="p1"]').click();
    flushSync();
    const search = root.querySelector('.manager-party-add-query');
    search.value = 'zzz';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
    const panel = root.querySelector('[data-manager-party-add] .manager-empty');
    assert.ok(Boolean(panel), 'the empty state renders');
    const title = panel.querySelector('h3');
    assert.equal(title?.textContent, partyCopy('Members.NoAddMatches'), 'renders a title');
    assert.ok(!panel.querySelector('p'), 'no detail paragraph for an already-short reason');
  });

  it('names the add panel for its party, labels its search, and closes it on Done', async () => {
    const root = await mountBody({ actorOptions: actors });
    root.querySelector('[data-manager-party-add-open="p1"]').click();
    flushSync();
    const panel = root.querySelector('[data-manager-party-add]');
    const name = { name: makeParty().name };
    assert.equal(panel.getAttribute('aria-label'), partyCopy('Members.AddPanelLabel', name));
    const query = panel.querySelector('.manager-party-add-query');
    assert.deepEqual(
      [query.getAttribute('placeholder'), query.getAttribute('aria-label')],
      [partyCopy('Members.AddSearchPlaceholder'), partyCopy('Members.AddSearchLabel')]
    );
    const done = root.querySelector('.manager-party-add-done');
    assert.equal(done.textContent.trim(), partyCopy('Members.AddDone'));
    done.click();
    flushSync();
    assert.ok(!root.querySelector('[data-manager-party-add]'), 'panel closed');
    assert.ok(Boolean(root.querySelector('[data-manager-party-add-open="p1"]')), 'trigger back');
  });

  it('renders the unlinked travel-actor tile through the shared no-state primitive', async () => {
    const root = await mountBody();
    const tile = root.querySelector('[data-manager-party-travel-actor="p1"]');
    assert.equal(
      tile.tagName,
      'BUTTON',
      'the button WRAPS the primitive so drop/right-click survive'
    );
    assert.equal(tile.getAttribute('title'), partyCopy('TravelActor.TileUnlinkedTitle'));
    const trigger = root.querySelector('[data-manager-party-actor-trigger="p1"]');
    assert.equal(trigger.textContent.trim(), partyCopy('TravelActor.Link'));
    const empty = tile.querySelector('[data-manager-party-travel-actor-empty]');
    assert.ok(Boolean(empty), 'the tile is the primitive in its compact treatment');
    assert.ok(empty.classList.contains('is-compact'));
    assert.equal(empty.querySelector('h3')?.textContent, partyCopy('TravelActor.None'));
    assert.equal(empty.querySelector('p')?.textContent, partyCopy('TravelActor.UnlinkedNote'));
  });

  it('sets the travel actor when an actor is dropped on the tile', async () => {
    const set = [];
    const root = await mountBody({ onSetTravelActor: (id, uuid) => set.push([id, uuid]) });
    const drop = new window.Event('drop', { bubbles: true });
    drop.preventDefault = () => {};
    drop.dataTransfer = { getData: () => JSON.stringify({ type: 'Actor', uuid: 'Actor.x' }) };
    root.querySelector('[data-manager-party-travel-actor="p1"]').dispatchEvent(drop);
    flushSync();
    assert.deepEqual(set, [['p1', 'Actor.x']]);
  });

  it('right-click OPENS the picker on an unlinked tile and UNLINKS a linked one', async () => {
    const cleared = [];
    let root = await mountBody({ onClearTravelActor: (id) => cleared.push(id) });
    const contextMenu = () => {
      const event = new window.Event('contextmenu', { bubbles: true });
      event.preventDefault = () => {};
      return event;
    };
    root.querySelector('[data-manager-party-travel-actor="p1"]').dispatchEvent(contextMenu());
    flushSync();
    assert.ok(Boolean(root.querySelector('.manager-travel-popover')), 'unlinked: opens the picker');
    assert.deepEqual(cleared, []);
    harness.remount();

    root = await mountBody({
      party: makeParty({
        travelActorUuid: 'Actor.v',
        travelActor: { uuid: 'Actor.v', name: 'Vosk', img: '' },
      }),
      onClearTravelActor: (id) => cleared.push(id),
    });
    root.querySelector('[data-manager-party-travel-actor="p1"]').dispatchEvent(contextMenu());
    flushSync();
    assert.deepEqual(cleared, ['p1'], 'linked: unlinks');
    assert.ok(!root.querySelector('.manager-travel-popover'));
  });

  it('offers a keyboard-reachable unlink button whenever a travel actor is set', async () => {
    const cleared = [];
    const root = await mountBody({
      party: makeParty({ travelActorUuid: VOSK.uuid, travelActor: VOSK }),
      onClearTravelActor: (id) => cleared.push(id),
    });
    const unlink = root.querySelector('[data-manager-party-actor-unlink="p1"]');
    assert.equal(
      unlink.getAttribute('aria-label'),
      partyCopy('TravelActor.Unlink', { name: VOSK.name })
    );
    const tile = root.querySelector('[data-manager-party-travel-actor="p1"]');
    assert.equal(tile.getAttribute('title'), partyCopy('TravelActor.TileLinkedTitle'));
    assert.deepEqual(
      ['.manager-party-actor-name', '.manager-party-actor-note'].map((piece) =>
        tile.querySelector(piece).textContent.trim()
      ),
      [VOSK.name, partyCopy('TravelActor.LinkedNote')]
    );
    assert.equal(
      root.querySelector('[data-manager-party-actor-trigger="p1"]').textContent.trim(),
      partyCopy('TravelActor.Change')
    );
    unlink.click();
    flushSync();
    assert.deepEqual(cleared, ['p1']);
  });

  it('keeps unlink enabled for a STALE travel actor', async () => {
    const cleared = [];
    const root = await mountBody({
      party: makeParty({ travelActorUuid: 'Actor.gone', staleTravelActor: 'Actor.gone' }),
      onClearTravelActor: (id) => cleared.push(id),
    });
    assert.equal(
      root.querySelector('.manager-party-actor-name').textContent.trim(),
      partyCopy('TravelActor.Stale')
    );
    const unlink = root.querySelector('[data-manager-party-actor-unlink="p1"]');
    assert.ok(!unlink.hasAttribute('disabled'));
    unlink.click();
    flushSync();
    assert.deepEqual(cleared, ['p1']);
  });

  it('keeps unlink out of the picker because the persistent accessible button already owns it', async () => {
    const root = await mountBody({
      party: makeParty({
        travelActorUuid: 'Actor.v',
        travelActor: { uuid: 'Actor.v', name: 'Vosk', img: '' },
      }),
      actorOptions: [{ uuid: 'Actor.v', name: 'Vosk', img: '', isPlayerCharacter: true }],
    });
    root.querySelector('[data-manager-party-actor-trigger="p1"]').click();
    flushSync();
    assert.ok(root.querySelector('[data-manager-party-actor-unlink-footer]') === null);
    assert.ok(root.querySelector('[data-manager-party-actor-unlink="p1"]'));
    // `.manager-travel-actor-popover` carries NO styling any more.
    assert.ok(
      root.querySelector('.manager-travel-popover.manager-travel-actor-popover'),
      'the picker keeps the View Lab capture hook'
    );
  });

  it('offers only CONFIGURED player-character actors, annotated with where they already stand', async () => {
    const root = await mountBody({
      party: makeParty({ id: 'p1' }),
      parties: [
        makeParty({ id: 'p1' }),
        makeParty({
          id: 'p2',
          name: 'Scouts',
          travelActorUuid: 'Actor.v',
          memberActorUuids: ['Actor.b'],
        }),
      ],
      actorOptions: [
        { uuid: 'Actor.v', name: 'Vosk', img: '', isPlayerCharacter: true },
        { uuid: 'Actor.b', name: 'Bromm', img: '', isPlayerCharacter: true },
        { uuid: 'Actor.w', name: 'The Ashfall Wagon', img: '', isPlayerCharacter: false },
        // The unprojected actor, which carries no `isPlayerCharacter`.
        { uuid: 'Actor.u', name: 'Unprojected Ancient', img: '' },
      ],
    });
    root.querySelector('[data-manager-party-actor-trigger="p1"]').click();
    flushSync();

    // The candidate set is the GM-configured player-character types.
    assert.deepEqual(optionNames(root).sort(), ['Bromm', 'Vosk']);
    const metas = Array.from(root.querySelectorAll('.manager-travel-option-meta')).map((node) =>
      node.textContent.trim()
    );
    assert.ok(metas.includes(partyCopy('TravelActor.OptionTravelActorFor', { name: 'Scouts' })));
    assert.ok(metas.includes(partyCopy('TravelActor.OptionInParty', { name: 'Scouts' })));
  });

  it('shows the create-an-Actor state when the world holds no actors at all', async () => {
    const root = await mountBody({ actorOptions: [] });
    root.querySelector('[data-manager-party-actor-trigger="p1"]').click();
    flushSync();
    assert.ok(
      root
        .querySelector('.manager-travel-popover')
        .textContent.includes(rendered('FABRICATE.Admin.Manager.Travel.NoActorsInWorld'))
    );
  });

  it('still offers the CURRENT travel actor when its type is not a configured one', async () => {
    // A drop onto the tile is unfiltered.
    const root = await mountBody({
      party: makeParty({
        travelActorUuid: 'Actor.w',
        travelActor: { uuid: 'Actor.w', name: 'The Ashfall Wagon', img: '' },
      }),
      actorOptions: [
        { uuid: 'Actor.b', name: 'Bromm', img: '', isPlayerCharacter: true },
        { uuid: 'Actor.w', name: 'The Ashfall Wagon', img: '', isPlayerCharacter: false },
      ],
    });
    root.querySelector('[data-manager-party-actor-trigger="p1"]').click();
    flushSync();

    assert.deepEqual(optionNames(root).sort(), ['Bromm', 'The Ashfall Wagon']);
    // Marked AND counted: both are the reason it is offered at all.
    const current = Array.from(root.querySelectorAll('.manager-travel-option')).find(
      (option) => option.getAttribute('aria-selected') === 'true'
    );
    assert.match(current.textContent, /The Ashfall Wagon/);
    assert.ok(Boolean(current.querySelector('.manager-travel-option-marker')), 'carries a check');
    assert.equal(
      root.querySelector('[data-popover-filtered-count]').textContent.trim(),
      partyCopy('TravelActor.PickerCount', { matched: '2', total: '2' })
    );
  });

  it('does not offer an ineligible actor that is NOT the current travel actor', async () => {
    // The negative control for the test above. Without it.
    const root = await mountBody({
      party: makeParty({
        travelActorUuid: 'Actor.b',
        travelActor: { uuid: 'Actor.b', name: 'Bromm', img: '' },
      }),
      actorOptions: [
        { uuid: 'Actor.b', name: 'Bromm', img: '', isPlayerCharacter: true },
        { uuid: 'Actor.w', name: 'The Ashfall Wagon', img: '', isPlayerCharacter: false },
      ],
    });
    root.querySelector('[data-manager-party-actor-trigger="p1"]').click();
    flushSync();
    assert.deepEqual(optionNames(root), ['Bromm']);
    assert.equal(
      root.querySelector('[data-popover-filtered-count]').textContent.trim(),
      partyCopy('TravelActor.PickerCount', { matched: '1', total: '1' })
    );
  });

  it('names the actor-types setting when the world has actors but none are eligible', async () => {
    // The third empty reason, and the one the type filter created. Collapsing it into
    // "no actor matches your search" tells a GM staring at a world full of actors — with
    // an empty query — to search harder.
    const root = await mountBody({
      actorOptions: [
        { uuid: 'Actor.w', name: 'The Ashfall Wagon', img: '', isPlayerCharacter: false },
      ],
    });
    root.querySelector('[data-manager-party-actor-trigger="p1"]').click();
    flushSync();
    assert.equal(optionNames(root).length, 0);
    const popover = root.querySelector('.manager-travel-popover').textContent;
    for (const name of ['PickerNoEligibleActors', 'PickerNoEligibleActorsDetail']) {
      assert.ok(popover.includes(partyCopy(`TravelActor.${name}`)), name);
    }
  });

  it('marks the currently linked actor in the picker', async () => {
    const root = await mountBody({
      party: makeParty({
        travelActorUuid: 'Actor.v',
        travelActor: { uuid: 'Actor.v', name: 'Vosk', img: '' },
      }),
      actorOptions: [
        { uuid: 'Actor.v', name: 'Vosk', img: '', isPlayerCharacter: true },
        { uuid: 'Actor.w', name: 'Wagon', img: '', isPlayerCharacter: true },
      ],
    });
    root.querySelector('[data-manager-party-actor-trigger="p1"]').click();
    flushSync();
    const current = Array.from(root.querySelectorAll('.manager-travel-option')).find(
      (option) => option.getAttribute('aria-selected') === 'true'
    );
    assert.ok(Boolean(current), 'the linked actor is aria-selected');
    assert.match(current.textContent, /Vosk/);
    assert.ok(
      Boolean(current.querySelector('.manager-travel-option-marker')),
      'and carries a check'
    );
  });

  it('counts MATCHED of total in the picker header as the search narrows the list', async () => {
    const root = await mountBody({
      actorOptions: [
        { uuid: 'Actor.v', name: 'Vosk', img: '', isPlayerCharacter: true },
        { uuid: 'Actor.w', name: 'The Ashfall Wagon', img: '', isPlayerCharacter: true },
        { uuid: 'Actor.b', name: 'Bromm', img: '', isPlayerCharacter: true },
      ],
    });
    root.querySelector('[data-manager-party-actor-trigger="p1"]').click();
    flushSync();
    const pickerCount = (matched) => partyCopy('TravelActor.PickerCount', { matched, total: '3' });
    assert.equal(
      root.querySelector('[data-popover-header]').textContent.trim(),
      `${partyCopy('TravelActor.PickerEyebrow')} ${pickerCount('3')}`
    );
    const count = () => root.querySelector('[data-popover-filtered-count]').textContent.trim();
    assert.equal(count(), pickerCount('3'));

    const search = root.querySelector('.manager-travel-picker-inline input');
    search.value = 'wagon';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();

    // The search term lives in `SearchablePopover`'s own state.
    assert.deepEqual(optionNames(root), ['The Ashfall Wagon']);
    assert.equal(count(), pickerCount('1'));
  });

  it('dismisses the inline picker on Escape from its search field', async () => {
    const root = await mountBody({
      actorOptions: [{ uuid: 'Actor.w', name: 'Wagon', img: '', isPlayerCharacter: true }],
    });
    root.querySelector('[data-manager-party-actor-trigger="p1"]').click();
    flushSync();
    assert.ok(Boolean(root.querySelector('.manager-travel-popover')), 'the picker is open');

    root
      .querySelector('.manager-travel-picker-inline input')
      .dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flushSync();

    // CHARACTERIZATION, and deliberately so: the popover's own Escape handler is on the
    // portaled dialog, which this field — a sibling of the trigger, in a different subtree
    // from the portaled panel — never reaches. Dismissal comes instead from
    // `dismissOnOutsideClick.js`, a DOCUMENT-level capture-phase keydown the picker root registers
    // in every mode, which makes "Escape dismissal is inherited" true; this test makes it visible.
    assert.ok(!root.querySelector('.manager-travel-popover'), 'Escape dismissed the picker');
  });

  it('returns focus to the trigger when a picker closes, in BOTH trigger modes', async () => {
    let root = await mountBody({
      actorOptions: [{ uuid: 'Actor.w', name: 'Wagon', img: '', isPlayerCharacter: true }],
    });
    root.querySelector('[data-manager-party-actor-trigger="p1"]').click();
    flushSync();
    // The inline mode UNMOUNTS its trigger while open.
    assert.ok(!root.querySelector('[data-manager-party-actor-trigger="p1"]'), 'trigger unmounted');

    root.querySelector('.manager-travel-picker-inline-close').click();
    flushSync();
    await tick();
    await tick();
    assert.ok(
      document.activeElement === root.querySelector('[data-manager-party-actor-trigger="p1"]'),
      'the remounted trigger takes focus back'
    );
    harness.remount();

    // The default mode, whose trigger stays mounted throughout.
    root = await mountBody({ systemRealms: [{ id: 'r1', name: 'Northreach', enabled: true }] });
    const trigger = root.querySelector('.manager-travel-parties-override-trigger');
    trigger.click();
    flushSync();
    root
      .querySelector('.manager-travel-popover')
      .dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flushSync();
    await tick();
    await tick();
    assert.ok(document.activeElement === trigger, 'the shipped mode still restores focus');
  });

  it('sets the travel actor from the picker', async () => {
    const set = [];
    const root = await mountBody({
      actorOptions: [{ uuid: 'Actor.w', name: 'Wagon', img: '', isPlayerCharacter: true }],
      onSetTravelActor: (id, uuid) => set.push([id, uuid]),
    });
    root.querySelector('[data-manager-party-actor-trigger="p1"]').click();
    flushSync();
    root.querySelector('.manager-travel-option').click();
    flushSync();
    assert.deepEqual(set, [['p1', 'Actor.w']]);
  });

  it('gives the realm-override picker the SAME compact presentation as the actor picker', async () => {
    // The two pickers sit stacked in one 210px column.
    const root = await mountBody({
      systemRealms: [
        { id: 'r1', name: 'Northreach', enabled: true },
        { id: 'r2', name: 'Ashen March', enabled: true },
      ],
    });
    root.querySelector('.manager-travel-parties-override-trigger').click();
    flushSync();

    const popover = root.querySelector('.manager-travel-popover');
    assert.ok(popover.classList.contains('is-compact-option-rows'), 'compact mode is on');
    assert.equal(
      popover.querySelector('[data-popover-header]').textContent.trim(),
      // Auto + two realms.
      ['OverrideEyebrow', 'OverrideCount']
        .map((name) =>
          rendered(`FABRICATE.Admin.Manager.Travel.Parties.${name}`, { matched: '3', total: '3' })
        )
        .join(' ')
    );
    assert.ok(
      Boolean(popover.querySelector('.manager-travel-popover-search.is-compact')),
      'the compact search row renders'
    );

    // ORDER, which no `:has()`-based frame selector can assert.
    const children = Array.from(popover.children);
    const headerIndex = children.findIndex((node) => node.hasAttribute('data-popover-header'));
    const searchIndex = children.findIndex((node) =>
      node.classList.contains('manager-travel-popover-search')
    );
    assert.ok(headerIndex >= 0 && searchIndex >= 0, 'both are direct children of the popover');
    assert.ok(headerIndex < searchIndex, 'the header precedes the search field');
  });

  it('keeps the trigger MOUNTED while the realm-override picker is open', async () => {
    // The one half of the actor picker's presentation the realm picker deliberately does
    // NOT adopt. `inlineSearchTrigger` unmounts its trigger while open, which is right for
    // a button labelled "Change actor" and wrong for a trigger whose whole job is to
    // display the current override: erasing it forces the GM to close the picker to
    // re-read what they are changing.
    const root = await mountBody({
      systemRealms: [{ id: 'r1', name: 'Northreach', enabled: true }],
    });
    root.querySelector('.manager-travel-parties-override-trigger').click();
    flushSync();
    assert.ok(
      Boolean(root.querySelector('.manager-travel-parties-override-trigger')),
      'the value-bearing trigger survives opening'
    );
    assert.ok(root.querySelector('.manager-travel-picker-inline') === null, 'and is not inlined');
  });

  it('renders the realm-override control in the card RIGHT COLUMN, not the inspector', async () => {
    const root = await mountBody({
      systemRealms: [{ id: 'r1', name: 'Northreach', enabled: true }],
    });
    const column = root.querySelector('.manager-party-travel-col');
    assert.ok(
      Boolean(column.querySelector('.manager-travel-parties-override-trigger')),
      "ui-world-scope/spec.md's GM Travel Route layout split pins every editing control to the centre column"
    );
    assert.ok(
      Boolean(column.querySelector('.manager-party-actor-panel')),
      'beneath the travel-actor panel it shares the column with'
    );
  });

  it('explains the unavailable override instead of showing an icon-only lock', async () => {
    const hint = 'Enable Travel & Realms in Gathering settings to set a current-realm override.';
    const root = await mountBody({
      realmOverridesAvailable: false,
      realmOverridesUnavailableHint: hint,
    });
    const lock = root.querySelector(
      '.manager-party-travel-col [data-party-realm-override-unavailable]'
    );
    assert.ok(Boolean(lock), 'the View Lab selector still matches, in its new home');
    assert.deepEqual(
      [...lock.children].map((piece) => piece.textContent.trim()),
      [partyCopy('Override.Eyebrow'), hint]
    );
  });

  it('renders the card-scoped validation errors and associates them with their controls', async () => {
    const root = await mountBody({
      party: makeParty({ memberCards: [member()], memberActorUuids: ['Actor.a'], memberCount: 1 }),
      memberError: 'This actor already belongs to another enabled party.',
      travelActorError: 'This travel actor is already used by another enabled party.',
    });

    const memberMessage = root.querySelector('#party-member-error-p1');
    assert.ok(Boolean(memberMessage), 'the duplicate-member error sits under the member list');
    assert.equal(
      root.querySelector('[data-manager-party-add-open="p1"]').getAttribute('aria-describedby'),
      'party-member-error-p1'
    );
    assert.equal(
      root.querySelector('[data-manager-party-member-rows]').getAttribute('aria-describedby'),
      'party-member-error-p1'
    );

    assert.ok(Boolean(root.querySelector('#party-travel-actor-error-p1')));
    assert.equal(
      root.querySelector('[data-manager-party-travel-actor="p1"]').getAttribute('aria-describedby'),
      'party-travel-actor-error-p1'
    );
    harness.remount();

    // The state a REJECTED ADD actually leaves on a zero-member party.
    const zeroMembers = await mountBody({
      actorOptions: actors,
      memberError: 'This actor already belongs to another enabled party.',
    });
    zeroMembers.querySelector('[data-manager-party-add-open="p1"]').click();
    flushSync();
    assert.ok(!zeroMembers.querySelector('[data-manager-party-member-rows]'), 'no member list');
    assert.ok(!zeroMembers.querySelector('[data-manager-party-add-open="p1"]'), 'no add button');
    assert.ok(Boolean(zeroMembers.querySelector('#party-member-error-p1')), 'the message is shown');
    assert.equal(
      zeroMembers.querySelector('[data-manager-party-add]').getAttribute('aria-describedby'),
      'party-member-error-p1',
      'so the open panel — the only control left — is what describes it'
    );
  });

  it('disables every card control while the store is saving', async () => {
    const root = await mountBody({
      party: makeParty({ memberCards: [member()], memberActorUuids: ['Actor.a'], memberCount: 1 }),
      saving: true,
    });
    for (const selector of [
      '.manager-party-name-input',
      '[data-manager-party-enable="p1"]',
      '[data-manager-party-delete="p1"]',
      '.manager-party-member-move',
      '.manager-party-member-remove',
      '[data-manager-party-add-open="p1"]',
      '[data-manager-party-travel-actor="p1"]',
      '[data-manager-party-actor-trigger="p1"]',
    ]) {
      const control = root.querySelector(selector);
      assert.ok(Boolean(control), `${selector} is rendered`);
      assert.ok(control.hasAttribute('disabled'), `${selector} is disabled while saving`);
    }
  });

  it('force-closes an open drawer and picker when the pane bumps its close token', async () => {
    const root = await mountBody({
      party: makeParty({ memberCards: [member()], memberActorUuids: ['Actor.a'], memberCount: 1 }),
      parties: [makeParty({ id: 'p1' }), makeParty({ id: 'p2', name: 'Scouts' })],
      actorOptions: [{ uuid: 'Actor.w', name: 'Wagon', img: '', isPlayerCharacter: true }],
      closeToken: 0,
    });
    root.querySelector('.manager-party-member-move').click();
    flushSync();
    root.querySelector('[data-manager-party-actor-trigger="p1"]').click();
    flushSync();
    root.querySelector('[data-manager-party-add-open="p1"]').click();
    flushSync();
    assert.ok(Boolean(root.querySelector('[data-manager-party-add]')), 'add panel opened');

    await harness.setProps({ closeToken: 1 });
    assert.ok(!root.querySelector('[data-manager-party-move-drawer]'), 'drawer closed');
    assert.ok(!root.querySelector('.manager-travel-popover'), 'picker closed');
    // The third thing the token force-closes. It is a SEPARATE piece of card state from
    // the other two, so leaving it open would outlive the card the page change unmounts.
    assert.ok(!root.querySelector('[data-manager-party-add]'), 'add panel closed');
    assert.ok(Boolean(root.querySelector('[data-manager-party-add-open="p1"]')), 'trigger back');
  });
});
