<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the existing InspectorCard member for exactly the gathering event inspector; it adds no vocabulary of its own, so it is not a primitive candidate. -->
<!--
  The "Used in environments" card the gathering event inspector draws for its selected event:
  one tile per environment that references it, or a muted line when none does.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `environments` | array | `[]` | The environments that reference the record, each read by `environmentImage` and `environmentName`. |
  | `environmentImage` | `(environment) => string` | `() => ''` | Thumbnail URL for one tile. |
  | `environmentName` | `(environment) => string` | `() => ''` | Label for one tile, also its `title`. |
  | `titleKey` | lang key | required | The card heading's key; the caller spells it out so the localization scanner reads it. |
  | `emptyKey` | lang key | required | The empty-state line's key, with the same caller-side spelling rule. |

  Rest spread:
  - None. The card is a leaf; the surrounding inspector owns its placement and the selectors in
    `styles/fabricate-manager-rail-gathering.css` match its literal hooks by name.

  Invariants:
  - Every hook is a literal that the stylesheet and the mounted tests can find by grep.
    Pinned by `tests/components/gathering-events-browser.test.js`.
-->
<script>
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';

  let {
    environments = [],
    environmentImage = () => '',
    environmentName = () => '',
    titleKey,
    emptyKey,
  } = $props();
</script>

<InspectorCard class="manager-event-environment-usage-card" data-event-environment-usage="">
  <h3 class="manager-card-title">
    {localizeOr(titleKey, 'Used in environments')}
  </h3>
  {#if environments.length === 0}
    <p class="manager-muted" data-event-environment-usage-empty>
      {localizeOr(emptyKey, 'Not used in any environments yet.')}
    </p>
  {:else}
    <div class="manager-event-environment-usage-grid" data-event-environment-usage-chips>
      {#each environments as environment (environment.id)}
        <article class="manager-event-environment-usage-card">
          <img
            class="manager-event-environment-usage-thumb"
            src={environmentImage(environment)}
            alt=""
          />
          <span class="manager-event-environment-usage-name" title={environmentName(environment)}
            >{environmentName(environment)}</span
          >
        </article>
      {/each}
    </div>
  {/if}
</InspectorCard>
