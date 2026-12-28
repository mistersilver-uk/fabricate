/**
 * What the gathering task browse inspector shows for the selected task: its four facts, the
 * mode's own list and the environments that include or exclude it.
 */
import { routedGroupsFor } from '../../../../../systems/gatheringRoutedGroups.js';
import { isChoiceGroup } from '../../../../../utils/choiceGroupShape.js';
import { iterableToArray } from '../../../../../utils/scalars.js';
import { taskEnvironmentEntries } from '../../../../model/gatheringTaskEnvironments.js';
import { localizeOr } from '../../../util/localizeOr.js';
import { readTaskDuration } from '../gathering-task/gatheringTaskDurationModel.js';
import {
  gatheringDropImage,
  gatheringDropName,
  gatheringDropRateValue,
} from '../gatheringDisplay.js';
import { awardedSets, shownFailureSet, taskShownCount } from '../gatheringTaskCounts.js';

const DROP_RULES = ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.DropRules', 'Drop rules'];
const RESULT_SETS = ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.ResultSets', 'Result sets'];
const AWARD_STEPS = ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.AwardSteps', 'Award steps'];

/**
 * Each mode's count label, singular at one, its list title and its empty line; a world not yet
 * upgraded keeps its drop rules.
 */
const MODE_COPY = Object.freeze({
  d100: {
    one: ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.DropRule', 'Drop rule'],
    many: DROP_RULES,
    list: DROP_RULES,
    empty: ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.NoDropRules', 'No drop rules'],
  },
  simple: {
    one: ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.ResultSet', 'Result set'],
    many: RESULT_SETS,
    list: RESULT_SETS,
    empty: ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.NoResultSets', 'No result sets'],
  },
  routed: {
    one: ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.ResultSet', 'Result set'],
    many: RESULT_SETS,
    list: [
      'FABRICATE.Admin.Manager.Environment.Tasks.Browse.ResultsByOutcome',
      'Results by outcome',
    ],
    empty: ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.NoResultSets', 'No result sets'],
  },
  progressive: {
    one: ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.AwardStepOne', 'Award step'],
    many: AWARD_STEPS,
    list: AWARD_STEPS,
    empty: ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.NoAwardSteps', 'No award steps'],
  },
});

const copyOf = (mode) => MODE_COPY[Object.hasOwn(MODE_COPY, mode) ? mode : 'd100'];
const said = ([key, fallback]) => localizeOr(key, fallback);
const sized = (count, one, many) => said(count === 1 ? one : many);
const componentOf = (components, id) =>
  iterableToArray(components).find((option) => String(option?.id ?? '') === String(id ?? ''));

/** The selected task's environments, read once for its facts and its environment list. */
export function inspectorEnvironments(task, studio) {
  return taskEnvironmentEntries({
    task,
    environments: studio.environments,
    systemId: studio.systemId,
    conditionSettings: studio.conditionSettings,
  });
}

/**
 * The four facts, each `{ id, value, label }`: the mode count, the active environments, the
 * duration as the engine reads it, and the stamina cost while stamina is on or else the biomes.
 */
export function taskInspectorFacts(task, studio, activeCount) {
  const biomes = iterableToArray(task?.biomes).length;
  const last = studio.staminaOn
    ? {
        id: 'stamina',
        value: Number(task?.staminaCost) || 0,
        label: said(['FABRICATE.Admin.Manager.Environment.Tasks.Browse.Stamina', 'Stamina']),
      }
    : {
        id: 'biomes',
        value: biomes,
        label: sized(
          biomes,
          ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.Biome', 'Biome'],
          ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.Biomes', 'Biomes']
        ),
      };
  const copy = copyOf(studio.mode);
  const count = taskShownCount(task, studio.mode, studio);
  return [
    { id: 'mode', value: count, label: sized(count, copy.one, copy.many) },
    {
      id: 'environments',
      value: activeCount,
      label: sized(
        activeCount,
        [
          'FABRICATE.Admin.Manager.Environment.Tasks.Browse.ActiveEnvironment',
          'Active environment',
        ],
        ['FABRICATE.Admin.Manager.Environment.ActiveEnvironments', 'Active environments']
      ),
    },
    {
      id: 'duration',
      value: readTaskDuration(task?.timeRequirement).label,
      label: localizeOr('FABRICATE.Admin.Manager.Environment.Tasks.Browse.Duration', 'Duration'),
    },
    last,
  ];
}

