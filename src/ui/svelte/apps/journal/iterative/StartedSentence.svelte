<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a run of text, no member and no control, shared by the workpiece caption, the run notice's evidence and the recipe Preview rather than offered as a vocabulary member -->
<!--
  A "Started with" sentence (issue 3088): `startedSentence`'s text before and after its counters,
  each counter its own node, a contributing one marked `data-start-part` with its counter id.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `started` | `{ before, after, rows: [{ counterId, text, parts, lead }] }` | required | The split sentence; `lead` is the separator drawn before a row. |
-->
<script>
  let { started } = $props();
</script>

<span data-iterative-started-with=""
  >{started.before}{#each started.rows as row (row.counterId)}{row.lead}<span
      data-start-part={row.parts ? row.counterId : undefined}>{row.text}</span
    >{/each}{started.after}</span
>
