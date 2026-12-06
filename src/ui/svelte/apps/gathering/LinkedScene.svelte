<!-- Svelte 5 runes mode -->
<!--
  LinkedScene renders the gathering environment's linked scene inside an inspector
  card (the gathering detail's scene banner and the event detail): a rectangular scene thumbnail next to the scene name, plus either a
  "View Scene" button (when the player is allowed to navigate there) or a "Wait
  until the GM activates the linked scene" hint.

  Scene display metadata is resolved CLIENT-SIDE from the sceneUuid via Foundry's
  fromUuid() (the engine listing only carries the uuid) using the shared
  sceneDocumentImage helper; navigation uses the shared viewScene() bridge
  (scene.view(), the player-safe call). canView is derived from the scene's
  player permission.

  Two failures are surfaced rather than swallowed, and they are kept apart from each other and
  from the ordinary refusal:

   - the uuid does not resolve. A cleared placeholder would render a nameless card with a map
     glyph, indistinguishable from a scene that simply has no name yet, so the broken link has
     its own sentence.
   - the permission check itself throws. `playerCanView` returns a three-outcome result, so
     "you may not view this scene" and "asking the question failed" are different outcomes,
     and the failure has its own sentence and its own hook rather than being reported as the
     GM not having activated the scene.
-->
<script>
  import Well from '../../components/Well.svelte';
  import { localize, viewScene } from '../../util/foundryBridge.js';
  import { sceneDocumentImage } from '../../util/sceneImages.js';

  let { sceneUuid = '', services = null } = $props();

  let sceneName = $state('');
  let sceneThumb = $state('');
  let canView = $state(false);
  // The scene uuid did not resolve at all.
  let sceneUnresolved = $state(false);
  // The scene resolved and the PERMISSION QUESTION failed, which is not the same thing as
  // being told no.
  let permissionUnknown = $state(false);

  /**
   * Whether this player may view the scene, as THREE outcomes rather than a boolean.
   *
   * `permitted: false, failed: false` is the ordinary refusal — the GM has not shared the
   * scene. `failed: true` is the check itself throwing or being absent, which the caller
   * reports differently, because telling a player to "wait for the GM" when the question was
   * never actually answered sends them to the wrong person.
   *
   * @param {object|null} doc The resolved Scene document.
   * @returns {{ permitted: boolean, failed: boolean }} The outcome.
   */
  function playerCanView(doc) {
    if (typeof doc?.testUserPermission !== 'function') return { permitted: false, failed: true };
    try {
      const user = globalThis.game?.user ?? null;
      const limited = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.LIMITED ?? 'LIMITED';
      return { permitted: doc.testUserPermission(user, limited) === true, failed: false };
    } catch (_err) {
      return { permitted: false, failed: true };
    }
  }

  $effect(() => {
    const uuid = String(sceneUuid || '').trim();
    sceneName = '';
    sceneThumb = '';
    canView = false;
    sceneUnresolved = false;
    permissionUnknown = false;
    if (!uuid || typeof globalThis.fromUuid !== 'function') return;
    let cancelled = false;
    Promise.resolve(globalThis.fromUuid(uuid))
      .then((doc) => {
        if (cancelled) return;
        if (!doc) {
          // A uuid that resolves to NOTHING is the same broken link as a uuid that throws,
          // and it used to fall through to the cleared placeholder just as quietly.
          sceneUnresolved = true;
          return;
        }
        sceneName = String(doc.name || '');
        sceneThumb = sceneDocumentImage(doc) || '';
        const access = playerCanView(doc);
        canView = access.permitted;
        permissionUnknown = access.failed;
      })
      .catch(() => {
        if (cancelled) return;
        sceneUnresolved = true;
      });
    return () => {
      cancelled = true;
    };
  });

  async function handleView() {
    const uuid = String(sceneUuid || '').trim();
    if (!uuid) return;
    if (typeof services?.viewScene === 'function') {
      await services.viewScene(uuid);
      return;
    }
    await viewScene(uuid);
  }
</script>

<Well data-gathering-scene="">
  <div class="gathering-linked-scene">
    <span class="gathering-linked-scene-thumb-wrap">
      {#if sceneThumb}
        <img class="gathering-linked-scene-thumb" src={sceneThumb} alt="" />
      {:else}
        <span class="gathering-linked-scene-thumb is-fallback" aria-hidden="true">
          <i class="fas fa-map"></i>
        </span>
      {/if}
    </span>

    <span class="gathering-linked-scene-copy">
      <span class="gathering-linked-scene-label">
        <i class="fas fa-location-dot" aria-hidden="true"></i>
        {localize('FABRICATE.App.Gathering.Detail.LinkedSceneHeading')}
      </span>
      <span class="gathering-linked-scene-name" title={sceneName}>{sceneName}</span>
    </span>

    {#if canView}
      <button
        type="button"
        class="gathering-linked-scene-visit"
        data-gathering-scene-visit
        onclick={(event) => {
          event.stopPropagation();
          handleView();
        }}
      >
        <i class="fas fa-location-arrow" aria-hidden="true"></i>
        {localize('FABRICATE.App.Gathering.Detail.SceneVisit')}
      </button>
    {:else if permissionUnknown}
      <p class="gathering-linked-scene-wait is-fault" data-gathering-scene-permission-unknown>
        {localize('FABRICATE.App.Gathering.Detail.ScenePermissionUnknown')}
      </p>
    {:else if sceneUnresolved}
      <!--
        The broken-link sentence lives in the wait slot, not the name slot.

        `.gathering-linked-scene-name` is `overflow:hidden; text-overflow:ellipsis;
        white-space:nowrap` in about 165px, so a 70-character sentence there would clip to "This
        linked scene coul…" with no `title` to carry the actionable half. The wait slot wraps,
        so the whole sentence renders and no tooltip has to stand in for it.

        It is also a branch of the same `{#if}` as the wait line. `sceneUnresolved` leaves
        `canView` and `permissionUnknown` both false, so a fault rendered beside the `{:else}`
        would show the wait line too and report a broken link as a scene the GM has not activated
        yet, which sends the player to the wrong action.
      -->
      <p class="gathering-linked-scene-wait is-fault" data-gathering-scene-unresolved>
        {localize('FABRICATE.App.Gathering.Detail.SceneUnresolved')}
      </p>
    {:else}
      <p class="gathering-linked-scene-wait" data-gathering-scene-wait>
        {localize('FABRICATE.App.Gathering.Detail.SceneWait')}
      </p>
    {/if}
  </div>
</Well>

<style>
  .gathering-linked-scene {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .gathering-linked-scene-thumb-wrap {
    flex: 0 0 auto;
  }

  .gathering-linked-scene-copy {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2xs);
  }

  .gathering-linked-scene-label {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-1);
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: var(--fab-text-muted);
  }

  .gathering-linked-scene-label i {
    font-size: 10px;
  }

  .gathering-linked-scene-thumb {
    display: block;
    width: 84px;
    height: 56px;
    border-radius: 9px;
    object-fit: cover;
    background: var(--fab-surface-raised);
  }

  .gathering-linked-scene-thumb.is-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--fab-text-muted);
  }

  .gathering-linked-scene-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }

  /* The two surfaced faults take the danger ink and nothing else: each renders in the slot the
     ordinary line for that branch occupies, so neither adds a box.

     Both are in the wait slot on purpose. `.gathering-linked-scene-name` above is `nowrap` with
     an ellipsis and no `title` on that branch — see the comment on the branch itself. The wait
     slot wraps, so a fault sentence can grow the row by a line rather than being clipped
     mid-word. */
  .gathering-linked-scene-wait.is-fault {
    color: var(--fab-danger-text);
  }

  .gathering-linked-scene-visit {
    flex: 0 0 auto;
    margin-left: auto;
    appearance: none;
    -webkit-appearance: none;
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-chip);
    height: 30px;
    padding: 0 var(--fab-space-3);
    border: 1px solid var(--fab-border);
    border-radius: 7px;
    background: var(--fab-surface-soft);
    color: var(--fab-text);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .gathering-linked-scene-visit:hover {
    border-color: var(--fab-border-strong);
    background: var(--fab-surface-raised);
  }

  .gathering-linked-scene-visit:focus-visible {
    outline: 2px solid var(--fab-accent);
    outline-offset: 2px;
  }

  .gathering-linked-scene-wait {
    flex: 0 1 auto;
    margin: 0 0 0 auto;
    max-width: 45%;
    text-align: right;
    font-size: 12px;
    color: var(--fab-text-muted);
    font-style: italic;
  }
</style>
