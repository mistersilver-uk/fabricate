// The content-box width at or below which the crafting layout shows one pane at a time. The
// container query in CraftingLayout.svelte states the same figure.
export const CRAFTING_NARROW_MAX = 960;

// An unmeasured box (width 0) is never narrow, so a view that has not laid out yet draws wide.
export const isNarrow = (width) => width > 0 && width <= CRAFTING_NARROW_MAX;
