<!-- Svelte 5 runes mode -->
<!--
  The in-flow "add a member" panel on a World > Parties card.

  Deliberately NOT a `SearchablePopover`: the prototype's panel is a block in the
  member column that grows the card, and a portaled popover cannot express that.

  It keeps Fabricate's three distinct empty reasons, which are separate on
  purpose and which the prototype collapses into one (wrong) sentence:
    1. no player-character actors are configured at all — names the module setting;
    2. every configured character is already a member of this party;
    3. the search matches none of the remaining candidates.

  Reason 1 renders through `EmptyState`'s title and body: naming the
  setting is a second sentence of prose, not a continuation of the heading, so it lives
  in the `hint` slot rather than being fused into the title. Reasons 2 and 3 are each
  already complete in one short sentence and pass no `hint` at all.

  Membership comes from the projected `isPlayerCharacter` flag the manager app
  computes from the GM-configured actor types, tested STRICTLY (`=== true`): a
  `!== false` test would admit every NPC in a world whose projection ever regressed.
  Only ONE fixture shape can tell the two predicates apart — an actor carrying no
  `isPlayerCharacter` KEY, which `=== true` rejects and `!== false` admits — so the
  candidate-annotation test in `tests/components/party-expanded-body.test.js` keeps an
  unprojected actor in its actor list for exactly that purpose. Every
  `isPlayerCharacter: false` fixture is excluded by both and guards nothing.

  The panel is a `Well` on the accent tone, because it sits inside a party card and a card never
  holds a card; each candidate is a dense selectable `ListRow`, the portrait or a person glyph
  in its mark, the party note under the name and a plus at the trailing edge.

  Choosing a candidate who already belongs to another party is the MOVE path — the
  store confirms and moves rather than adding a second membership, because an actor
  may be associated with at most one enabled party.
-->
<script>
  import EmptyState from '../../components/EmptyState.svelte';
  import ListRow from '../../components/ListRow.svelte';
  import Well from '../../components/Well.svelte';
  import { localize } from '../../util/foundryBridge.js';

  let {
    partyName = '',
    actorOptions = [],
    memberUuids = [],
    otherPartyNameByUuid = {},
    saving = false,
    // The id of the card's duplicate-member error, when one is live. It lands on this
    // panel's `role="group"` root because THIS panel is what a rejected add leaves on
    // screen: the card's other two anchors — the member `<ul>` and the closed-panel add
    // button — are each absent in exactly that state on a zero-member party, which would
    // orphan the message the add attempt produced.
    describedById = '',
    onAdd = () => {},
    onClose = () => {},
  } = $props();

  let query = $state('');

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  const memberSet = $derived(new Set(memberUuids));
  const playerCharacters = $derived(
    actorOptions.filter((actor) => actor.isPlayerCharacter === true)
  );
  const available = $derived(playerCharacters.filter((actor) => !memberSet.has(actor.uuid)));
  const normalizedQuery = $derived(query.trim().toLowerCase());
  const candidates = $derived(
    normalizedQuery
      ? available.filter((actor) =>
          String(actor.name || '')
            .toLowerCase()
            .includes(normalizedQuery)
        )
      : available
  );

  // THREE reasons, in precedence order. Which one shows is the whole point.
  const emptyReason = $derived.by(() => {
    if (candidates.length > 0) return '';
    if (playerCharacters.length === 0)
      return text(
        'FABRICATE.Admin.Manager.World.Parties.Members.NoActorsConfigured',
        'No player-character actors are available to add.'
      );
    if (available.length === 0)
      return text(
        'FABRICATE.Admin.Manager.World.Parties.Members.AllAlreadyMembers',
        'Every character is already in this party.'
      );
    return text(
      'FABRICATE.Admin.Manager.World.Parties.Members.NoAddMatches',
      'No characters match your search.'
    );
  });

  // The explanation, rendered as `EmptyState`'s BODY beneath the title rather than fused
  // into it: only the "no actors configured" reason names a setting to
  // change, which is prose, not a heading. The other two reasons are already complete in
  // one short sentence and must not gain a second.
  const emptyDetail = $derived(
    candidates.length === 0 && playerCharacters.length === 0
      ? text(
          'FABRICATE.Admin.Manager.World.Parties.Members.NoActorsConfiguredHint',
          'Fabricate counts the actor types listed under Player Character Actor Types in its module settings — add yours there if a character is missing.'
        )
      : ''
  );

  const emptyReasonKind = $derived.by(() => {
    if (candidates.length > 0) return '';
    if (playerCharacters.length === 0) return 'no-actors-configured';
    if (available.length === 0) return 'all-already-members';
    return 'no-search-match';
  });

  function candidateMeta(actor) {
    const otherParty = otherPartyNameByUuid[actor.uuid];
    if (otherParty) {
      return text(
        'FABRICATE.Admin.Manager.World.Parties.Members.CandidateInParty',
        'In {name} — adding moves them'
      ).replace('{name}', otherParty);
    }
    return text('FABRICATE.Admin.Manager.World.Parties.Members.CandidateUnassigned', 'In no party');
  }
