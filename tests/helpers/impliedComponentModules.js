// Modules a component needs that no suite's list repeats, so the harness adds them beside it: the
// one shared focus-tooltip lifecycle for its users (issue 2868; `ListRow`'s, issue 3013, with the
// tooltip context's key) and `Chip`'s root frame (issue 2317).
const COMPONENTS = 'src/ui/svelte/components';
const FOCUS_TOOLTIP_MODULE = 'src/ui/svelte/util/focusTooltip.svelte.js';
const CHIP_FRAME_MODULE = `${COMPONENTS}/ChipFrame.svelte`;
const RUN_DETAIL = 'src/ui/svelte/apps/journal/RunDetail.svelte';
const HEADER_META_MODULE = 'src/ui/svelte/apps/journal/journalHeaderMeta.js';
export const IMPLIED_MODULES = Object.freeze(
  new Map([
    ...['Button', 'IconButton', 'Stepper'].map((name) => [
      `${COMPONENTS}/${name}.svelte`,
      [FOCUS_TOOLTIP_MODULE],
    ]),
    [`${COMPONENTS}/ListRow.svelte`, [FOCUS_TOOLTIP_MODULE, 'src/ui/svelte/util/appLocalizer.js']],
    [`${COMPONENTS}/Chip.svelte`, [CHIP_FRAME_MODULE]],
    [RUN_DETAIL, [HEADER_META_MODULE]],
  ])
);
