<!--
  THE editor validation surface: an aggregate header (status medallion + count tiles) over a grouped,
  bordered, tagged row stack. Every validation surface in the manager that draws this shape renders
  through this component, so the `manager-recipe-val-*` and `manager-recipe-rail-*` families in
  `styles/fabricate.css` have exactly one writer. It is published through `api.ui`.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `title` / `intro` | strings | `'Validation'` / `''` | The tab heading and its explanation; passing neither renders no head block. |
  | `summary` | `{ status, icon, title, sub }` | `{}` | `status` is the site's own domain word and reaches the DOM verbatim on the site's summary hook; the CLASS it resolves to is one of this surface's three, through `SUMMARY_STATUS_ALIASES`. |
  | `counts` / `countLabels` | `{ passing, warnings, blocking }` | zeros / localized | A site draws the tiles it REPORTS: the rail renders `COUNT_ORDER` filtered to the keys present in `counts`. A label the caller leaves out or empty draws the localized one. |
  | `groups` | `{ id, icon, label, rows, dataAttrs? }[]`, each row `{ status, subject, text?, target?, address?, viewLabel?, id?, action?, dataAttrs? }` | `[]` | ROWS ARE RE-ORDERED — blocking first, within each group, or every issue before the passes under `issuesFirst` — so an authored sequence is a tiebreak rather than a guarantee. THE ROW ACTION IS A TWO-FIELD CONTRACT: `target` is the ROUTE, opaque here, and `address` the one thing the row names inside it, a control's `data-validation-target` or a record id. Fabricate's own callers may still name a row's words `title` and `detail` and its address `focusTarget` or `recordId`. `viewLabel` is final text. |
  | `issuesFirst` | boolean | `false` | Ranks warnings above passes too; off, only blocking rows rise and the rest keep the site's order. |
  | `row.action` | `{ labelKey, descriptionKey?, onAction }` | absent | Fabricate-only. A row's OWN verb, drawn by the same button IN PLACE OF View: `labelKey` is its visible verb and composes the accessible name as View's does, `descriptionKey` its accessible description, and `onAction()` runs instead of `onSelectIssue`. The button carries `data-validation-row-action`. |
  | `statusLabels` / `verbLabels` | `{ pass, warn, block }` / `{ view, viewNamed }` | localized | The per-status pill word; the View button's verb and the template, holding `{action}` and `{subject}`, that names it. A member left out or empty draws the localized one. |
  | `viewLabel` | localization KEY | `FABRICATE.Admin.Manager.Validation.View` | The localized verb `verbLabels.view` falls back to. |
  | `rowDataAttr` / `viewDataAttr` | attribute names | `''` | One attribute carrying the row id on every row, else `data-check`, and one the View button carries the row's route on, written by an attachment on the row because `Button` takes neither a spread nor an attachment. |
  | `hookAttrs` / `countAttrs` | bags keyed by REGION / by COUNT | `{}` | The host's own `data-*` hooks, over a CLOSED region set — `root`, `summaryRow`, `summary`, `counts` — because the hooks are one decision per call site rather than four props to look at. A typo in a key is SILENT, so it is guarded: `tests/components/editor-validation-surface-source-contract.js` reads the region names out of THIS file's own `hooksFor('…')` call sites and refuses anything else, and guards `countAttrs` against `COUNT_ORDER` the same way. Every hook the primitive emits is emitted ALONGSIDE a site's own, never instead of it. |
  | `class` | class string | `''` | An EXTRA class, never a replacement. |

  Callbacks:
  - `onSelectIssue(target, address)` — the row's ROUTE and its one address, positionally, so both
    existing hosts keep their one-argument signatures.

  Invariants:
  - Every caller-facing word defaults to a localization key this surface resolves through the
    `APP_LOCALIZER` context, never `game.i18n`, so a published mount, which has none, draws the
    English fallback. Every key is written out in full rather than composed from a shared prefix,
    because `tests/ui-lang-keys-resolve.test.js` resolves the complete literals it finds in `src/`.
  - THE ROW ACTION'S ACCESSIBLE NAME COMPOSES THE RESOLVED VERB, NOT THE WORD "View", which is a
    WCAG 2.5.3 obligation. The `viewNamed` template is filled with `{action}` from the SAME
    expression the visible child renders, so containment is true by construction.
  - The surface is rooted at `fabricate-validation`, written ahead of its own three classes, per
    `openspec/specs/design-system/spec.md`. Its head block, heading and muted copy are its own
    `fabricate-validation-head`, `fabricate-validation-title` and `fabricate-validation-muted`, so
    they draw alike under any Fabricate root. One class is deliberately left behind,
    `manager-recipe-tab` on this root, because six other recipe tabs write it; outside the Manager
    the outer tab box is unstyled.
