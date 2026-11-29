<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the InfoStrip member over the routed check's four facts, shared by the Crafting Action editor's Check card and Crafting Settings rather than offered as a vocabulary member -->
<!--
  The system's routed crafting check, read-only: its roll, what the roll produces, which way is
  better and how many outcome tiers it has, in one `InfoStrip`. The Crafting Action editor's Check
  card and Crafting Settings' Crafting check section both draw it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `routed` | the system's `craftingCheck.routed` | `null` | the facts the strip shows |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `ariaLabelledBy` | element id | `''` | names the strip by a visible heading, which then draws no kicker |
-->
<script>
  import InfoStrip from '../../../components/InfoStrip.svelte';
  import { interpolate } from '../checks/checksCopy.js';
  import { routedCheckFacts } from '../recipe/routedCheckFacts.js';

  let { routed = null, text = (_key, fallback) => fallback, ariaLabelledBy = '' } = $props();

  const facts = $derived(routedCheckFacts(routed));

  const strip = $derived([
    {
      icon: 'fas fa-dice-d20',
      label: text('FABRICATE.Admin.Manager.Iterative.CheckFactFormula', 'Roll'),
      value: routed?.rollFormula || '—',
      props: { 'data-iterative-check-fact': 'formula' },
    },
    {
      icon: 'fas fa-plus',
      label: text('FABRICATE.Admin.Manager.Checks.Count.ProductTitle', 'What the roll produces'),
      value:
        facts.evaluation.product === 'count'
          ? text('FABRICATE.Admin.Manager.Checks.Count.ProductCount', 'Count successes')
          : text('FABRICATE.Admin.Manager.Checks.Count.ProductSum', 'Add the dice'),
      props: { 'data-iterative-check-fact': 'product' },
    },
    {
      icon: 'fas fa-arrows-up-down',
      label: text(
        'FABRICATE.Admin.Manager.Checks.Evaluation.DirectionTitle',
        'Which way is better'
      ),
      value:
        facts.evaluation.direction === 'under'
          ? text('FABRICATE.Admin.Manager.Checks.Evaluation.DirectionUnder', 'Lower is better')
          : text('FABRICATE.Admin.Manager.Checks.Evaluation.DirectionOver', 'Higher is better'),
      props: { 'data-iterative-check-fact': 'direction' },
    },
    {
      icon: 'fas fa-layer-group',
      label: text('FABRICATE.Admin.Manager.Iterative.CheckFactOutcomes', 'Outcomes'),
      value:
        facts.tiers.length === 1
          ? text('FABRICATE.Admin.Manager.Iterative.CheckFactTiersOne', '1 outcome tier')
          : interpolate(
              text('FABRICATE.Admin.Manager.Iterative.CheckFactTiers', '{count} outcome tiers'),
              { count: facts.tiers.length }
            ),
      props: { 'data-iterative-check-fact': 'outcomes' },
    },
  ]);
</script>

<InfoStrip
  label={ariaLabelledBy
    ? ''
    : text('FABRICATE.Admin.Manager.Iterative.CheckStripLabel', 'Crafting check')}
  {ariaLabelledBy}
  facts={strip}
  data-iterative-check-facts
  data-iterative-check-product={facts.evaluation.product}
  data-iterative-check-direction={facts.evaluation.direction}
/>
