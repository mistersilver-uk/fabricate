<!-- Svelte 5 runes mode -->
<!--
  The one Notice the Publish modal shows outside its scroll region, in priority order: the blocked
  download, a download whose record or versions were not saved, a failed plan, a failed build.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `blockedTitle` | string | `''` | non-empty while the download is blocked: the blocking Notice's title |
  | `afterDownload` | `''` \| `'record'` \| `'versions'` | `''` | the write that failed after a download |
  | `planFailed` / `planning` / `buildFailed` | booleans | `false` | the plan and build states |
  | `failureCount` | number | `0` | a new failure redraws its dismissable Notice |
  | `onShowProblems()` / `onCheckAgain()` | functions | — | the blocked and plan-failed actions |
-->
<script>
  import Notice from '../../components/Notice.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { PUBLISH_KEY } from '../../../model/publishModuleModel.js';

  let {
    blockedTitle = '',
    afterDownload = '',
    planFailed = false,
    planning = false,
    buildFailed = false,
    failureCount = 0,
    onShowProblems,
    onCheckAgain,
  } = $props();

  const t = (suffix, data) => localize(`${PUBLISH_KEY}.${suffix}`, data);
</script>

{#if blockedTitle}
  <Notice
    tone="danger"
    blocking
    title={blockedTitle}
    action={{ label: t('Blocked.Show'), onClick: onShowProblems }}
    data-publish-blocked
  />
{:else if afterDownload}
  {#key failureCount}
    <Notice
      tone="warning"
      title={t(`AfterDownload.${afterDownload}.Title`)}
      detail={t(`AfterDownload.${afterDownload}.Detail`)}
      dismissable
      dismissLabel={t('BuildFailed.Dismiss')}
      data-publish-after-download={afterDownload}
    />
  {/key}
{:else if planFailed}
  <Notice
    tone="danger"
    title={t('Summary.PlanFailed')}
    detail={t('PlanFailed.Detail')}
    action={{
      label: planning ? t('PlanFailed.Retrying') : t('PlanFailed.Retry'),
      onClick: onCheckAgain,
    }}
    data-publish-failed="plan"
  />
{:else if buildFailed}
  {#key failureCount}
    <Notice
      tone="danger"
      title={t('BuildFailed.Title')}
      detail={t('BuildFailed.Detail')}
      dismissable
      dismissLabel={t('BuildFailed.Dismiss')}
      data-publish-failed="build"
    />
  {/key}
{/if}
