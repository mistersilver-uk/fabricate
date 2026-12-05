<!-- Svelte 5 runes mode -->
<!--
  One iterative result set's "Result macros" block (issue 3020): a script-macro drop zone per
  component result and choice-group member, drawn below the set's items while Property macros is on.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `group` | the result set as drafted | — | its `results` name the rows |
  | `componentOptions` | the system's components | `[]` | names each row's item |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Callbacks:
  - `onChange(nextGroup)` — the set with one result's `propertyMacroUuid` linked, or `null` once unlinked.

  Invariants:
  - Each row shows the linked Macro's current name (`watchMacroName`), so a rename updates it while the
    link stays the uuid.
  - A drop links only a script macro (`evaluateMacroDrop`); a refusal writes nothing and states why
    in the row's live region. A drop resolved after its row is gone, or after unmount, writes nothing.
  - Every write spreads the set, so its id, role and Produced when lines survive — pinned by
    `tests/components/iterative-result-macros-mounted.test.js`.
-->
<script>
  import { onDestroy } from 'svelte';

  import ItemDropZone from '../../../../components/ItemDropZone.svelte';
  import Kicker from '../../../../components/Kicker.svelte';
  import { fill } from '../../../../../../utils/fillPlaceholders.js';
  import {
    MACRO_DROP_REJECTED_NOT_SCRIPT,
    evaluateMacroDrop,
    watchMacroName,
  } from '../../../../../model/macroReference.js';
  import { resolveDropUuid } from '../../../../util/dropUtils.js';
  import FaultLine from '../../iterative/FaultLine.svelte';
  import { macroRows, withMacro } from './resultMacroRows.js';

  let {
    group,
    componentOptions = [],
    text = (_key, fallback) => fallback,
    onChange = () => {},
  } = $props();

  const rows = $derived(macroRows(group, componentOptions));
  // A string, so an edit that keeps the same links does not refetch every name.
  const uuidKey = $derived([...new Set(rows.map((row) => row.uuid).filter(Boolean))].join('\n'));

  let resolved = $state({});
  let faults = $state({});
  let destroyed = false;
  onDestroy(() => {
    destroyed = true;
  });

  $effect(() => {
    const cancels = (uuidKey ? uuidKey.split('\n') : []).map((uuid) =>
      watchMacroName(uuid, (answer) => {
        resolved[uuid] = answer;
      })
    );
    return () => cancels.forEach((cancel) => cancel());
  });

  function itemOf(row) {
    const name =
      row.name ||
      (row.missingComponent
        ? text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros.MissingComponent',
            'a missing component'
          )
        : text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros.Unnamed',
            'an unnamed result'
          ));
    return row.repeat
      ? fill(
          text('FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros.Repeat', '{item} ({row})'),
          { item: name, row: row.number }
        )
      : name;
  }

  const missing = (row) => Boolean(row.uuid) && resolved[row.uuid]?.missing === true;

  /** A missing macro is named as missing, never by its raw uuid, which draws on its own line. */
  const macroName = (row) =>
    missing(row)
      ? text('FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros.MissingName', 'Missing macro')
      : (resolved[row.uuid]?.name ?? '');

  function subline(row) {
    if (!row.uuid) return '';
    return missing(row)
      ? fill(
          text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros.Missing',
            'This macro no longer resolves, so {item} is made unchanged.'
          ),
          {
            item: itemOf(row),
          }
        )
      : fill(
          text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros.Linked',
            'Runs on {item}, with this step’s final counter values.'
          ),
          {
            item: itemOf(row),
          }
        );
  }

  function refusal(reason) {
    return reason === MACRO_DROP_REJECTED_NOT_SCRIPT
      ? text(
          'FABRICATE.Admin.Manager.Essence.Macro.NotScript',
          'That macro is not a script macro, so Fabricate cannot run it. Change its type to Script and drop it again.'
        )
      : text(
          'FABRICATE.Admin.Manager.Essence.Macro.Unresolved',
          'That macro could not be found. Drop a macro from this world or an installed compendium.'
        );
  }

  // The row as the set reads now: the same key, else the same id at its new place.
  function current(row) {
    if (destroyed) return undefined;
    return (
      rows.find((now) => now.key === row.key) ?? rows.find((now) => row.id && now.id === row.id)
    );
  }

  async function drop(row, data) {
    faults[row.key] = '';
    const result = await evaluateMacroDrop(resolveDropUuid(data));
    const now = current(row);
    if (!now) return;
    if (!result.accepted) {
      faults[now.key] = refusal(result.reason);
      return;
    }
    resolved[result.uuid] = { name: result.name, missing: false };
    onChange(withMacro(group, now.path, result.uuid));
  }
</script>

<div class="manager-iterative-result-macros" data-iterative-result-macros="">
  <div class="manager-iterative-result-macros-head">
    <Kicker
      >{text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros.Title',
        'Result macros'
      )}</Kicker
    >
    <p class="manager-muted">
      {text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros.Note',
        'Optional. A script macro changes the item a result makes, using this step’s final counter values.'
      )}
    </p>
  </div>
  {#if rows.length === 0}
    <p class="manager-muted" data-iterative-result-macros-empty="">
      {text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros.Empty',
        'Add a component result to give it a macro.'
      )}
    </p>
  {/if}
  {#each rows as row (row.key)}
    <div class="manager-iterative-result-macro-row">
      <ItemDropZone
        value={row.uuid ? { uuid: row.uuid, name: macroName(row) } : null}
        kind="iterative-result-macro"
        documentType="Macro"
        state={missing(row) ? 'missing' : undefined}
        hookAttrs={{ root: row.id ? { 'data-iterative-result-macro': row.id } : {} }}
        title={fill(
          text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros.DropTitle',
            'Drop a script macro for {item}'
          ),
          {
            item: itemOf(row),
          }
        )}
        hint={missing(row)
          ? text(
              'FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros.MissingHint',
              'Drop a script macro here to relink it, or unlink it.'
            )
          : row.uuid
            ? text(
                'FABRICATE.Admin.Manager.Essence.Macro.ReplaceHint',
                'Drop another Macro here to replace the linked script.'
              )
            : text(
                'FABRICATE.Admin.Manager.Essence.Macro.EmptyHint',
                'Drop a script Macro from this world or an installed compendium.'
              )}
        subline={subline(row)}
        unlinkLabel={fill(
          text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros.Unlink',
            'Unlink macro from {item}'
          ),
          { item: itemOf(row) }
        )}
        unlinkDataAttr="data-iterative-result-macro-unlink"
        onDrop={(data) => drop(row, data)}
        onUnlink={row.uuid ? () => onChange(withMacro(group, row.path, null)) : null}
      />
      <div role="status" aria-live="polite">
        {#if faults[row.key]}
          <div class="manager-iterative-result-macro-fault">
            <FaultLine faults={[{ message: faults[row.key] }]} {text} />
          </div>
        {/if}
      </div>
    </div>
  {/each}
</div>

<style>
  .manager-iterative-result-macros,
  .manager-iterative-result-macros-head {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  /* No gap: the always-drawn live region stays flush until it holds a refusal. */
  .manager-iterative-result-macro-row {
    display: grid;
    min-width: 0;
  }

  .manager-iterative-result-macro-fault {
    padding-top: var(--fab-space-2);
  }

  .manager-iterative-result-macros-head p {
    margin: 0;
  }
</style>
