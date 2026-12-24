<!--
  A card headed by its own `title` snippet, the row's `heading` text, so the title is the card's
  heading at the row's `headingLevel` rather than a heading drawn in the body.
-->
<script>
  let { component: Specimen, props = {}, heading = '' } = $props();
</script>

{#snippet title()}{heading}{/snippet}

<Specimen {...props} {title} />
