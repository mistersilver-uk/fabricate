<!-- Svelte 5 runes mode -->
<!--
  The Sessions screen's Character sessions table: every player character's sessions to spend in
  this system, searchable and paged, with a stepper and an undo per row and "+1" for the rows the
  search shows. Changes are a draft of deltas the table's own Discard and Save act on, a changed
  row takes `DataTable`'s info tone, and a failed Save keeps its rows unsaved in the danger tone
  under a danger Notice above the table that names them and offers the Retry. Under No limit the
  rows stay readable, searchable and paged; only the controls that change a count are off.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `route` | the `iterativeRouteModel` instance | — | `supplyRows`, the browse state, the Save state and the handlers |
  | `limited` | boolean | `false` | `false` under No limit: every control that changes a count is off |
  | `editable` | boolean | `false` | the mode lets the GM grant and no Save is in flight or awaiting its Retry |
  | `note` | string | `''` | the mode's sentence after the table's hint |
  | `text` | the shell's localizer | — | `(key, fallback)` |
-->
<script>
  import Avatar from '../../../components/Avatar.svelte';
  import Button from '../../../components/Button.svelte';
  import DataTable from '../../../components/DataTable.svelte';
  import { withRowData } from '../../../util/dataTableCells.js';
  import IconButton from '../../../components/IconButton.svelte';
  import Notice from '../../../components/Notice.svelte';
  import SearchField from '../../../components/SearchField.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { paginateRows } from '../../../../model/browserPagination.js';
  import { formatList } from '../../../util/foundryBridge.js';
  import { journalRunReasonMessage } from '../../../../presenters/journalRunReasons.js';
  import { interpolate } from '../checks/checksCopy.js';

  import { searchSessionRows } from './iterativeSessionsModel.js';

  let {
    route,
    limited = false,
    editable = false,
    note = '',
    text = (_key, fallback) => fallback,
  } = $props();

  const say = (key, fallback, values = {}) => interpolate(text(key, fallback), values);
  const browse = $derived(route.sessionsBrowse);
  const all = $derived(route.supplyRows);
  const searching = $derived(String(browse.searchTerm ?? '').trim() !== '');
  const shown = $derived(searchSessionRows(all, browse.searchTerm));
  // The caption: "{shown} of {total} characters", or "{shown} of 1 character" for a one-row roster.
  // `shown` is every search match across all pages and `total` the whole roster, so an empty roster
  // reads "0 of 0 characters". DataTable's pager takes `shown` through its `total` prop.
  const tableCount = $derived(
    all.length === 1
      ? say('FABRICATE.Admin.Manager.Iterative.Sessions.TableCountOne', '{shown} of 1 character', {
          shown: shown.length,
        })
      : say(
          'FABRICATE.Admin.Manager.Iterative.Sessions.TableCount',
          '{shown} of {total} characters',
          {
            shown: shown.length,
            total: all.length,
          }
        )
  );
  const paged = $derived(
    paginateRows(shown, { pageSize: browse.perPage, pageIndex: browse.page }, browse.perPage)
  );
  const page = $derived(paged.pageIndex);
  const pageRows = $derived(paged.rows);
  const dirtyCount = $derived(route.sessionsDirtyCount);
  const save = $derived(route.sessionsSave);
  const saving = $derived(save.status === 'saving');
  const live = $derived(limited && editable);

  const columns = $derived([
    {
      key: 'character',
      label: say('FABRICATE.Admin.Manager.Iterative.Sessions.ColumnCharacter', 'Character'),
      rowHeader: true,
    },
    {
      key: 'sessions',
      label: say('FABRICATE.Admin.Manager.Iterative.Sessions.ColumnSessions', 'Sessions'),
      align: 'center',
      width: '128px',
    },
    {
      key: 'undo',
      label: '',
      ariaLabel: say('FABRICATE.Admin.Manager.Iterative.Sessions.ColumnUndo', 'Undo'),
      width: '44px',
    },
  ]);

  const emptyKind = $derived(all.length === 0 ? 'roster' : shown.length === 0 ? 'search' : '');
  const empty = $derived({
    icon: emptyKind === 'roster' ? 'fas fa-users' : '',
    title:
      emptyKind === 'roster'
        ? say(
            'FABRICATE.Admin.Manager.Iterative.Sessions.EmptyRoster',
            'No player characters in this world.'
          )
        : say(
            'FABRICATE.Admin.Manager.Iterative.Sessions.EmptySearch',
            'No characters match that search.'
          ),
  });

  const hint = $derived(
    [
      say(
        'FABRICATE.Admin.Manager.Iterative.Sessions.TableHint',
        'Saved on each character, not in the system.'
      ),
      note,
    ]
      .filter(Boolean)
      .join(' ')
  );

  /** The failed Save's title, naming its characters when the roster still holds them. */
  function failureTitle(failedIds) {
    const count = failedIds.length;
    const names = failedIds
      .map((actorId) => all.find((row) => row.actorId === actorId)?.name)
      .filter(Boolean);
    if (names.length === 1 && count === 1) {
      return say(
        'FABRICATE.Admin.Manager.Iterative.Sessions.FailedNamedOne',
        '{name}’s sessions weren’t saved.',
        { name: names[0] }
      );
    }
    if (names.length === count && count > 1) {
      return say(
        'FABRICATE.Admin.Manager.Iterative.Sessions.FailedNamed',
        '{count} characters’ sessions weren’t saved: {names}.',
        { count, names: formatList(names) }
      );
    }
    return count === 1
      ? say(
          'FABRICATE.Admin.Manager.Iterative.Sessions.FailedOne',
          '1 character’s sessions weren’t saved.'
        )
      : say(
          'FABRICATE.Admin.Manager.Iterative.Sessions.Failed',
          '{count} characters’ sessions weren’t saved.',
          { count }
        );
  }

  const failure = $derived.by(() => {
    if (save.status !== 'failed') return null;
    return {
      title: failureTitle(save.failedIds),
      detail:
        journalRunReasonMessage(save.reason, (key) => text(key, '')) ||
        say('FABRICATE.Admin.Manager.Iterative.Sessions.FailedReason', 'The change was refused.'),
    };
  });

  const undoLabel = (row) =>
    row.dirty
      ? say(
          'FABRICATE.Admin.Manager.Iterative.Sessions.Undo',
          'Undo change to {name} (back to {count})',
          { name: row.name, count: row.effective }
        )
      : say('FABRICATE.Admin.Manager.Iterative.Sessions.NoUndo', 'No change to undo for {name}', {
          name: row.name,
        });
