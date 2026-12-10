<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the existing `EditorValidationSurface` member, shared by the System Overview Validation tab and Crafting › Validation; it adds no vocabulary of its own -->
<!--
  The system validation report: `evaluateSystemValidation`'s report drawn through the shared
  `EditorValidationSurface` (grouping, counts and verdict from `systemValidationGroups.js`), with
  the `blocksSystem` note above it. A row's View button hands the whole issue to
  `onSelectIssue(issue)`, which the root wires to its selection helpers. GM-only by construction.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `report` | `{ issues, blocksSystem }` | no issues | the pure report |
  | `system` | the selected system | `null` | names the verdict and an every-session issue |
  | `onSelectIssue` | `(issue) => void` | no-op | a row's deep link |
  | `label` | string | the page's "System overview" | the landmark's name |
-->
<script>
  import EditorValidationSurface from '../../components/EditorValidationSurface.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { systemValidationGroups, systemValidationSummary } from './systemValidationGroups.js';

  let {
    report = { issues: [], blocksSystem: false },
    system = null,
    onSelectIssue = () => {},
    label,
  } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  const model = $derived(systemValidationGroups(report, { system, text }));
  const summary = $derived(
    systemValidationSummary(model.counts, system, text, report?.blocksSystem === true)
  );
  const clean = $derived(!(Array.isArray(report?.issues) && report.issues.length > 0));

  const countAttrs = {
    passing: { 'data-overview-count': 'passing' },
    warnings: { 'data-overview-count': 'warning' },
    blocking: { 'data-overview-count': 'blocking' },
  };
  const hookAttrs = $derived({
    root: clean ? { 'data-system-overview-empty': '' } : {},
    counts: { 'data-system-overview-counts': '' },
  });

  function selectRow(_target, recordId) {
    const issue = model.issuesByRow.get(recordId);
    if (issue) onSelectIssue(issue);
  }
</script>

<main
  class="manager-main manager-system-validation"
  data-system-overview
  aria-label={label ?? text('FABRICATE.Admin.Manager.SystemOverview.Title', 'System overview')}
>
  {#if report?.blocksSystem === true}
    <div
      class="manager-environment-comp-callout manager-system-validation-blocker"
      role="note"
      data-system-overview-blocker
    >
      <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
      <span
        >{text(
          'FABRICATE.Admin.Manager.SystemOverview.BlockerNote',
          'This system has a blocker: players cannot see or use any of its recipes until it is resolved.'
        )}</span
      >
    </div>
  {/if}

  <EditorValidationSurface
    title=""
    {summary}
    counts={model.counts}
    groups={model.groups}
    viewDataAttr="data-overview-link"
    {hookAttrs}
    {countAttrs}
    onSelectIssue={selectRow}
  />
</main>
