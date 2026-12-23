<!--
  `DataTable`'s status cell, drawn in place of the rows: loading, an error, or the Empty panel.
  An internal part with one caller; `DataTable`'s docblock owns `empty`'s shape.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `phase` | `loading` \| `error` \| `empty` | `empty` | Which state the table is in. |
  | `error` | string | `''` | The error drawn in the `error` phase. |
  | `empty` | `{ icon, title, hint, action }` \| null | `null` | `action` is a snippet, or `{ label, icon }`, its glyph drawn before `actionLabel`. |
  | `actionLabel` | string | `''` | The `{ label, icon }` action's words; blank draws no button. |
  | `fill` | boolean | `false` | The Empty panel takes the room its cell leaves, as `EmptyState`'s `fill` does. |

  Callbacks:
  - `onAction()` — the press of the `{ label, icon }` action's button.
-->
<script>
  import { getContext } from 'svelte';

  import Button from './Button.svelte';
  import EmptyState from './EmptyState.svelte';
  import { trimString } from '../../../utils/scalars.js';
  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';

  let {
    phase = 'empty',
    error = '',
    empty = null,
    actionLabel = '',
    fill = false,
    onAction = null,
  } = $props();

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));
</script>

{#if phase === 'loading'}
  <p role="status">{localizeOr('FABRICATE.Common.Picker.Loading', 'Loading…')}</p>
{:else if phase === 'error'}
  <p role="alert">{error}</p>
{:else}
  <EmptyState {fill} icon={empty?.icon ?? ''} title={empty?.title ?? ''} hint={empty?.hint ?? ''}
    >{#if typeof empty?.action === 'function'}{@render empty.action()}{:else if actionLabel}<Button
        icon={trimString(empty?.action?.icon)}
        onclick={onAction}>{actionLabel}</Button
      >{/if}</EmptyState
  >
{/if}
