<!-- Svelte 5 runes mode -->
<!--
  THE page header (`<PageHeader>`, `library.html`): a breadcrumb trail as its own first row, then
  the heading block (an optional kicker, a title and subtitle or a caller's `identity` snippet)
  with an `actions` snippet trailing, top-aligned beside it.
  A crumb is `{ label, onSelect? }`: with `onSelect` it is a button called with no argument, and
  without it a span; only its `data-*`, `aria-*` and `title` keys land on that element. The last
  crumb is the current page.
  `headingLevel`, an integer from 1 to 6, is the title's heading level; any other value draws `h1`,
  or `h2` in a published mount, which hands its tree `PUBLISHED_TREE` and whose `actions` are drawn
  in the header's own action group, where an in-app caller draws its own. `identity` draws its own.
  Its own words localize through the `APP_LOCALIZER` context, and a mount with none draws the
  English. `class` is appended to `fabricate-page-header`; the rest spread lands on the root after it.
-->
<script>
  import { getContext } from 'svelte';

  import Kicker from './Kicker.svelte';
  import { APP_LOCALIZER, PUBLISHED_TREE } from '../util/appLocalizer.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';

  let {
    breadcrumbs = [],
    kicker = '',
    title = '',
    subtitle = '',
    headingLevel = undefined,
    identity = undefined,
    actions = undefined,
    class: extraClass = '',
    ...rest
  } = $props();

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));
  const classes = $derived(['fabricate-page-header', extraClass]);
  const HEADINGS = new Map([
    [1, 'h1'],
    [2, 'h2'],
    [3, 'h3'],
    [4, 'h4'],
    [5, 'h5'],
    [6, 'h6'],
  ]);
  const published = getContext(PUBLISHED_TREE) === true;
  // A level outside 1 to 6 draws an `h1`, which a published mount draws as the static `h2` below.
  const heading = $derived(HEADINGS.get(headingLevel) ?? 'h1');
  const publishedDefault = $derived(published && !HEADINGS.has(headingLevel));
  // A published title takes the Fabricate ink, not the companion window's heading colour.
  const titleClasses = published ? 'manager-title is-published' : 'manager-title';

  const CRUMB_ATTRIBUTE = /^(?:data-|aria-|title$)/u;

  /** The crumb keys forwarded to its element: hooks, ARIA and a `title`, never the model's own. */
  const crumbAttributes = (crumb) =>
    Object.fromEntries(Object.entries(crumb).filter(([key]) => CRUMB_ATTRIBUTE.test(key)));
</script>

<header class={classes} {...rest}>
  {#if breadcrumbs.length > 0}
    <nav
      class="manager-breadcrumbs"
      aria-label={localizeOr('FABRICATE.Admin.Manager.Breadcrumbs', 'Breadcrumbs')}
    >
      {#each breadcrumbs as crumb, index (index)}
        {@const current = index === breadcrumbs.length - 1 ? 'page' : undefined}
        {#if index > 0}<i class="fas fa-chevron-right" aria-hidden="true"></i>{/if}
        {#if crumb.onSelect}
          <button
            {...crumbAttributes(crumb)}
            type="button"
            data-keyboard-focus="true"
            aria-current={current}
            onclick={() => crumb.onSelect()}>{crumb.label}</button
          >
        {:else}
          <span {...crumbAttributes(crumb)} aria-current={current}>{crumb.label}</span>
        {/if}
      {/each}
    </nav>
  {/if}
  <div class="manager-heading">
    {#if kicker}
      <div class="manager-page-kicker"><Kicker data-page-kicker="">{kicker}</Kicker></div>
    {/if}
    {#if identity}
      {@render identity()}
    {:else}
      {#if title && publishedDefault}
        <h2 class="manager-title is-published">{title}</h2>
      {:else if title}
        <svelte:element this={heading} class={titleClasses}>{title}</svelte:element>
      {/if}
      {#if subtitle}<p class="manager-subtitle" title={subtitle}>{subtitle}</p>{/if}
    {/if}
  </div>
  {#if published && actions}
    <div class="fabricate-page-header-actions">{@render actions()}</div>
  {:else}
    {@render actions?.()}
  {/if}
</header>
