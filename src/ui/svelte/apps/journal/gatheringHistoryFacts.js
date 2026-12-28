/**
 * The Journal's words for a finished gathering run's `gatheringFacts`: what it spent, what its
 * start used up, the events that fired, its tools, its Progressive steps and why it failed. Pure:
 * it reads only the projection, which is null wherever the viewer may not see the facts.
 */
import { formatList } from '../../util/foundryLocalize.js';

import { presentMaterials } from './historyPresentation.js';

const list = (value) => (Array.isArray(value) ? value : []);

/** Each step state's word (Try a roll's four) and its chip, never colour alone. */
export const STEP_STATES = Object.freeze({
  reached: {
    key: 'FABRICATE.Admin.Manager.Environment.Tasks.Try.StepReached',
    tone: 'success',
    icon: 'fas fa-circle-check',
  },
  partial: {
    key: 'FABRICATE.Admin.Manager.Environment.Tasks.Try.StepPartial',
    tone: 'warning',
    icon: 'fas fa-circle-half-stroke',
  },
  skipped: {
    key: 'FABRICATE.Admin.Manager.Environment.Tasks.Try.StepSkipped',
    tone: 'subtle',
    icon: 'fas fa-forward',
  },
  notReached: {
    key: 'FABRICATE.Admin.Manager.Environment.Tasks.Try.StepNotReached',
    tone: 'subtle',
    icon: 'fas fa-circle-xmark',
  },
});

/** The cause codes the gathering record names, each to its sentence. The d100 rule's own codes,
 * and a trigger on a d100 face, keep the sentences `failedBy` already reads. */
const CAUSE_KEYS = Object.freeze({
  check: 'FABRICATE.App.Journal.History.FailedCheck',
  routedOutcome: 'FABRICATE.App.Journal.History.FailedRoutedOutcome',
  routedOutside: 'FABRICATE.App.Journal.History.FailedRoutedOutside',
  noStep: 'FABRICATE.App.Journal.History.FailedNoStep',
  tool: 'FABRICATE.App.Journal.History.FailedTool',
  event: 'FABRICATE.App.Journal.History.FailedEvent',
  trigger: 'FABRICATE.App.Journal.History.FailedTrigger',
  eventUnnamed: 'FABRICATE.App.Journal.History.FailedEventUnnamed',
});

/** Why a failed gathering run failed, or '' where another reader says it; `keys` swaps the
 *  sentences, `eventUnnamed` and `check` included, for another surface's. */
export function gatheringCauseText(cause, localize, keys = CAUSE_KEYS) {
  const key = keys[cause?.code];
  if (!key || (cause.code === 'trigger' && cause.face != null)) return '';
  if (cause.code === 'routedOutcome' && !cause.outcome) {
    return localize(keys.check);
  }
  if (cause.code === 'event' && list(cause.events).length === 0) {
    return localize(keys.eventUnnamed);
  }
  return localize(key, {
    outcome: cause.outcome ?? '',
    event: formatList(list(cause.events)),
  });
}

/** "2 stamina · 1 node": the net stamina, 0 included, and a node only when one stayed spent. */
function spentText(spent, localize) {
  const parts = [];
  if (spent?.stamina != null) {
    parts.push(localize('FABRICATE.App.Journal.History.SpentStamina', { n: spent.stamina }));
  }
  if (spent?.node === 1) parts.push(localize('FABRICATE.App.Journal.History.SpentNode'));
  else if (spent?.node != null) {
    parts.push(localize('FABRICATE.App.Journal.History.SpentNodes', { n: spent.node }));
  }
  return parts.join(' · ');
}

/** A tool as the Journal's tool card: its name, quantity and whether it broke. A broken tool's
 * card wraps its name, so the name and "Broken" both read whole. */
function toolCards(tools, localize) {
  return presentMaterials(tools, localize).map((tool, index) => ({
    ...tool,
    id: `tool-${index}`,
    occurrences: [],
    evidence: tool.broken ? localize('FABRICATE.App.Journal.History.ToolBroken') : '',
    wrapName: tool.broken === true,
  }));
}

/** The facts as the Journal draws them, or null for a run whose facts are withheld. */
export function presentGatheringFacts(facts, localize) {
  if (!facts || typeof facts !== 'object') return null;
  return {
    spent: spentText(facts.spent, localize),
    usedUp: presentMaterials(facts.usedUp, localize),
    events: list(facts.events).map((event, index) => ({
      id: `event-${index}`,
      name: event?.name || localize('FABRICATE.App.Journal.History.NotRecorded'),
      img: event?.img ?? '',
      quantityText: null,
    })),
    tools: toolCards(facts.tools, localize),
    steps: list(facts.steps).map((step, index) => ({
      ...step,
      id: step.id ?? `step-${index}`,
      // A deleted component reads the Journal's unknown-material name, as a material row does.
      name: step.name || localize('FABRICATE.App.Journal.History.UnknownMaterial'),
      stateLabel: localize(STEP_STATES[step.state]?.key ?? STEP_STATES.notReached.key),
    })),
    // A voided award names no step; the banner says what voided it.
    stepsNote: facts.voidedBy ? localize('FABRICATE.App.Journal.History.NoStepAwarded') : '',
    check: facts.check ?? null,
  };
}
