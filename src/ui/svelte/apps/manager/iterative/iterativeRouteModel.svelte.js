/**
 * The iterative library's route state: which Counter row is open, the Crafting Action the editor
 * stages, the Sessions screen's table, each with its route-exit guard, and what the recipe and
 * action editors read about the recipe's issues and the active runs. Every input is a thunk read
 * at call time.
 */
import { worldMaterialBasisOf } from '../../../../../systems/iterative/worldMaterialBasis.js';
import { iterativeLibraryVersionUnsupported } from '../../../../../systems/normalize/iterativeLibrary.js';
import { arrayOrEmpty } from '../../../../../utils/scalars.js';
import { createActionsBrowserState } from '../../../../model/managerBrowserViewState.js';

import { circumstanceUses } from './circumstanceUses.js';
import { createIterativeActionDraft } from './iterativeActionDraft.svelte.js';
import { createIterativeCounterRoute } from './iterativeCounterRoute.svelte.js';
import {
  confirmActionDelete,
  confirmCircumstanceDelete,
  confirmRecipeValueDelete,
  confirmStatusDelete,
} from './iterativeDeleteConfirm.js';
import { actionIssueCounts, actionUses, recipeValueUses } from './iterativeLibraryModel.js';
import { createIterativeRecipeReads } from './iterativeRecipeReads.svelte.js';
import { createIterativeSessionsRoute } from './iterativeSessionsRoute.svelte.js';
import { sessionsCount } from './sessionsRailCount.js';

/** Read-only accessors for `reads`, each a thunk, so the model hands out live values. */
const accessors = (reads) =>
  Object.fromEntries(Object.entries(reads).map(([name, get]) => [name, { get, enumerable: true }]));

/** Confirms with where the staged action is named, then deletes it; answers whether it did. */
async function deleteStagedAction({ staged, section, services, text, uses }) {
  if (!staged.draft?.id) return false;
  const { id, label } = staged.draft;
  const confirmed = await confirmActionDelete({
    confirmDialog: services()?.confirmDialog,
    text,
    action: { id, label },
    uses: uses(id),
  });
  if (!confirmed || !(await section().deleteAction(id))) return false;
  staged.clear();
  return true;
}

/** The Sessions screen's writes to statuses, every-session effects, circumstances, Action Adjustments and Recipe Values, over the library section. */
function sessionsLibraryHandlers({ section, services, text, library, recipes }) {
  return {
    ...circumstancesHandlers({ section, services, text, library, recipes }),
    ...actionAdjustmentHandlers({ section, services, text, library, recipes }),
    addStatus: () => section()?.addStatus(),
    updateStatus: (id, patch) => section()?.updateStatus(id, patch) ?? false,
    reorderStatuses: (from, to) => section()?.reorderStatuses(from, to) ?? false,
    /** Confirms with where `status` is used, then deletes it; answers whether it did. */
    deleteStatus: async (status, uses) => {
      const confirmed = await confirmStatusDelete({
        confirmDialog: services()?.confirmDialog,
        text,
        status,
        uses,
      });
      return confirmed && ((await section()?.deleteStatus(status.id)) ?? false);
    },
    addEverySession: () => section()?.addEverySession(),
    updateEverySession: (id, patch) => section()?.updateEverySession(id, patch) ?? false,
    reorderEverySession: (from, to) => section()?.reorderEverySession(from, to) ?? false,
    deleteEverySession: (id) => section()?.deleteEverySession(id) ?? false,
  };
}

