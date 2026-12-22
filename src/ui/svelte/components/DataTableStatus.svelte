<!--
  `DataTable`'s status cell, drawn in place of the rows: loading, an error, or the Empty panel.
  An internal part with one caller; `DataTable`'s docblock owns `empty`'s shape.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `phase` | `loading` \| `error` \| `empty` | `empty` | Which state the table is in. |
  | `error` | string | `''` | The error drawn in the `error` phase. |
  | `empty` | `{ icon, title, hint, action }` \| null | `null` | `action` is a snippet, or `{ label, icon }` drawn as a `Button` pressed through `onEmptyAction`, drawn only with a non-blank label and a handler. |

  Callbacks:
  - `onEmptyAction()` — the press of the empty panel's `{ label, icon }` action.
-->
<script>
  import { getContext } from 'svelte';

  import Button from './Button.svelte';
  import EmptyState from './EmptyState.svelte';
  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';

  let { phase = 'empty', error = '', empty = null, onEmptyAction = null } = $props();

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));

  const isText = (value) => typeof value === 'string' && value.trim() !== '';
  // A published `empty.action` is `{ label, icon }`, pressed through `onEmptyAction`; Fabricate's own is a snippet.
  const emptyAction = $derived(
    onEmptyAction && isText(empty?.action?.label) ? empty.action.label : ''
  );
  const emptyIcon = $derived(isText(empty?.action?.icon) ? empty.action.icon : '');
  const pressEmpty = () => onEmptyAction();
</script>

{#if phase === 'loading'}
  <p role="status">{localizeOr('FABRICATE.Common.Picker.Loading', 'Loading…')}</p>
{:else if phase === 'error'}
  <p role="alert">{error}</p>
{:else}
  <EmptyState icon={empty?.icon ?? ''} title={empty?.title ?? ''} hint={empty?.hint ?? ''}
    >{#if typeof empty?.action === 'function'}{@render empty.action()}{:else if emptyAction}<Button
        icon={emptyIcon}
        onclick={pressEmpty}>{emptyAction}</Button
      >{/if}</EmptyState
  >
{/if}
