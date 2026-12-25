<!-- Svelte 5 runes mode -->
<!--
  What a failed gathering attempt still spends, on the On failure tab: the stamina card and the node
  card, each staged under the page's Save. A limitation switched off in Gathering settings › Economy
  draws a strip in place of its card, with a button that opens that tab, and keeps the stored value.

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
  import ToggleCard from '../../../../components/ToggleCard.svelte';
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
</script>

{#snippet openEconomy()}
  <Button data-gathering-failure-open-economy onclick={() => onOpenSettings('economy')}>
    <span>{t('OpenEconomy')}</span>
    <i class="fas fa-arrow-right" aria-hidden="true"></i>
  </Button>
{/snippet}

{#if limits?.stamina === false}
  <Callout text={t('StaminaLimitOff')} actions={openEconomy} data-gathering-failure-stamina-off />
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
  <Callout text={t('NodeLimitOff')} actions={openEconomy} data-gathering-failure-node-off />
{:else}
  <ToggleCard
    icon="fas fa-mound"
    title={t('NodeTitle')}
    sub={t(depletes ? 'NodeOn' : 'NodeOff')}
    on={depletes}
    section="gathering-failure-node"
    field="failureDepletesNode"
    toggleDataAttr="data-gathering-failure-node-toggle"
    onToggle={(next) => save({ failureDepletesNode: next })}
  />
{/if}

<style>
  .manager-gathering-failure-stamina {
    display: grid;
    justify-items: start;
    gap: var(--fab-space-2);
  }
</style>
