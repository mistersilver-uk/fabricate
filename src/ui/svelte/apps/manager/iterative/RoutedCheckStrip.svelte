<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the InfoStrip member over the routed check's four facts, shared by the Crafting Action editor's Check card and Crafting Settings rather than offered as a vocabulary member -->
<!--
  The system's routed crafting check, read-only: its roll, what the roll produces, which way is
  better, for a relative check what it is measured against, and its outcomes, each over one line
  saying what it means, in one `InfoStrip`. The Crafting Action editor's Check
  card and Crafting Settings' Crafting check section both draw it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `routed` | the system's `craftingCheck.routed` | `null` | the facts the strip shows |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `ariaLabelledBy` | element id | `''` | names the strip by a visible heading, which then draws no kicker; otherwise the kicker is the check's name, else "Crafting check" |
  | `note` | string | `''` | one line over the facts, already localized |
-->
<script>
  import InfoStrip from '../../../components/InfoStrip.svelte';
  import { routedCheckFacts } from '../recipe/routedCheckFacts.js';
  import { routedCheckStripModel } from './routedCheckStripModel.js';

  let {
    routed = null,
    text = (_key, fallback) => fallback,
    ariaLabelledBy = '',
    note = '',
  } = $props();

  const evaluation = $derived(routedCheckFacts(routed).evaluation);

  const strip = $derived(
    routedCheckStripModel(routed, text).map(({ key, icon, label, value, detail, passFail }) => ({
      icon,
      label,
      value,
      detail,
      props: {
        'data-iterative-check-fact': key,
        ...(passFail && { 'data-iterative-check-pass-fail': '' }),
      },
    }))
  );
</script>

<InfoStrip
  label={ariaLabelledBy
    ? ''
    : routed?.name || text('FABRICATE.Admin.Manager.Iterative.CheckStripLabel', 'Crafting check')}
  {ariaLabelledBy}
  {note}
  facts={strip}
  data-iterative-check-facts
  data-iterative-check-product={evaluation.product}
  data-iterative-check-direction={evaluation.direction}
/>
