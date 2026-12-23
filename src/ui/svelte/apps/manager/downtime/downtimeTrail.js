/**
 * The Downtime trail below its `Downtime` crumb, as `headerBreadcrumbs` draws it. A live mount's
 * `breadcrumbs` is the whole trail. Otherwise the tab crumb leads, and a runtime `breadcrumb` that
 * differs from it is the leaf, which makes the tab crumb a control when the mount can be re-selected.
 *
 * @returns {{ crumbs: readonly object[] } | { tabCrumb: string, leafCrumb: string, tabNavigable: boolean }}
 */
export function downtimeTrail({ tabCrumb, chrome, canReselect }) {
  if (chrome?.breadcrumbs) return { crumbs: chrome.breadcrumbs };
  const runtime = chrome?.breadcrumb;
  const leafCrumb = runtime && runtime !== tabCrumb ? runtime : '';
  return { tabCrumb, leafCrumb, tabNavigable: leafCrumb !== '' && canReselect === true };
}
