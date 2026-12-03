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
  - A drop links only a script macro (`evaluateMacroDrop`); a refusal writes nothing and states why.
  - Every write spreads the set, so its id, role and Produced when lines survive — pinned by
    `tests/components/iterative-result-macros-mounted.test.js`.
-->
<script>
  import ItemDropZone from '../../../../components/ItemDropZone.svelte';
  import Kicker from '../../../../components/Kicker.svelte';
  import { fill } from '../../../../../../utils/fillPlaceholders.js';
  import {
    MACRO_DROP_REJECTED_NOT_SCRIPT,
    evaluateMacroDrop,
    resolveMacroName,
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
  const uuids = $derived([...new Set(rows.map((row) => row.uuid).filter(Boolean))]);

  let resolved = $state({});
  let faults = $state({});

  $effect(() => {
    const cancels = uuids.map((uuid) =>
      resolveMacroName(uuid, (answer) => {
        resolved[uuid] = answer;
      })
    );
    return () => cancels.forEach((cancel) => cancel());
  });

  function itemOf(row) {
    const name =
      row.name ||
      text('FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros.Unnamed', 'an unnamed result');
    return row.repeat
      ? fill(
          text('FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros.Repeat', '{item} ({row})'),
          { item: name, row: row.number }
        )
      : name;
  }

  const missing = (row) => Boolean(row.uuid) && resolved[row.uuid]?.missing === true;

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

  async function drop(row, data) {
    faults[row.key] = '';
    const result = await evaluateMacroDrop(resolveDropUuid(data));
    if (!result.accepted) {
      faults[row.key] = refusal(result.reason);
      return;
    }
    onChange(withMacro(group, row.path, result.uuid));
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
        value={row.uuid ? { uuid: row.uuid, name: resolved[row.uuid]?.name ?? '' } : null}
        kind="iterative-result-macro"
        documentType="Macro"
        state={missing(row) ? 'missing' : undefined}
        hookAttrs={{ root: { 'data-iterative-result-macro': row.id } }}
        title={fill(
          text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.ResultMacros.DropTitle',
            'Drop a script macro for {item}'
          ),
          {
            item: itemOf(row),
          }
        )}
        hint={row.uuid
          ? text(
              'FABRICATE.Admin.Manager.Essence.Macro.ReplaceHint',
              'Drop another Macro here to replace the linked script.'
            )
          : text(
              'FABRICATE.Admin.Manager.Essence.Macro.EmptyHint',
              'Drop a script Macro from this world or an installed compendium.'
            )}
        subline={subline(row)}
        unlinkLabel={text('FABRICATE.Admin.Manager.Essence.Macro.Unlink', 'Unlink macro')}
        unlinkDataAttr="data-iterative-result-macro-unlink"
        onDrop={(data) => drop(row, data)}
        onUnlink={row.uuid ? () => onChange(withMacro(group, row.path, null)) : null}
      />
      {#if faults[row.key]}
        <FaultLine faults={[{ message: faults[row.key] }]} {text} />
      {/if}
    </div>
  {/each}
</div>

<style>
  .manager-iterative-result-macros,
  .manager-iterative-result-macros-head,
  .manager-iterative-result-macro-row {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-result-macros-head p {
    margin: 0;
  }
</style>
