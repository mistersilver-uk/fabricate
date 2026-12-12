<!-- Svelte 5 runes mode -->
<!--
  The Publish modal's standing notes, read as a pair: the neutral rights callout, then the neutral
  callout on installing the module by hand, whose action opens Foundry's documentation in a new tab.

  Invariants: the rights callout carries `data-publish-rights`, the install callout
  `data-publish-install`, and its link `data-publish-install-docs`, with `MODULE_INSTALL_DOCS_URL`
  as its address and `rel="noopener noreferrer"`; its name says it opens a new tab.
-->
<script>
  import { MODULE_INSTALL_DOCS_URL } from '../../../../publishing/moduleInstallDocs.js';
  import Button from '../../components/Button.svelte';
  import Callout from '../../components/Callout.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { PUBLISH_KEY } from '../../../model/publishModuleModel.js';

  const t = (suffix) => localize(`${PUBLISH_KEY}.${suffix}`);
</script>

<Callout
  tone="neutral"
  icon="fas fa-scale-balanced"
  title={t('Rights.Title')}
  text={t('Rights.Text')}
  data-publish-rights
/>
<Callout
  tone="neutral"
  icon="fas fa-file-zipper"
  title={t('Install.Title')}
  text={t('Install.Text')}
  actionsPlacement="below"
  data-publish-install
>
  {#snippet actions()}
    <Button
      role="ghost"
      tag="a"
      href={MODULE_INSTALL_DOCS_URL}
      target="_blank"
      rel="noopener noreferrer"
      icon="fas fa-arrow-up-right-from-square"
      data-publish-install-docs=""
    >
      {t('Install.Docs')}<span class="visually-hidden"> {t('Install.NewTab')}</span>
    </Button>
  {/snippet}
</Callout>