/** The Adjustments and Recipe values cards' writes; a recipe value's delete confirms with its uses. */
function actionAdjustmentHandlers({ section, services, text, library, recipes }) {
  return {
    addActionAdjustment: () => section()?.addActionAdjustment(),
    updateActionAdjustment: (id, patch) => section()?.updateActionAdjustment(id, patch) ?? false,
    reorderActionAdjustments: (from, to) => section()?.reorderActionAdjustments(from, to) ?? false,
    deleteActionAdjustment: (id) => section()?.deleteActionAdjustment(id) ?? false,
    addRecipeValue: () => section()?.addRecipeValue(),
    updateRecipeValue: (id, patch) => section()?.updateRecipeValue(id, patch) ?? false,
    reorderRecipeValues: (from, to) => section()?.reorderRecipeValues(from, to) ?? false,
    /** Confirms with every amount reading `recipeValue` and step setting it, then deletes it. */
    deleteRecipeValue: async (recipeValue, components = []) => {
      const confirmed = await confirmRecipeValueDelete({
        confirmDialog: services()?.confirmDialog,
        text,
        recipeValue,
        uses: recipeValueUses(library(), recipes(), recipeValue.id, components),
      });
      return confirmed && ((await section()?.deleteRecipeValue(recipeValue.id)) ?? false);
    },
  };
}

/** The component editor's Starting counters writes over the library section. */
const componentRulesHandlers = (section) => ({
  setComponentRules: (componentId, rules) =>
    section()?.setComponentRules(componentId, rules) ?? false,
});

/** The Circumstances card's writes over the library section; a delete confirms with where the circumstance is named. */
function circumstancesHandlers({ section, services, text, library, recipes }) {
  return {
    setCircumstancesEnabled: (on) => section()?.setCircumstancesEnabled(on) ?? false,
    updateCircumstances: (patch) => section()?.updateCircumstances(patch) ?? false,
    addCircumstance: () => section()?.addCircumstance(),
    updateCircumstance: (id, patch) => section()?.updateCircumstance(id, patch) ?? false,
    reorderCircumstances: (from, to) => section()?.reorderCircumstances(from, to) ?? false,
    /** Confirms with where `circumstance` is named, then deletes it; answers whether it did. */
    deleteCircumstance: async (circumstance) => {
      const confirmed = await confirmCircumstanceDelete({
        confirmDialog: services()?.confirmDialog,
        text,
        circumstance,
        uses: circumstanceUses(library(), recipes(), circumstance.id),
      });
      return confirmed && ((await section()?.deleteCircumstance(circumstance.id)) ?? false);
    },
  };
}

/** The Sessions screen's lists, and the rail count over them; a library newer than this build lists nothing and draws no count. */
function createSessionLists({ library, unsupported }) {
  const statuses = $derived(unsupported() ? [] : arrayOrEmpty(library()?.statuses));
  const everySession = $derived(unsupported() ? [] : arrayOrEmpty(library()?.everySession));
  const circumstances = $derived(unsupported() ? null : (library()?.circumstances ?? null));
  const actionAdjustments = $derived(
    unsupported() ? [] : arrayOrEmpty(library()?.actionAdjustments)
  );
  const recipeValues = $derived(unsupported() ? [] : arrayOrEmpty(library()?.recipeValues));
  const navCounts = $derived({
    counterCount: unsupported() ? null : arrayOrEmpty(library()?.counters).length,
    actionCount: unsupported() ? null : arrayOrEmpty(library()?.actions).length,
    sessionsCount: unsupported() ? null : sessionsCount(library()),
  });
  // Thunks for the route model's read-only accessors.
  return {
    statuses: () => statuses,
    everySession: () => everySession,
    circumstances: () => circumstances,
    actionAdjustments: () => actionAdjustments,
    recipeValues: () => recipeValues,
    navCounts: () => navCounts,
    counterCount: () => navCounts.counterCount,
    actionCount: () => navCounts.actionCount,
  };
}

/**
 * The handlers that open the Checks, Counters, Sessions and Character prerequisites routes, and a
 * component's rules editor, which is `undefined` when the shell gave no opener.
 */
const routeOpeners = (setView, editComponent) => ({
  openComponent: editComponent && ((id) => editComponent(id)),
  openChecks: () => setView('checks'),
  openPrerequisites: () => setView('world-prerequisites'),
  openCounters: () => setView('iterative-counters'),
  openSessions: () => setView('iterative-sessions'),
});

