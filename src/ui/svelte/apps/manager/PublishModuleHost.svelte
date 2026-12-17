<!-- Svelte 5 runes mode -->
<!--
  Owns whether the Publish modal is open, and hands it the store's publish controller, the world's
  systems, the Publication Record and the discard confirmation. `show()` opens it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `store` | the admin store | — | `viewState`, `publishEnvironment`, `readPublications`, `planPublication`, `publishModule` |
  | `services` | the manager services | `null` | `confirmDialog` asks before a dismiss with edits; `copyReference` copies a reference and says so |
-->
<script>
  import { untrack } from 'svelte';

  import { escapeHtml } from '../../../../utils/html.js';
  import { PUBLISH_KEY } from '../../../model/publishModuleModel.js';
  import { localize, notifyError, notifyInfo } from '../../util/foundryBridge.js';

  import PublishModuleModal from './PublishModuleModal.svelte';

  let { store, services = null } = $props();

  const viewState = untrack(() => store?.viewState);
  const systems = $derived(($viewState?.systems ?? []).map(({ id, name }) => ({ id, name })));
  let session = $state(null);

  /** Open the modal, reading the environment and the Publication Record afresh. */
  export function show() {
    try {
      session = { environment: store.publishEnvironment(), records: store.readPublications() };
    } catch (error) {
      console.error('Fabricate | Publish as module could not open', error);
      notifyError(localize(`${PUBLISH_KEY}.Summary.PlanFailed`));
    }
  }

  async function confirmDiscard() {
    if (typeof services?.confirmDialog !== 'function') return true;
    return services.confirmDialog({
      title: localize(`${PUBLISH_KEY}.Discard.Title`),
      content: `<p>${escapeHtml(localize(`${PUBLISH_KEY}.Discard.Content`))}</p>`,
      yes: { label: localize(`${PUBLISH_KEY}.Discard.Confirm`) },
      no: { label: localize(`${PUBLISH_KEY}.Discard.Keep`) },
    });
  }
</script>

{#if session}
  <PublishModuleModal
    environment={session.environment}
    records={session.records}
    {systems}
    onPlan={(request) => store.planPublication(request)}
    onPublish={(request) => store.publishModule(request)}
    onClose={() => (session = null)}
    {confirmDiscard}
    notify={notifyInfo}
    copy={services?.copyReference ?? null}
  />
{/if}
