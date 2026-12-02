<!-- Svelte 5 runes mode -->
<!--
  The iterative check's Landing Outcome: the success tier every session lands on while the check is
  off. The labelled `Select` form over the success tiers, disabled while the check is on, carrying
  `error` while the landing cannot resolve; `data-iterative-check-landing` rides its root.
-->
<script>
  import Select from '../../../../components/Select.svelte';
  import { localizeOr } from '../../../../util/localizeOr.js';

  let { value = null, options = [], disabled = false, error = '', onChange = () => {} } = $props();
</script>

<Select
  {value}
  {options}
  {disabled}
  {error}
  invalid={Boolean(error)}
  fill
  placeholder={localizeOr(
    'FABRICATE.Admin.Manager.Checks.Iterative.LandingChoose',
    'Choose a success tier…'
  )}
  label={localizeOr(
    'FABRICATE.Admin.Manager.Checks.Iterative.LandingLabel',
    'When off, every session lands on'
  )}
  data-iterative-check-landing=""
  {onChange}
/>