-->
<script>
  import { getContext } from 'svelte';

  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { labelOr, localizeOrWith } from '../util/localizeOrWith.js';
  import Button from './Button.svelte';
  import Chip from './Chip.svelte';
  import Kicker from './Kicker.svelte';

  let {
    title = 'Validation',
    intro = '',
    summary = {},
    counts = { passing: 0, warnings: 0, blocking: 0 },
    countLabels = {},
    groups = [],
    statusLabels = {},
    verbLabels = {},
    rowDataAttr = '',
    viewDataAttr = '',
    viewLabel = 'FABRICATE.Admin.Manager.Validation.View',
    hookAttrs = {},
    countAttrs = {},
    issuesFirst = false,
    class: extraClass = '',
    onSelectIssue = () => {},
  } = $props();

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));

  const VIEW_NAMED_LABEL = 'FABRICATE.Admin.Manager.Validation.ViewNamed';

  const COUNT_LABELS = Object.freeze({
    passing: ['FABRICATE.Admin.Manager.Validation.CountPassing', 'Passing'],
    warnings: ['FABRICATE.Admin.Manager.Validation.CountWarnings', 'Warnings'],
    blocking: ['FABRICATE.Admin.Manager.Validation.CountBlocking', 'Blocking'],
  });

  const STATUS_LABELS = Object.freeze({
    pass: ['FABRICATE.Admin.Manager.Validation.StatusPass', 'Pass'],
    warn: ['FABRICATE.Admin.Manager.Validation.StatusWarn', 'Warning'],
    block: ['FABRICATE.Admin.Manager.Validation.StatusBlock', 'Blocks enable'],
  });

  const statusIcons = {
    pass: 'fas fa-circle-check',
    warn: 'fas fa-triangle-exclamation',
    block: 'fas fa-circle-exclamation',
  };

  const STATUS_TONES = Object.freeze({ pass: 'positive', warn: 'warning', block: 'danger' });
  // A row's status read once, as one of the three, so no other word reaches a class or a lookup.
  const statusOf = (row) => (Object.hasOwn(STATUS_TONES, row?.status) ? row.status : 'pass');

  const SUMMARY_STATUSES = ['pass', 'warn', 'block'];
  const SUMMARY_STATUS_ALIASES = { clear: 'pass', warning: 'warn', blocked: 'block' };

  const summaryStatusClass = $derived.by(() => {
    const stated = summary?.status;
    const resolved = SUMMARY_STATUS_ALIASES[stated] ?? stated;
    return SUMMARY_STATUSES.includes(resolved) ? resolved : 'pass';
  });

  const COUNT_ORDER = ['passing', 'warnings', 'blocking'];

  const shownCounts = $derived(COUNT_ORDER.filter((count) => count in (counts ?? {})));

  const classes = $derived(
    [
      'fabricate-validation',
      'manager-recipe-tab',
      'manager-recipe-validation',
      'manager-editor-validation-surface',
    ]
      .concat(extraClass || [])
      .join(' ')
  );

  const hooksFor = (region) => hookAttrs?.[region] ?? {};

  // Each region's hooks are a script-level value, so the template spreads no call.
  const rootHooks = $derived(hooksFor('root'));
  const summaryRowHooks = $derived(hooksFor('summaryRow'));
  const summaryHooks = $derived(hooksFor('summary'));
  const countsHooks = $derived(hooksFor('counts'));

  // A site's own name for the row hook, else the primitive's own `data-check`.
  const rowHook = $derived(rowDataAttr || 'data-check');

  // The site's route hook, written from the row onto its View button, since `Button` takes neither
  // a spread nor an attachment. It stays past an unmount, so a site reads the route off the button
  // it pressed. Reading the row's action and address re-runs it when the button comes or goes.
  const routeHook = (row) => (node) => {
    const drawn = Boolean(row.action || row.target || addressOf(row));
    const view =
      drawn && viewDataAttr ? node.querySelector(':scope > .manager-recipe-val-view') : null;
    if (!view) return;
    if (row.target == null) view.removeAttribute(viewDataAttr);
    else view.setAttribute(viewDataAttr, row.target);
  };

  const countLabel = (count) => labelOr(countLabels, localizeOr, count, ...COUNT_LABELS[count]);
  const statusLabel = (status) =>
    STATUS_LABELS[status]
      ? labelOr(statusLabels, localizeOr, status, ...STATUS_LABELS[status])
      : '';

  function rowRank(row) {
    const status = statusOf(row);
    if (status === 'block') return 0;
    return issuesFirst && status === 'warn' ? 1 : 2;
  }

  const orderedRows = (rows) =>
    (Array.isArray(rows) ? rows : [])
      .map((row, authored) => ({ row, authored }))
      .sort(
        (left, right) => rowRank(left.row) - rowRank(right.row) || left.authored - right.authored
      )
      .map((entry) => entry.row);

  // Each group with its rows in drawn order, spreading the group so its items stay the caller's.
  const rankedGroups = $derived(
    (Array.isArray(groups) ? groups : []).map((group) => ({
      ...group,
      rows: orderedRows(group.rows),
    }))
  );

  const subjectOf = (row) => row?.subject ?? row?.title;
  const textOf = (row) => row?.text ?? row?.detail;
  const addressOf = (row) => row?.address ?? row?.focusTarget ?? row?.recordId;

  // A row's own action replaces View on the same button, so each row still draws one verb.
  function rowVerb(row) {
    if (row?.action?.labelKey) return localizeOr(row.action.labelKey);
    if (typeof row?.viewLabel === 'string' && row.viewLabel !== '') return row.viewLabel;
    return labelOr(verbLabels, localizeOr, 'view', viewLabel, 'View');
  }

  const rowName = (row) =>
    labelOr(verbLabels, localizeOr, 'viewNamed', VIEW_NAMED_LABEL, '{action}: {subject}', {
      action: rowVerb(row),
      subject: subjectOf(row) ?? '',
    });

  const rowDescription = (row) =>
    row?.action?.descriptionKey ? localizeOr(row.action.descriptionKey) : '';

  function activateRow(row) {
    if (row.action) row.action.onAction?.();
    else onSelectIssue(row.target, addressOf(row));
  }
