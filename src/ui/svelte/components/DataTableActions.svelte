<!--
  `DataTable`'s actions cell: a row's verbs together at the cell's end, each a 28px button.
  An internal part with one caller; `DataTable`'s docblock owns the cell's value shape.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | `[{ id, label, ariaLabel, icon, role, disabled, disabledReason, description }]` | `[]` | Read by `actionsCell` in `util/dataTableCells.js`; an action's description is its `disabledReason` while unavailable with one, else its `description`. |
  | `stem` | string | `''` | The table's id stem, which `actionElementId` joins with the row key and the action id. |
  | `rowKey` | any | — | The row's key, handed back on a press. |
  | `ariaDescribedBy` | string | `undefined` | The row header's id, which describes each action. |

  Callbacks:
  - `onAction(rowKey, actionId)` — an action's press.
-->
<script>
  import { getContext } from 'svelte';

  import Button from './Button.svelte';
  import IconButton from './IconButton.svelte';
  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { actionElementId, actionsCell } from '../util/dataTableCells.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';

  let { value = [], stem = '', rowKey, ariaDescribedBy = undefined, onAction = null } = $props();

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));

  const act = (action) => onAction?.(rowKey, action.id);

  // An unavailable action's reason is its description; else its own `description`, if any.
  const describe = (action) => action.disabledReason || action.description;

  // The name a button speaks: `ariaLabel` when given, else `label`.
  const nameOf = (action) => action.ariaLabel || action.label;

  // An icon action's tooltip is its only visible name, so an unavailable one shows the name and then the reason; a worded action shows its name, so its tooltip is the reason alone.
  function iconTooltip(action) {
    if (!action.disabledReason) return undefined;
    return localizeOr('FABRICATE.Common.DataTable.ActionTooltip', '{name} — {reason}', {
      name: nameOf(action),
      reason: action.disabledReason,
    });
  }
</script>

<span class="fabricate-data-table-actions">
  {#each actionsCell(value) as action (String(action.id))}
    {#if action.icon}
      <IconButton
        id={actionElementId(stem, rowKey, action.id)}
        icon={action.icon}
        ariaLabel={nameOf(action)}
        role={action.role}
        size="28"
        unavailable={action.disabled}
        description={describe(action)}
        tooltip={iconTooltip(action)}
        aria-describedby={ariaDescribedBy}
        onclick={() => act(action)}
      />
    {:else}
      <Button
        id={actionElementId(stem, rowKey, action.id)}
        role={action.role}
        size="28"
        unavailable={action.disabled}
        description={describe(action)}
        tooltip={action.disabledReason}
        ariaLabel={action.ariaLabel || undefined}
        aria-describedby={ariaDescribedBy}
        onclick={() => act(action)}>{action.label}</Button
      >
    {/if}
  {/each}
</span>
