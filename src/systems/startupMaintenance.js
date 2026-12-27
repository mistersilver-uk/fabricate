import { SETTING_KEYS } from '../config/settings.js';
import { isPlainObject } from '../utils/scalars.js';

/**
 * The entity kinds each startup pass derives its "still valid" answer from, exported
 * so a test can read and extend it. Every pass is declared, even the keep-biased phantom-run prune.
 * `stalePreferences` is declared on the UNION (DOMAIN.md "Valid Id Basis").
 * `componentIdentityRemap` asks about CURRENCY: the `1.30.0` migration moves component
 * ids and the actor-side repair runs later in the same `ready` tick on the active GM alone, so the
 * two passes pruning against component ids declare it.
 */
export const STARTUP_PASS_ENTITY_KINDS = Object.freeze({
  craftingRuns: Object.freeze(['recipes', 'systems']),
  legacyInstantRuns: Object.freeze(['recipes']),
  salvageRuns: Object.freeze(['systems', 'components', 'componentIdentityRemap']),
  learnedRecipes: Object.freeze(['recipes']),
  stalePreferences: Object.freeze([
    'recipes',
    'systems',
    'components',
    'componentIdentityRemap',
    'gatheringTasks',
  ]),
});

/**
 * Every kind complete, since each class's corpus arrives as one read that returns all of it or
 * throws. The builder still requires each kind positively, so a typo omits the pass.
 */
export const WHOLE_CORPUS_ID_BASIS = Object.freeze({
  recipes: true,
  systems: true,
  components: true,
  gatheringTasks: true,
});

/** Each system's component ids by system id, the basis a salvage-keyed prune is checked against. */
export function componentIdsBySystem(systems) {
  return new Map(
    systems.map((system) => [
      system.id,
      new Set((system.components || []).map((component) => component.id)), // ratchet-exempt(world-scope): destructive-basis
    ])
  );
}

/**
 * Each system's stored gathering task ids by system id, disabled and switched-off tasks included,
 * from one read of the world's `gatheringConfig`, which every client holds. Null when that read
 * throws or holds no systems, so a client that cannot read the library prunes no `gathering:` key.
 */
export function gatheringTaskIdsBySystem(readConfig) {
  let config;
  try {
    config = readConfig();
  } catch {
    return null;
  }
  // The setting's default is `{}`: no library held here, rather than one holding no task.
  if (!isPlainObject(config?.systems)) return null;
  const systems = Object.entries(config.systems);
  return new Map(
    systems.map(([systemId, slice]) => [
      systemId,
      new Set((Array.isArray(slice?.tasks) ? slice.tasks : []).map((task) => task?.id)),
    ])
  );
}

/** The per-system ids a preference prune checks scoped keys against: components and tasks. */
export function preferenceIdBases(systems, getSetting) {
  return {
    validSalvageComponentsBySystem: componentIdsBySystem(systems),
    validGatheringTasksBySystem: gatheringTaskIdsBySystem(() =>
      getSetting(SETTING_KEYS.GATHERING_CONFIG)
    ),
  };
}

/**
 * The candidates (`[label, run, id]`; `id` keys the declarations, `label` is display text only)
 * whose id basis is known-complete, in order (`data-models/spec.md`
 * § Valid Id Basis). Pure, and it omits rather than throws, since `runStartupMaintenance` catches a
 * throw only after the destructive work landed. An undeclared pass, or a declared kind not
 * `=== true` in `basis`, is omitted and reported to `onOmit`. `mutationCleanupComposition.js`
 * calls it with its own `declarations`, so the two doors cannot drift.
 */
export function buildStartupPassList({
  candidates,
  basis,
  declarations = STARTUP_PASS_ENTITY_KINDS,
  onOmit = () => {},
} = {}) {
  const emitted = [];
  for (const candidate of candidates || []) {
    const [label, , id] = candidate || [];
    const declaredKinds = declarations?.[id];
    if (!Array.isArray(declaredKinds)) {
      onOmit({ id, label, incompleteKinds: [], undeclared: true });
      continue;
    }
    const incompleteKinds = declaredKinds.filter((kind) => basis?.[kind] !== true);
    if (incompleteKinds.length > 0) {
      onOmit({ id, label, incompleteKinds, undeclared: false });
      continue;
    }
    emitted.push(candidate);
  }
  return emitted;
}

/**
 * Run the passes in order, isolating each failure: every pass writes and may reject,
 * and one escaping the boot would leave the facade unready all session. Answers the failed labels.
 */
export async function runStartupMaintenance(passes, { log = console.error } = {}) {
  const failed = [];
  for (const [label, run] of passes || []) {
    try {
      await run();
    } catch (error) {
      failed.push(label);
      log(`Fabricate | Startup cleanup failed for ${label}; continuing.`, error);
    }
  }
  return failed;
}