const resultCount = (group) => {
  const count = iterableToArray(group?.results).length;
  return count === 1
    ? localizeOr('FABRICATE.Admin.Manager.Environment.Tasks.Browse.ResultOne', '{count} result', {
        count,
      })
    : localizeOr('FABRICATE.Admin.Manager.Environment.Tasks.Browse.ResultMany', '{count} results', {
        count,
      });
};

/** A Routed set no tier is assigned to, by the engine's router, `tiers` null elsewhere; `choice`
 *  marks a set holding a choice group. */
const setRows = (task, tiers, failureSet) =>
  [...awardedSets(task), ...(failureSet ? [failureSet] : [])].map((group, index) => ({
    id: String(group?.id ?? index),
    art: '',
    name:
      String(group?.name ?? '').trim() ||
      (group === failureSet &&
        said(['FABRICATE.Admin.Manager.Environment.Tasks.Results.FailureSet', 'Failure'])) ||
      localizeOr('FABRICATE.Admin.Manager.Environment.Tasks.Results.UnnamedSet', 'Result set {n}', {
        n: index + 1,
      }),
    value: resultCount(group),
    choice: iterableToArray(group?.results).some(isChoiceGroup),
    unmatched:
      tiers !== null &&
      tiers.every(
        (tier) => !routedGroupsFor({ groups: task?.resultGroups, tier }).matched.includes(group)
      ),
  }));

const dropRows = (task, components) =>
  iterableToArray(task?.dropRows).map((row, index) => ({
    id: String(row?.id ?? index),
    name: gatheringDropName(row, iterableToArray(components), localizeOr),
    art: gatheringDropImage(row, iterableToArray(components)),
    value: localizeOr('FABRICATE.Admin.Manager.Environment.Tasks.Browse.Chance', '{chance}%', {
      chance: gatheringDropRateValue(row),
    }),
  }));

/** Each award step names its component and the DC that component's own difficulty sets. */
const stepRows = (task, components) =>
  iterableToArray(awardedSets(task)[0]?.results).map((item, index) => {
    const component = componentOf(components, item?.componentId);
    const difficulty = Number(component?.difficulty);
    return {
      id: String(item?.id ?? index),
      art: component?.img || '',
      name: localizeOr(
        'FABRICATE.Admin.Manager.Environment.Tasks.Browse.AwardStep',
        '{index} {component}',
        {
          index: index + 1,
          component:
            component?.name ||
            item?.componentId ||
            localizeOr(
              'FABRICATE.Admin.Manager.Environment.Tasks.UnresolvedDrop',
              'Unresolved drop'
            ),
        }
      ),
      value:
        component && Number.isFinite(difficulty)
          ? localizeOr('FABRICATE.Admin.Manager.Recipe.CheckDcValue', 'DC {dc}', { dc: difficulty })
          : localizeOr('FABRICATE.Admin.Manager.Recipe.DifficultyUnset', 'No difficulty'),
    };
  });

/**
 * The mode's list, `{ mode, title, empty, rows: [{ id, art, name, value, unmatched? }] }`, in
 * authored order; a Failure set is listed last, only where the mode count includes it.
 */
export function taskInspectorList(task, studio) {
  const mode = Object.hasOwn(MODE_COPY, studio.mode) ? studio.mode : 'd100';
  const rows =
    mode === 'd100'
      ? dropRows(task, studio.components)
      : mode === 'progressive'
        ? stepRows(task, studio.components)
        : setRows(
            task,
            mode === 'routed' ? iterableToArray(studio.routedTiers) : null,
            shownFailureSet(task, mode, studio)
          );
  const copy = copyOf(mode);
  return { mode, title: said(copy.list), empty: said(copy.empty), rows };
}
