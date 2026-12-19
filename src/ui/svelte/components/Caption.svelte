<!--
  A control caption (`<Caption>` in `library.html`): one line of muted small text documenting the
  control directly above it, as what a player sees or why a press is refused. It says nothing about
  the world, which is a `Callout`'s standing statement, and it is not a mark. An import-free leaf.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `text` | string | `''` | Already localized, required by contract; an empty string draws the element with no text. |
  | `id` | string | `undefined` | The caption's own id, so a control can point `aria-describedby` at it; any other value writes none. |
  | `class` | class string | `''` | An extra class, appended to the caption's own. |

  Rest spread:
  - `{...rest}` lands on the `<p>`, written after `class`, for a `data-*` hook.

  Invariants:
  - The face is the library's `.k-hint` geometry, 10.5px on a 1.5 line, in `--fab-text-muted`
    rather than the specimen's subtle ink, which falls under the 4.5:1 small-text floor in six of
    seven palettes; `tests/components/published-caption-rendered.test.js` measures both in Chromium.
  - It sets its own margin to zero, so a host's paragraph rule cannot space it off its control.
-->
<script>
  let { text = '', id = undefined, class: extraClass = '', ...rest } = $props();

  const ownId = $derived(typeof id === 'string' && id.trim() !== '' ? id : undefined);
</script>

<p class={['fabricate-caption', extraClass]} id={ownId} {...rest}>{text}</p>

<style>
  .fabricate-caption {
    margin: 0;
    color: var(--fab-text-muted);
    font-family: var(--font-body, var(--font-primary, sans-serif));
    font-size: 10.5px;
    font-weight: 400;
    line-height: 1.5;
  }
</style>