/** The route-exit guard of a dirty staged action, in the shape the shell's confirm-discard chain reads. */
const actionExitGuard = ({ staged, section, currentView }) => ({
  active: () => currentView() === 'iterative-action-edit',
  isDirty: () => staged.isDirty,
  confirm: () => section()?.confirmDiscardDirtyActionDraft(),
  finish: async (action) => {
    if (action === 'cancel' || action === false) return false;
    if (action === 'save') return (await staged.save()) !== false;
    staged.clear();
    return true;
  },
});

/** The Crafting Action editor's handlers over the staged draft: open, copy, delete, save and leave. */
function stagedActionHandlers({ staged, section, setView, actions, deleteStaged }) {
  const openAction = (id) => {
    const action = actions().find((entry) => entry.id === id);
    if (action) setView('iterative-action-edit', () => staged.begin(action));
  };
  async function duplicateAction() {
    if (!staged.draft?.id || staged.isDirty) return false;
    const id = await section().duplicateAction(staged.draft.id);
    if (id) openAction(id);
    return Boolean(id);
  }
  return {
    openAction,
    duplicateAction,
    deleteAction: deleteStaged,
    saveAction: staged.save,
    editAction: staged.edit,
    startNewAction: () =>
      setView('iterative-action-edit', () => staged.begin(section().newActionDraft())),
    backToActions: () => setView('iterative-actions'),
  };
}

/** Thunks for the staged action's read-only accessors. */
const stagedReads = (staged) => ({
  actionDraft: () => staged.draft,
  actionSaving: () => staged.saving,
  isNewAction: () => staged.isNew,
  isActionDirty: () => staged.isDirty,
  hasEditableAction: () => staged.hasEditable,
  actionIssues: () => staged.issues,
  actionBlockingIssues: () => staged.blockingIssues,
  actionHeading: () => staged.heading,
});

/**
 * What a material may name: the projection's components and the shell's world ladder, each only
 * when it is carried, so readiness and the editor's marks judge one basis (`worldMaterialBasisOf`);
 * and the Character Prerequisite union the start refusal reads, which the projection cannot show.
 */
function createMaterialReads({ selectedSystem, viewState, services }) {
  const prerequisites = createPrerequisiteReads({ selectedSystem, viewState, services });
  const components = $derived(selectedSystem()?.managedItemOptions);
  const units = $derived(viewState()?.worldCurrency?.units);
  const references = $derived({
    components: Array.isArray(components) ? components : undefined,
    currencyUnits: Array.isArray(units) ? units : undefined,
    characterPrerequisites: prerequisites.characterPrerequisites,
  });
  const basis = $derived(worldMaterialBasisOf(selectedSystem(), references));
  return {
    get references() {
      return references;
    },
    prerequisites,
    // The route's own reads: the choice group's catalogues and the basis its marks judge against.
    reads: {
      componentOptions: () => references.components ?? [],
      currencyUnits: () => references.currencyUnits ?? [],
      currencyEnabled: () => basis.currencyEnabled,
      materialBasis: () => basis,
    },
  };
}

/**
 * The Character Prerequisite union the start refusal reads, from the services because the
 * projected system drops its legacy copy, re-read when the store republishes; and each player
 * character's judgment of a staged recipe's prerequisites.
 */
function createPrerequisiteReads({ selectedSystem, viewState, services }) {
  const characterPrerequisites = $derived.by(() => {
    viewState();
    return arrayOrEmpty(services()?.getCharacterPrerequisiteLibrary?.(selectedSystem()?.id));
  });
  return {
    get characterPrerequisites() {
      return characterPrerequisites;
    },
    attemptRoster: (recipe) => {
      viewState();
      return arrayOrEmpty(services()?.getRecipeAttemptRoster?.(selectedSystem()?.id, recipe));
    },
  };
}