</script>

<Well
  tone="accent"
  data-manager-party-add
  role="group"
  aria-label={text(
    'FABRICATE.Admin.Manager.World.Parties.Members.AddPanelLabel',
    'Add a member to {name}'
  ).replace('{name}', partyName)}
  aria-describedby={describedById || undefined}
>
  <div class="manager-party-add-search">
    <i class="fas fa-magnifying-glass" aria-hidden="true"></i>
    <input
      class="manager-party-add-query"
      type="search"
      bind:value={query}
      placeholder={text(
        'FABRICATE.Admin.Manager.World.Parties.Members.AddSearchPlaceholder',
        'Search characters'
      )}
      aria-label={text(
        'FABRICATE.Admin.Manager.World.Parties.Members.AddSearchLabel',
        'Search characters to add'
      )}
    />
    <button type="button" class="manager-party-add-done" onclick={() => onClose()}>
      {text('FABRICATE.Admin.Manager.World.Parties.Members.AddDone', 'Done')}
    </button>
  </div>

  <div class="manager-party-add-list">
    {#each candidates as actor (actor.uuid)}
      {#snippet meta()}{candidateMeta(actor)}{/snippet}
      {#snippet trailing()}<i class="fas fa-plus manager-party-add-plus" aria-hidden="true"
        ></i>{/snippet}
      <ListRow
        name={actor.name}
        art={actor.img || ''}
        icon="fas fa-user"
        truncateName
        disabled={saving}
        onOpen={() => onAdd(actor.uuid)}
        openProps={{ 'data-manager-party-candidate': actor.uuid }}
        {meta}
        {trailing}
      />
    {/each}
    {#if emptyReason}
      <EmptyState
        compact
        title={emptyReason}
        hint={emptyDetail || undefined}
        data-manager-party-add-empty={emptyReasonKind || true}
      />
    {/if}
  </div>
</Well>

<style>
  .manager-party-add-search {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    height: 30px;
    margin-bottom: var(--fab-space-2);
    padding: 0 var(--fab-space-3);
    border: 1px solid var(--fab-border);
    border-radius: 7px;
    background: var(--fab-bg-0);
  }

  .manager-party-add-search > i {
    color: var(--fab-text-subtle);
    font-size: 10px;
  }

  /* `align-self: stretch` with `height: auto` pins the input to the 30px ROW. Foundry
     core gives every input `height: var(--input-height)` (~32px), which overflows the
     row top and bottom — invisible until focus, when the ring is drawn around the
     overflowing box rather than around the field a GM can see. */
  input.manager-party-add-query {
    flex: 1;
    align-self: stretch;
    min-width: 0;
    min-height: 0;
    height: auto;
    padding: 0;
    border: none;
    color: var(--fab-text);
    background: transparent;
    font-family: var(--font-body, var(--font-primary, sans-serif));
    font-size: 11.5px;
    font-weight: 500;
  }

  .manager-party-add-done {
    flex: 0 0 auto;
    padding: 0;
    border: 0;
    color: var(--fab-text-subtle);
    background: none;
    font-family: var(--font-body, var(--font-primary, sans-serif));
    font-size: 10px;
    font-weight: 600;
  }

  .manager-party-add-list {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
    max-height: 190px;
    overflow: auto;
  }

  .manager-party-add-plus {
    color: var(--fab-text-subtle);
    font-size: 9px;
  }
</style>
