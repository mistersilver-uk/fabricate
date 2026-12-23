// What an opened row adds to its details: the part of the craft it plays, read from the pressed
// row's source and the live craftability, never stored with the entry.
import { getContext, setContext } from 'svelte';

import { itemDetailsKey } from '../../../presenters/itemDetailsKeys.js';
import { localize } from '../../util/foundryBridge.js';

const KEY = 'FABRICATE.App.Crafting.ItemDetails.';
const t = (name, data = {}) => localize(`${KEY}${name}`, data);

/** The source an ingredient row hands over: what the plan asks and what the actor holds. */
export function useSource(row) {
  return { kind: 'use', need: Number(row?.quantity) || 0, owned: Number(row?.owned) || 0 };
}

export function toolSource(tool) {
  return { kind: 'tool', available: tool?.available === true };
}

/** An output row's place in the craft: its outcome tier, whether it is offered as a choice, its amount, and whether the recipe has no check. */
export function resultSource({ tier = '', choice = false, amount = '', noCheck = false } = {}) {
  return { kind: 'result', tier, choice, amount, noCheck };
}

const HOST_CONTEXT = Symbol('fabricate-item-details');

/** Provide the Crafting tab's item-details host to every row below it. */
export function setItemDetailsHost(host) {
  setContext(HOST_CONTEXT, host);
  return host;
}

/** The host a row opens its details through, or `null` where none is provided. */
export function getItemDetailsHost() {
  return getContext(HOST_CONTEXT) ?? null;
}

/** A plan row's entry key: its set, its group, the option it consumes and, for an All-of, the part. */
export function ingredientDetailsKey(row, stepId = '', setId = '') {
  if (!row?.groupId || !setId) return '';
  const { groupId: id, optionIndex, partIndex } = row;
  return itemDetailsKey({ stepId, kind: 'ingredient', setId, id, optionIndex, partIndex });
}

/** The tool entry's key for a craftability tool state, or an alternative of it. */
export function toolDetailsKey(tool, stepId = '') {
  return tool?.toolId ? itemDetailsKey({ stepId, kind: 'tool', id: tool.toolId }) : '';
}

function useRow(source) {
  const { need, owned } = source;
  if (owned >= need) {
    const left = owned - need;
    return {
      good: true,
      name: t('UseCovered', { need, owned }),
      detail: left > 0 ? t('LeftAfter', { count: left }) : t('NoneLeftAfter'),
    };
  }
  return {
    good: false,
    name: owned > 0 ? t('HaveSome', { have: owned, need }) : t('HaveNone'),
    detail: owned > 0 ? t('NeededMore', { count: need - owned }) : t('Needed', { count: need }),
  };
}

function toolRow(source, details) {
  if (!source.available) return { good: false, name: t('ToolMissing'), detail: t('ToolNeeded') };
  const detail = details?.breakable === true ? t('ToolCanBreak') : t('ToolNotUsedUp');
  return { good: true, name: t('ToolHeld'), detail };
}

// A tier names the outcome; a recipe with no check is simply crafted; any other result needs a check.
function resultName(source) {
  if (source.tier) return t('FromTier', { tier: source.tier });
  return t(source.noCheck ? 'FromCraft' : 'FromCheck');
}

function resultRow(source) {
  return {
    good: true,
    name: resultName(source),
    detail: source.choice ? t('IfChosen') : '',
    qty: source.amount,
  };
}

/**
 * The section's `kind` (`use`, `tool`, `result`, or `choice` for an alternative offered to choose),
 * its heading and its one row, or `null` when the row stated nothing.
 */
export function contextSection(source, details) {
  if (!source) return null;
  if (source.kind === 'use') return { kind: 'use', head: t('SectionUse'), row: useRow(source) };
  if (source.kind === 'tool') {
    return { kind: 'tool', head: t('SectionNeeds'), row: toolRow(source, details) };
  }
  const kind = source.choice ? 'choice' : 'result';
  return { kind, head: t('SectionResult'), row: resultRow(source) };
}

/** The accessible name of an openable row: its visible name, its state and the verb. */
export function openRowLabel(name, state = '') {
  return state ? t('RowLabelState', { name, state }) : t('RowLabel', { name });
}

/**
 * What an openable row needs: its accessible name and the act that opens its entry, or `null`
 * where the recipe holds no entry for `key` (or no host is provided), so such a row stays plain.
 * `source` is read live each render, so changing a choice cannot leave the modal's context stale.
 */
export function detailsOpener(host, key, { name, state = '', source = null }) {
  if (!host?.has(key)) return null;
  return { label: openRowLabel(name, state), open: () => host.open(key, source) };
}
