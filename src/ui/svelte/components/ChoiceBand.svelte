<!--
  One Choose one band: a choice group's options drawn at once as fixed-height frames of read-only
  slot tiles joined by `+`, of which exactly one is chosen. Every word is the caller's.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `frames` | `{ id, label, foot, footDetail?, short, tiles }[]` | `[]` | `label` is the frame's whole accessible reading, `foot` its visible state line and `footDetail` the line describing it; `tiles` are `{ key, name, art?, icon?, tint?, pip, short }`. |
  | `chosenId` | frame id | `''` | The chosen frame. The caller owns it; a frame id that names no frame chooses none. |
  | `locked` | boolean | `false` | Draws every frame as a labelled image, and dims every frame but the chosen one. |
  | `busy` | boolean | `false` | A command is pending: the band is `aria-busy`, still a radiogroup, and ignores presses. |
  | `label` / `hint` / `orLabel` | localized strings | `''` | The band's kicker and accessible name, the hint beside it, and the separator drawn between frames. |

  Callbacks:
  - `onChange(frameId)` — a frame was pressed, Space or Enter included; pressing the chosen one
    fires too, so the caller decides whether it is a no-op.

  Rest spread:
  - `class` and `{...rest}` land on the band's root `section`.

  Invariants:
  - Manual activation: arrows, Home and End move focus among the frames and choose nothing; the
    one tab stop sits on the chosen frame.
  - A short frame stays pressable, carries no `aria-disabled`, and is described by its foot detail.
  - Choosing changes a frame's border, fill and outline only, never its size or position; the
    chosen fill, not the outline, is what tells the chosen frame from the focused one.
  - Pinned by `tests/components/choice-band-mounted.test.js`.
-->
<script>
  import Kicker from './Kicker.svelte';
  import SlotTile from './SlotTile.svelte';
  import { roamRadios } from '../util/manualRadioRoam.js';

  let {
    frames = [],
    chosenId = '',
    locked = false,
    busy = false,
    label = '',
    hint = '',
    orLabel = '',
    onChange = null,
    class: extraClass = '',
    ...rest
  } = $props();

  const uid = $props.id();
  const items = $derived(Array.isArray(frames) ? frames : []);
  const tabStop = $derived(items.some((frame) => frame.id === chosenId) ? chosenId : items[0]?.id);
  const detailId = (index) => `${uid}-detail-${index}`;

  function roam(event) {
    const group = event.currentTarget.closest('[role="radiogroup"]');
    roamRadios(event, [...group.querySelectorAll('[role="radio"]')]);
  }

  function press(frameId) {
    if (!busy) onChange?.(frameId);
  }
</script>

