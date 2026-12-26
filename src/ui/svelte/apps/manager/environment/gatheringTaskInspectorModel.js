/**
 * What the gathering task browse inspector shows for the selected task: its four facts, the
 * mode's own list and the environments that include or exclude it.
 */
import { iterableToArray } from '../../../../../utils/scalars.js';
import { taskEnvironmentEntries } from '../../../../model/gatheringTaskEnvironments.js';
import { localizeOr } from '../../../util/localizeOr.js';
import { readTaskDuration } from '../gathering-task/gatheringTaskDurationModel.js';
import {
  gatheringDropImage,
  gatheringDropName,
  gatheringDropRateValue,
} from '../gatheringDisplay.js';
import { taskModeCount } from '../gatheringTasksBrowserModel.js';

/** Each mode's count label and list title; a world not yet upgraded keeps its drop rules. */
const MODE_COPY = Object.freeze({
  d100: {
    fact: ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.DropRules', 'Drop rules'],
    list: ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.DropRules', 'Drop rules'],
  },
  simple: {
    fact: ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.ResultSets', 'Result sets'],
    list: ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.ResultSets', 'Result sets'],
  },
  routed: {
    fact: ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.ResultSets', 'Result sets'],
    list: [
      'FABRICATE.Admin.Manager.Environment.Tasks.Browse.ResultsByOutcome',
      'Results by outcome',
    ],
  },
  progressive: {
    fact: ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.AwardSteps', 'Award steps'],
    list: ['FABRICATE.Admin.Manager.Environment.Tasks.Browse.AwardSteps', 'Award steps'],
  },
});

const copyOf = (mode) => MODE_COPY[Object.hasOwn(MODE_COPY, mode) ? mode : 'd100'];
const said = ([key, fallback]) => localizeOr(key, fallback);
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
  const last = studio.staminaOn
    ? {
        id: 'stamina',
        value: Number(task?.staminaCost) || 0,
        label: localizeOr('FABRICATE.Admin.Manager.Environment.Tasks.Browse.Stamina', 'Stamina'),
      }
    : {
        id: 'biomes',
        value: iterableToArray(task?.biomes).length,
        label: localizeOr('FABRICATE.Admin.Manager.Environment.Tasks.Browse.Biomes', 'Biomes'),
      };
  return [
    { id: 'mode', value: taskModeCount(task, studio.mode), label: said(copyOf(studio.mode).fact) },
    {
      id: 'environments',
      value: activeCount,
      label: localizeOr(
        'FABRICATE.Admin.Manager.Environment.ActiveEnvironments',
        'Active environments'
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

const setRows = (task) =>
  iterableToArray(task?.resultGroups).map((group, index) => ({
    id: String(group?.id ?? index),
    art: '',
    name:
      String(group?.name ?? '').trim() ||
      localizeOr('FABRICATE.Admin.Manager.Environment.Tasks.Browse.UnnamedSet', 'Unnamed set'),
    value: resultCount(group),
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
  iterableToArray(iterableToArray(task?.resultGroups)[0]?.results).map((item, index) => {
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

/** The mode's list, `{ mode, title, rows: [{ id, art, name, value }] }`, in authored order. */
export function taskInspectorList(task, studio) {
  const mode = Object.hasOwn(MODE_COPY, studio.mode) ? studio.mode : 'd100';
  const rows =
    mode === 'd100'
      ? dropRows(task, studio.components)
      : mode === 'progressive'
        ? stepRows(task, studio.components)
        : setRows(task);
  return { mode, title: said(copyOf(mode).list), rows };
}
