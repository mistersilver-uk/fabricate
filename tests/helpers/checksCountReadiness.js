/** Shared stand-ins for the count readiness suites: the Studio's `text` over the keyed copy and its token builders. */
import assert from 'node:assert/strict';

import {
  checkIssueSentence,
  checkTickCopy,
} from '../../src/ui/svelte/apps/manager/checks/checksCopy.js';
import { sectionForIssue } from '../../src/ui/svelte/apps/manager/checks/checksReadiness.js';

import { createKeyedI18n, localized } from './localizedCopy.js';

/** The Studio's `text` over the keyed stand-in: each string reads back as its key and data. */
export const text = (key, _fallback = '', data = null) => createKeyedI18n().format(key, data);
export const VALIDATION = 'FABRICATE.Admin.Manager.Checks.Validation';
const cap = (id) => `${id[0].toUpperCase()}${id.slice(1)}`;
/** The sentence token an issue id renders for `data`. */
export const say = (id, data = null) => localized(`${VALIDATION}.Issue${cap(id)}`, data);
/** The title token an issue id renders. */
export const titleOf = (id) => localized(`${VALIDATION}.Issue${cap(id)}Title`);
/** The tick label token of a check row id. */
export const tickLabel = (id) => localized(`${VALIDATION}.Check${cap(id)}`);
/** A shared Validation phrase's token. */
export const phrase = (name, data = null) => localized(`${VALIDATION}.${name}`, data);
export const count = (pool = {}, direction = 'over') => ({
  product: 'count',
  direction,
  pool: { die: 10, base: '2', threshold: '8', required: 1, ...pool },
});
export const check = (pool, extra = {}) => ({ rollFormula: '', evaluation: count(pool), ...extra });
export const from = (value, once = false) => ({
  enabled: true,
  faces: { kind: 'from', value },
  once,
});

export const ids = (list) => list.map((issue) => issue.id);
export const issue = (result, id) =>
  [...result.issues, ...result.transient].find((row) => row.id === id);
export const tick = (result, id) => result.checks.find((row) => row.id === id);

/** The id's severity, section, tick label and sentence, from one evaluated issue. */
export function described(result, id, tickId) {
  const entry = issue(result, id);
  assert.ok(entry, `${id} is raised`);
  return {
    severity: entry.severity,
    section: sectionForIssue(id),
    tick: tickId ? text(checkTickCopy(tickId).key) : null,
    satisfied: tickId ? tick(result, tickId)?.satisfied : null,
    sentence: checkIssueSentence(id, entry.data, text),
  };
}
