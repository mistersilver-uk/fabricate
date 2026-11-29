<!-- Svelte 5 runes mode -->
<!--
  The "Preview as" character picker: the shipped `SearchablePopover` over the world's player
  characters, led by an explicit "No actor" option, each actor shown by portrait. The Checks Studio's
  rail, the salvage and gathering-task check overrides and the recipe editor's Preview render this
  one control.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `actors` | `[{ id, name, img }]` | `[]` | The roster, already filtered to player characters by `listPreviewActors`. |
  | `value` | actor id \| `NO_ACTOR_ID` | `NO_ACTOR_ID` | The chosen character. |
  | `triggerData` | attribute bag | `{ 'data-checks-preview-actor': '' }` | The trigger's hook; the default is the Studio's, which suites and View Lab cases address. |
  | `label` | string | `''` | A visible caption the caller draws; when set, the trigger is named "{label}: {shown name}". |
  | `disabled` | boolean | `false` | A native disabled trigger that refuses to open. |

  Callbacks:
  - `onChoose(id)` — the chosen actor id, or `NO_ACTOR_ID` for "No actor".
-->
<script>
  import SearchablePopover from '../../../components/SearchablePopover.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { NO_ACTOR_ID } from './previewActorId.js';

  let {
    actors = [],
    value = NO_ACTOR_ID,
    triggerData = { 'data-checks-preview-actor': '' },
    label = '',
    disabled = false,
    onChoose = () => {},
  } = $props();

  const noActorLabel = localizeOr('FABRICATE.Admin.Manager.Checks.PreviewAs.NoActor', 'No actor');
  const actorLabel = localizeOr(
    'FABRICATE.Admin.Manager.Checks.PreviewAs.Actor',
    'Preview as actor'
  );
  const selected = $derived(
    value === NO_ACTOR_ID ? null : (actors.find((actor) => actor.id === value) ?? null)
  );
  const shownName = $derived(selected?.name || noActorLabel);
  const triggerName = $derived(
    label
      ? localizeOr('FABRICATE.Admin.Manager.Checks.PreviewAs.LabelledActor', '{label}: {name}', {
          label,
          name: shownName,
        })
      : actorLabel
  );
  // "No actor" LEADS and is a real option rather than a search's empty state, with its own
  // `data-popover-option` handle.
  const options = $derived([
    { id: NO_ACTOR_ID, label: noActorLabel, icon: 'fas fa-user-slash', dataId: 'no-actor' },
    ...actors.map((actor) => ({
      id: actor.id,
      label: actor.name,
      icon: 'fas fa-user',
      img: actor.img || '',
      dataId: actor.id,
    })),
  ]);
</script>

<SearchablePopover
  {value}
  {options}
  {disabled}
  pickerClass="manager-checks-preview-actor"
  triggerButton={{ role: 'neutral' }}
  triggerClass="manager-travel-picker-trigger manager-checks-preview-actor-trigger"
  triggerProps={triggerData}
  triggerIcon={selected ? '' : 'fas fa-user-slash'}
  triggerImg={selected?.img || ''}
  triggerLabel={shownName}
  ariaLabel={triggerName}
  panelLabel={actorLabel}
  searchPlaceholder={localizeOr(
    'FABRICATE.Admin.Manager.Checks.PreviewAs.ActorSearchPlaceholder',
    'Search characters...'
  )}
  searchLabel={localizeOr(
    'FABRICATE.Admin.Manager.Checks.PreviewAs.ActorSearchLabel',
    'Search characters'
  )}
  emptyHint={localizeOr(
    'FABRICATE.Admin.Manager.Checks.PreviewAs.NoActorMatches',
    'No characters match your search.'
  )}
  onSelect={(id) => onChoose(id)}
/>