/**
 * @param {object} seams
 * @param {() => object} seams.store The admin store, whose `iterative` member does every write.
 * @param {() => object|null} seams.selectedSystem The projected system.
 * @param {() => string} seams.currentView The routed view token.
 * @param {() => unknown} seams.viewState Read to re-derive when the store republishes.
 * @param {(view: string, onEnter?: () => void) => void} seams.setView Guarded navigation.
 * @param {() => object} seams.services The manager services, of which this reads
 *   `confirmDialog`, `getCharacterPrerequisiteLibrary` and `getRecipeAttemptRoster`.
 * @param {(componentId: string) => void} [seams.editComponent] Opens a component's rules editor.
 * @param {Function} seams.text `(key, fallback)` localizer.
 */
export function createIterativeRouteModel({
  store,
  selectedSystem,
  currentView,
  viewState,
  setView,
  services,
  editComponent,
  text,
}) {
  // The browser's search, filters and page outlive the editor round trip and are never persisted.
  const actionsBrowse = $state(createActionsBrowserState());
  const section = () => store()?.iterative;
  const counterRoute = createIterativeCounterRoute({ section, setView, services, text });
  const library = $derived(selectedSystem()?.iterative ?? null);
  const unsupported = $derived(iterativeLibraryVersionUnsupported(library));
  const counters = $derived(unsupported ? [] : arrayOrEmpty(library?.counters));
  const actions = $derived(unsupported ? [] : arrayOrEmpty(library?.actions));
  const sessionLists = createSessionLists({
    library: () => library,
    unsupported: () => unsupported,
  });
  const recipes = $derived.by(() => {
    viewState();
    return section()?.systemRecipes?.() ?? [];
  });
  const inputs = createMaterialReads({ selectedSystem, viewState, services });
  const issueCounts = $derived(
    unsupported || !selectedSystem()
      ? { blocking: new Map(), all: new Map() }
      : actionIssueCounts(selectedSystem(), recipes, inputs.references)
  );
  const staged = createIterativeActionDraft({
    selectedSystem,
    library: () => (unsupported ? null : library),
    actions: () => actions,
    references: () => inputs.references,
    section,
  });
  const recipeReads = createIterativeRecipeReads({ section, selectedSystem, currentView, inputs });
  const sessions = createIterativeSessionsRoute({
    section,
    library: () => (unsupported ? null : library),
    systemId: () => selectedSystem()?.id ?? '',
    currentView,
  });
  const libraryReads = { library: () => library, recipes: () => recipes };
  const methods = {
    exitGuards: {
      'iterative-action-edit': actionExitGuard({ staged, section, currentView }),
      'iterative-sessions': sessions.exitGuard,
    },
    ...stagedActionHandlers({
      staged,
      section,
      setView,
      actions: () => actions,
      deleteStaged: () =>
        deleteStagedAction({
          staged,
          section,
          services,
          text,
          uses: (id) => actionUses(library, recipes, id),
        }),
    }),
    ...routeOpeners(setView, editComponent),
    ...counterRoute.handlers,
    ...sessions.handlers,
    ...sessionsLibraryHandlers({ section, services, text, ...libraryReads }),
    ...componentRulesHandlers(section),
    ...recipeReads,
    attemptRoster: inputs.prerequisites.attemptRoster,
  };

  return Object.defineProperties(
    methods,
    accessors({
      library: () => library,
      system: () => selectedSystem(),
      systemId: () => selectedSystem()?.id ?? '',
      systemName: () => selectedSystem()?.name ?? '',
      unsupported: () => unsupported,
      counters: () => counters,
      actions: () => actions,
      ...sessionLists,
      recipes: () => recipes,
      characterPrerequisites: () => inputs.prerequisites.characterPrerequisites,
      ...counterRoute.reads,
      ...sessions.reads,
      actionsBrowse: () => actionsBrowse,
      actionBlocking: () => issueCounts.blocking,
      actionIssueTotals: () => issueCounts.all,
      routedCheck: () => selectedSystem()?.craftingCheck?.routed ?? null,
      iterativeCheck: () => (unsupported ? null : (library?.check ?? null)),
      ...inputs.reads,
      ...stagedReads(staged),
    })
  );
}