</script>

{#snippet search()}
  <span class="manager-iterative-sessions-tools">
    <SearchField
      value={browse.searchTerm}
      density="inline"
      class="manager-iterative-sessions-search"
      onChange={(next) => route.searchSessions(next)}
      placeholder={say(
        'FABRICATE.Admin.Manager.Iterative.Sessions.SearchPlaceholder',
        'Search characters or players…'
      )}
      ariaLabel={say('FABRICATE.Admin.Manager.Iterative.Sessions.SearchLabel', 'Search characters')}
      inputProps={{ 'data-iterative-supply-search': '' }}
    />
    <Button
      size="30"
      class="manager-iterative-sessions-action"
      disabled={!live || shown.length === 0}
      data-iterative-supply-add-all
      data-count={shown.length}
      onclick={() => route.addSessionToEach(shown.map((row) => row.actorId))}
      >{searching
        ? say('FABRICATE.Admin.Manager.Iterative.Sessions.AddShown', '+1 to these {count}', {
            count: shown.length,
          })
        : say('FABRICATE.Admin.Manager.Iterative.Sessions.AddAll', '+1 to everyone')}</Button
    >
    <span class="manager-iterative-sessions-dirty" data-iterative-supply-dirty={dirtyCount}
      >{dirtyCount > 0
        ? say('FABRICATE.Admin.Manager.Iterative.Sessions.Unsaved', '{count} unsaved', {
            count: dirtyCount,
          })
        : say('FABRICATE.Admin.Manager.Iterative.Sessions.NoChanges', 'No changes')}</span
    >
    <Button
      size="30"
      class="manager-iterative-sessions-action"
      disabled={dirtyCount === 0 || saving}
      data-iterative-supply-discard
      onclick={() => route.discardSessions()}
      >{say('FABRICATE.Admin.Manager.Iterative.Sessions.Discard', 'Discard')}</Button
    >
    <Button
      role="primary"
      size="30"
      icon="fas fa-check"
      class="manager-iterative-sessions-action"
      busy={saving}
      disabled={!saving && (dirtyCount === 0 || !editable)}
      data-iterative-supply-save
      onclick={() => route.saveSessions()}
      >{saving
        ? say('FABRICATE.Admin.Manager.Iterative.Sessions.Saving', 'Saving…')
        : say('FABRICATE.Admin.Manager.Iterative.Sessions.Save', 'Save')}</Button
    >
  </span>
{/snippet}

{#snippet cell(row, column)}
  {#if column.key === 'character'}
    <span class="manager-iterative-sessions-character">
      <Avatar art={row.img} name={row.name} alt="" size={28} />
      <span class="manager-iterative-sessions-who">
        <span class="manager-iterative-sessions-name">{row.name}</span>
        {#if row.playerName}<span class="manager-iterative-sessions-player"
            >{say('FABRICATE.Admin.Manager.Iterative.Sessions.PlayedBy', 'played by {player}', {
              player: row.playerName,
            })}</span
          >{/if}
      </span>
    </span>
  {:else if column.key === 'sessions'}
    <Stepper
      value={row.count}
      min={0}
      size="26"
      disabled={!live}
      ariaLabel={say(
        'FABRICATE.Admin.Manager.Iterative.Sessions.CountLabel',
        'Sessions for {name}',
        {
          name: row.name,
        }
      )}
      decrementLabel={say(
        'FABRICATE.Admin.Manager.Iterative.Sessions.CountDown',
        'One fewer session for {name}',
        { name: row.name }
      )}
      incrementLabel={say(
        'FABRICATE.Admin.Manager.Iterative.Sessions.CountUp',
        'One more session for {name}',
        { name: row.name }
      )}
      inputProps={{ 'data-iterative-supply-count': row.actorId }}
      onChange={(count) => route.setSessionCount(row, count)}
    />
  {:else}
    <IconButton
      icon="fas fa-rotate-left"
      size="24"
      role="ghost"
      disabled={!live || !row.dirty}
      ariaLabel={undoLabel(row)}
      data-iterative-supply-undo={row.actorId}
      onclick={() => route.undoSession(row.actorId)}
    />
  {/if}
{/snippet}

{#if failure}
  <Notice
    tone="danger"
    assertive
    title={failure.title}
    detail={failure.detail}
    action={save.retry
      ? {
          label: say('FABRICATE.Admin.Manager.Iterative.Sessions.Retry', 'Retry'),
          onClick: () => route.retrySessions(),
        }
      : null}
    data-iterative-supply-failed={save.reason}
  />
{/if}

<DataTable
  class="manager-iterative-sessions-table"
  data-iterative-supply-table=""
  data-iterative-supply-empty={emptyKind || undefined}
  heading={say('FABRICATE.Admin.Manager.Iterative.Sessions.TableHeading', 'Character sessions')}
  count={tableCount}
  total={shown.length}
  {hint}
  {columns}
  rows={withRowData(pageRows, (row) => ({
    'data-iterative-supply-row': row.actorId,
    'data-dirty': row.dirty ? '' : undefined,
  }))}
  rowKey={(row) => row.actorId}
  search={all.length > 0 ? search : undefined}
  {cell}
  {empty}
  rowTone={(row) => (save.failedIds.includes(row.actorId) ? 'danger' : row.dirty ? 'info' : '')}
  {page}
  perPage={browse.perPage}
  perPageOptions={[6, 12, 24]}
  onPageChange={(next) => route.pageSessions(next)}
  onPerPageChange={(next) => route.perPageSessions(next)}
/>

<style>
  /* One row, never wrapped inside: the buttons keep their size and the search gives way, down to a
     floor. When even the floor does not fit beside the heading, the table's caption moves this whole
     group to its own line, so Save is never left alone on a second row. */
  .manager-iterative-sessions-tools {
    display: flex;
    flex-wrap: nowrap;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .manager-iterative-sessions-tools > :global(.manager-iterative-sessions-search) {
    flex: 1 1 240px;
    min-width: 160px;
  }

  .manager-iterative-sessions-tools > :global(.manager-iterative-sessions-action) {
    flex: none;
    white-space: nowrap;
  }

  .manager-iterative-sessions-dirty {
    min-width: 70px;
    color: var(--fab-text-subtle);
    font-size: 0.66rem;
    text-align: right;
    white-space: nowrap;
  }

  .manager-iterative-sessions-dirty:not([data-iterative-supply-dirty='0']) {
    color: var(--fab-info-text);
  }

  .manager-iterative-sessions-character {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-sessions-who {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .manager-iterative-sessions-name,
  .manager-iterative-sessions-player {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .manager-iterative-sessions-name {
    color: var(--fab-text);
    font-weight: 600;
  }

  .manager-iterative-sessions-player {
    color: var(--fab-text-muted);
    font-size: 0.66rem;
  }
</style>