</script>

<section class={classes} data-editor-validation-surface="" {...rootHooks}>
  {#if title || intro}
    <div class="fabricate-validation-head">
      {#if title}<h2 class="fabricate-validation-title">{title}</h2>{/if}
      {#if intro}<p class="fabricate-validation-muted">{intro}</p>{/if}
    </div>
  {/if}
  <section class="manager-recipe-validation-summary-row" {...summaryRowHooks}>
    <div
      class={`manager-recipe-rail-summary is-${summaryStatusClass}`}
      data-editor-validation-summary={summary.status || 'pass'}
      {...summaryHooks}
    >
      <span class="manager-recipe-rail-summary-medallion" aria-hidden="true"
        ><i class={summary.icon || statusIcons[summary.status] || statusIcons.pass}></i></span
      >
      <span class="manager-recipe-rail-summary-copy">
        <span class="manager-recipe-rail-summary-title">{summary.title}</span>
        <span class="manager-recipe-rail-summary-sub fabricate-validation-muted">{summary.sub}</span
        >
      </span>
    </div>
    <ul class="manager-recipe-rail-counts" data-editor-validation-counts="" {...countsHooks}>
      {#each shownCounts as count (count)}
        <li class={`manager-recipe-rail-count is-${count === 'warnings' ? 'warning' : count}`}>
          <i
            class={count === 'passing'
              ? 'fas fa-circle-check'
              : count === 'warnings'
                ? 'fas fa-triangle-exclamation'
                : 'fas fa-circle-xmark'}
            aria-hidden="true"
          ></i>
          <span class="manager-recipe-rail-count-label">{countLabel(count)}</span>
          <span
            class="manager-recipe-rail-count-value"
            data-editor-validation-count={count}
            {...countAttrs?.[count]}>{counts[count] || 0}</span
          >
        </li>
      {/each}
    </ul>
  </section>
  {#each rankedGroups as group (group.id)}
    <div class="manager-recipe-val-group" data-validation-group={group.id} {...group.dataAttrs}>
      <p class="manager-recipe-val-group-label">
        <i class={group.icon} aria-hidden="true"></i><Kicker as="span">{group.label}</Kicker>
      </p>
      <ul class="manager-recipe-val-rows">
        {#each group.rows as row, index (`${group.id}-${row.id || index}`)}
          <li
            class={`manager-recipe-val-row is-${statusOf(row)}`}
            class:is-invalid={statusOf(row) === 'block'}
            {...{ [rowHook]: row.id }}
            data-check={row.id || undefined}
            {...row.dataAttrs}
            {@attach routeHook(row)}
          >
            <i class={`manager-recipe-val-status ${statusIcons[statusOf(row)]}`} aria-hidden="true"
            ></i>
            <div class="manager-recipe-val-copy">
              <span class="manager-recipe-val-title">{subjectOf(row)}</span>
              {#if textOf(row)}<span class="manager-recipe-val-detail fabricate-validation-muted"
                  >{textOf(row)}</span
                >{/if}
            </div>
            {#if row.action || row.target || addressOf(row)}
              <Button
                role="ghost"
                class="manager-recipe-val-view"
                ariaLabel={rowName(row)}
                description={rowDescription(row)}
                data-validation-row-action={row.action ? '' : undefined}
                onclick={() => activateRow(row)}>{rowVerb(row)}</Button
              >
            {/if}
            <Chip
              tone={STATUS_TONES[statusOf(row)]}
              class={`manager-recipe-val-pill is-${statusOf(row)}`}
              >{statusLabel(statusOf(row))}</Chip
            >
          </li>
        {/each}
      </ul>
    </div>
  {/each}
</section>
