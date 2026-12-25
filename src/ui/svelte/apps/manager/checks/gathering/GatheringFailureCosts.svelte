<!-- Svelte 5 runes mode -->
<!--
  What a failed gathering attempt still spends, on the On failure tab: the stamina card and the node
  card, each staged under the page's Save. The node card is drawn as the Economy tab's Resource nodes
  card is: a glyph-led title, the state sentence the switch describes, and a pressed switch trailing.
  A limitation switched off in Gathering settings › Economy draws a strip in place of its card, with
  a button that opens that tab; the stored value is kept, and named while it is not a new system's.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | `{ failureStamina, failureDepletesNode }` | `full`, `true` | Read as the engine reads it. |
  | `limits` | `{ stamina, nodes }` booleans | both `true` | Whether each limitation is on for the system. |

  Callbacks:
  - `onChange(next)` — the whole next value, for the caller to stage.
  - `onOpenSettings(tab)` — opens Gathering settings at `tab` (`economy`).
-->
<script>
  import Button from '../../../../components/Button.svelte';
  import Callout from '../../../../components/Callout.svelte';
  import Caption from '../../../../components/Caption.svelte';
  import InspectorCard from '../../../../components/InspectorCard.svelte';
  import SegmentedControl from '../../../../components/SegmentedControl.svelte';
  import StatusToggle from '../../../../components/StatusToggle.svelte';
  import { localizeOr } from '../../../../util/localizeOr.js';
  import {
    FAILURE_STAMINA_CHOICES,
    failureDepletesNode,
    failureStaminaPolicy,
  } from '../../../../../../systems/gatheringFailureCosts.js';

  let {
    value = {},
    limits = { stamina: true, nodes: true },
    onChange = () => {},
    onOpenSettings = () => {},
  } = $props();

  const KEY = 'FABRICATE.Admin.Manager.Checks.Gathering.OnFailure';
  const t = (key) => localizeOr(`${KEY}.${key}`);
  const LABELS = { full: 'StaminaFull', half: 'StaminaHalf', none: 'StaminaNone' };
  const options = FAILURE_STAMINA_CHOICES.map((choice) => ({
    value: choice,
    label: t(LABELS[choice]),
  }));

  const id = $props.id();
  const stamina = $derived(failureStaminaPolicy(value));
  const depletes = $derived(failureDepletesNode(value));
  const save = (patch) =>
    onChange({ failureStamina: stamina, failureDepletesNode: depletes, ...patch });
  // A strip names the kept value only where it differs from a new system's (full, no node spent).
  const staminaOff = $derived(
    [
      t('StaminaLimitOff'),
      stamina === 'full'
        ? ''
        : localizeOr(`${KEY}.StaminaKept`, undefined, { setting: t(LABELS[stamina]) }),
    ]
      .filter(Boolean)
      .join(' ')
  );
  const nodesOff = $derived(
    [t('NodeLimitOff'), depletes ? t('NodeKept') : ''].filter(Boolean).join(' ')
  );
</script>

{#snippet openEconomy()}
  <Button data-gathering-failure-open-economy onclick={() => onOpenSettings('economy')}>
    <span>{t('OpenEconomy')}</span>
    <i class="fas fa-arrow-right" aria-hidden="true"></i>
  </Button>
{/snippet}

{#if limits?.stamina === false}
  <Callout text={staminaOff} actions={openEconomy} data-gathering-failure-stamina-off />
{:else}
  <InspectorCard titleId={`${id}-stamina`} data-gathering-failure-stamina={stamina}>
    {#snippet title()}{t('StaminaTitle')}{/snippet}
    {#snippet note()}{t('StaminaIntro')}{/snippet}
    <div class="manager-gathering-failure-stamina">
      <SegmentedControl
        {options}
        value={stamina}
        groupName="checks-gathering-failure-stamina"
        optionDataAttr="data-gathering-failure-stamina-option"
        aria-labelledby={`${id}-stamina`}
        aria-describedby={`${id}-stamina-note`}
        onChange={(failureStamina) => save({ failureStamina })}
      />
      <Caption id={`${id}-stamina-note`} icon="fas fa-share" text={t(`${LABELS[stamina]}Desc`)} />
    </div>
  </InspectorCard>
{/if}

{#if limits?.nodes === false}
  <Callout text={nodesOff} actions={openEconomy} data-gathering-failure-node-off />
{:else}
  <InspectorCard titleId={`${id}-node`} data-gathering-failure-node={depletes ? 'on' : 'off'}>
    {#snippet title()}
      <span class="manager-gathering-failure-node-title"
        ><i class="fas fa-mound manager-gathering-failure-node-icon" aria-hidden="true"></i>{t(
          'NodeTitle'
        )}</span
      >
    {/snippet}
    {#snippet note()}
      <span id={`${id}-node-note`}>{t(depletes ? 'NodeOn' : 'NodeOff')}</span>
    {/snippet}
    {#snippet trailing()}
      <StatusToggle
        on={depletes}
        aria-labelledby={`${id}-node`}
        aria-describedby={`${id}-node-note`}
        data-gathering-failure-node-toggle=""
        onclick={() => save({ failureDepletesNode: !depletes })}
      />
    {/snippet}
  </InspectorCard>
{/if}

<style>
  .manager-gathering-failure-stamina {
    display: grid;
    justify-items: start;
    gap: var(--fab-space-2);
  }

  .manager-gathering-failure-node-title {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .manager-gathering-failure-node-icon {
    color: var(--fab-accent);
  }
</style>
