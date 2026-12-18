/** The harness options every `RecipeResultGroupCard` suite mounts with, and its controlled mount. */
import { resolve } from 'node:path';

import {
  RESULT_ROW_COMPILED_MODULES,
  RESULT_ROW_RAW_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  TYPEAHEAD_RUNE_MODULES,
} from './svelte-component-harness.js';

const CARD_PATH = 'src/ui/svelte/apps/manager/recipe/RecipeResultGroupCard.svelte';

/** `createMountedComponentHarness` options mounting the card, with every module its tree renders;
 *  each suite adds its own `tmpPrefix`. */
export const RESULT_CARD_HARNESS = Object.freeze({
  repoRoot: resolve(import.meta.dirname, '../..'),
  rawModules: [
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...RESULT_ROW_RAW_MODULES,
    'src/ui/model/complicationSummary.js',
    'src/ui/svelte/apps/manager/complicationVocabularies.js',
    'src/ui/svelte/apps/manager/recipe/setDrafts.js',
  ],
  runeModules: TYPEAHEAD_RUNE_MODULES,
  compiledModules: [
    ...SELECT_COMPILED_MODULES,
    ...RESULT_ROW_COMPILED_MODULES,
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/RowDisclosure.svelte',
    'src/ui/svelte/components/SortableList.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/apps/manager/ComplicationSummaryRow.svelte',
    'src/ui/svelte/apps/manager/StageComplicationList.svelte',
    'src/ui/svelte/apps/manager/ProgressiveStageList.svelte',
    // The set card and the routing line every result set draws.
    'src/ui/svelte/components/SetCard.svelte',
    'src/ui/svelte/components/RouteSources.svelte',
    CARD_PATH,
  ],
  componentPath: CARD_PATH,
});

/**
 * Mount the card controlled: every emitted group is recorded and fed back as its `group`. A recipe
 * card unless `extra` says otherwise; `surface: undefined` takes the card's own default.
 */
export async function mountResultCard(harness, results, { componentOptions, ...extra }) {
  const groups = [];
  const target = await harness.mount({
    group: { id: 'grp-1', name: 'Primary', results },
    componentOptions,
    surface: 'recipe',
    onChange: async (next) => {
      groups.push(next);
      await harness.setProps({ group: next });
    },
    ...extra,
  });
  return { target, groups };
}