{#snippet face(frame, index)}
  <span class="fab-choice-band-tiles" aria-hidden="true">
    {#each frame.tiles as tile, tileIndex (tile.key)}
      {#if tileIndex > 0}<span class="fab-choice-band-join">+</span>{/if}
      <SlotTile
        label={tile.name}
        art={tile.art || ''}
        icon={tile.icon || ''}
        tint={tile.tint || ''}
        state={tile.short ? 'short' : 'met'}
        pip={tile.pip || ''}
      />
    {/each}
  </span>
  <span class="fab-choice-band-foot" data-choice-band-foot>
    <span class="fab-choice-band-foot-line">{frame.foot}</span>
    {#if frame.footDetail}
      <span class="fab-choice-band-foot-detail" id={detailId(index)}>{frame.footDetail}</span>
    {/if}
  </span>
{/snippet}

<section
  class={['fab-choice-band', extraClass]}
  class:is-locked={locked}
  class:is-busy={busy && !locked}
  role={locked ? 'group' : 'radiogroup'}
  aria-label={label || undefined}
  aria-busy={(busy && !locked) || undefined}
  data-choice-band
  {...rest}
>
  <div class="fab-choice-band-heading">
    <Kicker as="span" tone={locked ? 'default' : 'accent'}>{label}</Kicker>
    {#if hint}<span class="fab-choice-band-hint">{hint}</span>{/if}
  </div>
  <div class="fab-choice-band-frames">
    {#each items as frame, index (frame.id)}
      {@const chosen = frame.id === chosenId}
      {#if index > 0}
        <span class="fab-choice-band-or" aria-hidden="true"
          ><Kicker as="span">{orLabel}</Kicker></span
        >
      {/if}
      {#if locked}
        <div
          class="fab-choice-band-frame"
          class:is-chosen={chosen}
          class:is-short={frame.short === true && chosen}
          class:is-unused={!chosen}
          role="img"
          aria-label={frame.label}
          data-choice-band-frame={frame.id}
          data-frame-state={chosen ? 'chosen' : 'unused'}
        >
          {@render face(frame, index)}
        </div>
      {:else}
        <button
          type="button"
          class="fab-choice-band-frame"
          class:is-chosen={chosen}
          class:is-short={frame.short === true}
          role="radio"
          aria-checked={chosen}
          aria-label={frame.label}
          aria-describedby={frame.footDetail ? detailId(index) : undefined}
          tabindex={frame.id === tabStop ? 0 : -1}
          data-keyboard-focus="true"
          data-choice-band-frame={frame.id}
          data-frame-state={frame.short === true ? 'short' : 'ready'}
          onclick={() => press(frame.id)}
          onkeydown={roam}
        >
          {@render face(frame, index)}
        </button>
      {/if}
    {/each}
  </div>
</section>

<style>
  .fab-choice-band {
    display: grid;
    gap: var(--fab-space-2);
    padding: var(--fab-space-2) var(--fab-space-3) var(--fab-space-3);
    border: 1px dashed var(--fab-accent-border);
    border-radius: 11px;
  }

  .fab-choice-band.is-locked {
    border-style: solid;
    border-color: var(--fab-border);
  }

  .fab-choice-band-heading {
    display: flex;
    align-items: baseline;
    gap: var(--fab-space-2);
    min-height: 20px;
  }

  .fab-choice-band-hint {
    color: var(--fab-text-subtle);
    font-size: 10.5px;
    line-height: 1.5;
  }

  .fab-choice-band-frames {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .fab-choice-band-or {
    display: flex;
    align-items: center;
  }

  /* The height is a floor, not a box: a frame wider than its band wraps its tiles and grows. */
  .fab-choice-band-frame {
    display: grid;
    box-sizing: border-box;
    grid-template-rows: minmax(84px, auto) 28px;
    gap: var(--fab-space-1);
    min-width: 128px;
    max-width: 100%;
    min-height: 136px;
    margin: 0;
    padding: var(--fab-space-3) var(--fab-space-2) var(--fab-space-chip);
    border: 1px solid var(--fab-border-strong);
    border-radius: 11px;
    background: var(--fab-bg-1);
    color: inherit;
    font: inherit;
    text-align: center;
  }

  button.fab-choice-band-frame {
    cursor: pointer;
  }

  .is-busy button.fab-choice-band-frame {
    cursor: progress;
  }

  button.fab-choice-band-frame:not(.is-chosen):hover {
    background: var(--fab-surface-raised);
  }

  .fab-choice-band-frame.is-short {
    border-color: var(--fab-danger-border);
  }

  .fab-choice-band-frame.is-chosen {
    background: var(--fab-surface-active);
  }

  .fab-choice-band-frame.is-chosen:not(.is-short) {
    border-color: var(--fab-accent-border);
  }

  button.fab-choice-band-frame.is-chosen {
    outline: 2px solid var(--fab-accent);
    outline-offset: 2px;
  }

  /* The module focus ring repeats the chosen outline, so focus on the chosen frame thickens it to
     a 4px band hugging the frame, as a pressed SlotTile does. */
  button.fab-choice-band-frame.is-chosen:focus-visible {
    outline-width: 4px;
    outline-offset: 0;
  }

  .fab-choice-band-frame.is-unused {
    border-color: var(--fab-border);
    opacity: 0.5;
  }

  .fab-choice-band-tiles {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: center;
    gap: var(--fab-space-chip);
  }

  .fab-choice-band-join {
    display: flex;
    align-items: center;
    height: 56px;
    color: var(--fab-text-subtle);
    font-size: 13px;
  }

  .fab-choice-band-foot {
    display: grid;
    align-content: start;
    overflow: hidden;
    font-size: 10px;
    line-height: 14px;
  }

  /* A ready frame's foot toggles between its two state words as the choice moves, so it never sizes
     the frame; a short frame's foot reads the same chosen or not, and may. */
  .fab-choice-band-frame:not(.is-short) .fab-choice-band-foot {
    contain: inline-size;
  }

  .fab-choice-band-foot-line {
    overflow: hidden;
    color: var(--fab-text-subtle);
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .is-chosen .fab-choice-band-foot-line {
    color: var(--fab-accent-text);
  }

  .is-short .fab-choice-band-foot-line {
    color: var(--fab-danger-text);
  }

  .fab-choice-band-foot-detail {
    overflow: hidden;
    color: var(--fab-text-subtle);
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
