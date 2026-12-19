<!-- Svelte 5 runes mode -->
<!-- A future stage's input routes, each group's options, as the stage card's consumed column. -->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import Kicker from '../../components/Kicker.svelte';
  import ListRow from '../../components/ListRow.svelte';
  import { quantityText } from './runDetailPresentation.js';

  let { stage = null } = $props();
</script>

{#each stage?.inputPreview?.routes ?? [] as route, routeIndex (route.id ?? routeIndex)}
  <section class="fab-stack" data-gap="1" data-journal-future-input-route={route.id}>
    {#if (stage?.inputPreview?.routes?.length ?? 0) > 1}<Kicker>{route.name}</Kicker>{/if}
    {#each route.groups as group, groupIndex (group.id ?? groupIndex)}
      {#if group.options.length > 1}<span
          >{localize('FABRICATE.App.Journal.History.FutureChoice', {
            count: group.options.length,
          })}</span
        >{/if}
      {#each group.options as option (option.id)}
        <ListRow
          name={option.name || localize('FABRICATE.App.Journal.History.UnknownMaterial')}
          art={option.img ?? ''}
          icon={option.icon ?? 'fas fa-box'}
          quantity={option.kind === 'allOf' ? null : quantityText(option.need, localize)}
        />
      {/each}
    {:else}<span>{localize('FABRICATE.App.Journal.History.NoInputs')}</span>{/each}
  </section>
{:else}<span>{localize('FABRICATE.App.Journal.History.NotRecorded')}</span>{/each}
