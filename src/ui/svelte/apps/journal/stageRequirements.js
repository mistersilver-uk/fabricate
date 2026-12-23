/**
 * An unstarted Journal stage's requirements, derived from its selection availability: the slot
 * row's slots and held candidates, the Choose one bands for band groups, and the option override
 * a pick writes. A band group draws no slot.
 */
import { arrayOrEmpty } from '../../../../utils/scalars.js';

export function tintOf(value) {
  return String(value ?? '').replace(/^--fab-tag-/u, '');
}

function optionId(groupId, optionIndex, itemId = '') {
  return JSON.stringify([String(groupId), Number(optionIndex), String(itemId)]);
}

function choiceOf(availability, groupId) {
  return arrayOrEmpty(availability?.choices).find((entry) => entry?.groupId === groupId) ?? null;
}

function choiceOptions(availability, groupId, fallback) {
  const options = arrayOrEmpty(choiceOf(availability, groupId)?.options);
  if (options.length > 0) return options;
  return fallback ? [fallback] : [];
}

function candidateBase(option) {
  return {
    icon: option?.icon ?? 'fas fa-circle',
    tint: tintOf(option?.colorToken),
    needed: Number(option?.need) || 1,
    optionIndex: Number(option?.index) || 0,
  };
}

function candidateRows(groupId, options) {
  return options.flatMap((option) => {
    const heldItems = arrayOrEmpty(option?.candidates);
    if (heldItems.length === 0) {
      return [
        {
          ...candidateBase(option),
          id: optionId(groupId, option?.index),
          label: option?.name ?? '',
          art: option?.img ?? '',
          unavailable: option?.available !== true,
          claimed: 0,
          held: Math.max(0, Number(option?.held) || 0),
          heldItemId: null,
        },
      ];
    }
    return heldItems.map((item) => ({
      ...candidateBase(option),
      id: optionId(groupId, option?.index, item?.itemId),
      label: item?.name ?? option?.name ?? '',
      art: item?.img ?? option?.img ?? '',
      unavailable: option?.available !== true || item?.available !== true,
      claimed: Math.max(0, Number(item?.claimed) || 0),
      held: Math.max(0, Number(item?.held) || 0),
      heldItemId: item?.itemId ?? null,
    }));
  });
}

function selectedCandidate(requirement, candidates) {
  const picked = Number(requirement?.selectedOptionIndex ?? -1);
  const selectedItemId = requirement?.selectedItemId ?? null;
  return (
    candidates.find(
      (candidate) =>
        candidate.optionIndex === picked &&
        (selectedItemId == null || candidate.heldItemId === selectedItemId)
    ) ?? null
  );
}

function isStale(requirement, selected) {
  return !selected && (requirement?.selectedItemId != null || !requirement?.option);
}

function slotKind(requirement, options, candidates, selected) {
  if (requirement?.option?.kind === 'essence') return 'essence';
  const choosing = options.length > 1 || candidates.length > 1;
  return choosing || isStale(requirement, selected) ? 'choice' : 'fixed';
}

function essencePools(availability, groupId) {
  const entries = arrayOrEmpty(availability?.essencePool?.requirements).filter(
    (entry) => entry?.groupId === groupId
  );
  return {
    poolsRequired: entries.length,
    poolsMet: entries.filter((entry) => entry?.satisfied === true).length,
    poolsStarted: entries.filter((entry) => Number(entry?.delivered) > 0).length,
  };
}

const groupIdOf = (requirement, index) => String(requirement?.groupId ?? `requirement-${index}`);

/** The slot row's requirements: every group but a band, with its held candidates. */
export function stageSlots({ availability, editable, busy, localize }) {
  return arrayOrEmpty(availability?.requirements).flatMap((requirement, index) => {
    const groupId = groupIdOf(requirement, index);
    if (choiceOf(availability, groupId)?.band === true) return [];
    const options = choiceOptions(availability, groupId, requirement?.option);
    // ChoiceOptionList locks stock held in full yet claimed elsewhere; a pending command, all.
    const candidates = candidateRows(groupId, options).map((candidate) => ({
      ...candidate,
      reason: candidate.unavailable
        ? localize('FABRICATE.App.Journal.Stage.CandidateUnavailable')
        : '',
      disabled: busy,
    }));
    const selected = selectedCandidate(requirement, candidates);
    return [
      {
        id: groupId,
        label: String(requirement?.name ?? ''),
        kind: slotKind(requirement, options, candidates, selected),
        needed: Math.max(1, Number(requirement?.option?.need) || 1),
        available: requirement?.option?.available === true,
        componentId: selected?.id ?? '',
        selected,
        candidates,
        disabled: !editable || busy,
        // Only an unstarted stage reaches this rail, and only it has a selection left to repair.
        stale: isStale(requirement, selected),
        ...essencePools(availability, groupId),
      },
    ];
  });
}

/**
 * The band groups as `choiceBandFrames` choices: each option's parts carry the stage report. An
 * override naming a removed option keeps the fallback frame chosen, read short and stale.
 */
export function stageBands(availability) {
  return arrayOrEmpty(availability?.requirements).flatMap((requirement, index) => {
    const groupId = groupIdOf(requirement, index);
    const choice = choiceOf(availability, groupId);
    if (choice?.band !== true) return [];
    const stale = !requirement?.option;
    const selectedOptionIndex =
      Number(requirement?.selectedOptionIndex ?? choice.selectedOptionIndex) || 0;
    const options = arrayOrEmpty(choice.options).map((option, at) => {
      const parts = option?.kind === 'allOf' ? arrayOrEmpty(option.parts) : [option];
      const optionIndex = Number(option?.index ?? at);
      const staleChoice = stale && optionIndex === selectedOptionIndex;
      return {
        optionIndex,
        satisfied: option?.available === true && !staleChoice,
        stale: staleChoice,
        parts: parts.map((part, partIndex) => ({
          name: part?.name ?? '',
          img: part?.img ?? null,
          icon: part?.icon ?? null,
          colorToken: part?.colorToken ?? null,
          isCurrency: part?.kind === 'currency',
          unitLabel: part?.unitLabel ?? '',
          ...arrayOrEmpty(choice.report)[at]?.[partIndex],
        })),
      };
    });
    return [
      { groupId, groupName: String(requirement?.name ?? ''), selectedOptionIndex, options, stale },
    ];
  });
}

/** The held count of a candidate across the slots. */
export function heldIn(slots, candidateId) {
  for (const slot of slots) {
    const candidate = slot.candidates.find((entry) => entry.id === candidateId);
    if (candidate) return candidate.held;
  }
  return 0;
}

/** What the rest of the stage claims of a candidate's stack. */
export function claimedIn(slots, candidateId) {
  return (
    slots.flatMap((slot) => slot.candidates).find((candidate) => candidate.id === candidateId)
      ?.claimed ?? 0
  );
}

/** The option override a slot's candidate writes, or null when it names no live candidate. */
export function candidateOverride(slots, groupId, candidateId) {
  const candidate = slots
    .find((slot) => slot.id === groupId)
    ?.candidates.find((entry) => entry.id === candidateId);
  if (!candidate || candidate.disabled) return null;
  return {
    optionIndex: candidate.optionIndex,
    ...(candidate.heldItemId && { heldItemId: candidate.heldItemId }),
  };
}
