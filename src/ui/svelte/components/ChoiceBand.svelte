<!--
  One Choose one band: a choice group's options drawn at once as fixed-height frames of read-only
  slot tiles joined by `+`, of which exactly one is chosen. Every word is the caller's.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `frames` | `{ id, label, foot, footDetail?, short, tiles }[]` | `[]` | `label` is the frame's whole accessible reading and `foot` its visible state line; `tiles` are `{ key, name, art?, icon?, tint?, pip, short }`. |
  | `chosenId` | frame id | `''` | The chosen frame. The caller owns it; a frame id that names no frame chooses none. |
  | `locked` | boolean | `false` | Draws every frame as a labelled image, and dims every frame but the chosen one. |
  | `label` / `hint` / `orLabel` | localized strings | `''` | The band's kicker, the hint beside it, and the separator drawn between frames. |

  Callbacks:
  - `onChange(frameId)` — a frame was pressed, Space or Enter included; pressing the chosen one
    fires too, so the caller decides whether it is a no-op.

  Rest spread:
  - `class` and `{...rest}` land on the band's root `section`.

  Invariants:
  - Manual activation: arrows, Home and End move focus among the frames and choose nothing; the
    one tab stop sits on the chosen frame.
  - A short frame stays pressable, carries no `aria-disabled`, and is described by its foot.
  - A frame's state changes its border, fill and outline only, never its size or position.
  - Pinned by `tests/components/choice-band-mounted.test.js`.
-->
<script>
  import Kicker from './Kicker.svelte';
  import SlotTile from './SlotTile.svelte';

  let {
    frames = [],
    chosenId = '',
    locked = false,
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
  const footId = (index) => `${uid}-foot-${index}`;

  const STEPS = Object.freeze({
    ArrowDown: () => 1,
    ArrowUp: () => -1,
    ArrowRight: (dir) => (dir === 'rtl' ? -1 : 1),
    ArrowLeft: (dir) => (dir === 'rtl' ? 1 : -1),
  });

  function roam(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const frame = event.currentTarget;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) frame.click();
      return;
    }
    const step = Object.hasOwn(STEPS, event.key) ? STEPS[event.key] : null;
    if (!step && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const radios = [...frame.closest('[role="radiogroup"]').querySelectorAll('[role="radio"]')];
    const at = radios.indexOf(frame);
    const next = step
      ? radios[(at + step(getComputedStyle(frame).direction) + radios.length) % radios.length]
      : radios.at(event.key === 'Home' ? 0 : -1);
    next?.focus();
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
  <span class="fab-choice-band-foot" id={footId(index)} data-choice-band-foot>
    <span class="fab-choice-band-foot-line">{frame.foot}</span>
    {#if frame.footDetail}
      <span class="fab-choice-band-foot-detail">{frame.footDetail}</span>
    {/if}
  </span>
{/snippet}

<section
  class={['fab-choice-band', extraClass]}
  class:is-locked={locked}
  role={locked ? 'group' : 'radiogroup'}
  aria-label={label || undefined}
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
      {#if index > 0}<span class="fab-choice-band-or" aria-hidden="true">{orLabel}</span>{/if}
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
          aria-describedby={frame.short === true ? footId(index) : undefined}
          tabindex={frame.id === tabStop ? 0 : -1}
          data-keyboard-focus="true"
          data-choice-band-frame={frame.id}
          data-frame-state={frame.short === true ? 'short' : 'ready'}
          onclick={() => onChange?.(frame.id)}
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
    color: var(--fab-text-subtle);
    font-size: 8.5px;
    font-weight: 600;
    letter-spacing: 0.11em;
    text-transform: uppercase;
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

  .fab-choice-band-frame.is-short {
    border-color: var(--fab-danger-border);
  }

  .fab-choice-band-frame.is-chosen:not(.is-short) {
    border-color: var(--fab-accent-border);
    background: var(--fab-surface-active);
  }

  button.fab-choice-band-frame.is-chosen {
    outline: 2px solid var(--fab-accent);
    outline-offset: 2px;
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
