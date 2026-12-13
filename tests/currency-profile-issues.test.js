/**
 * Currency profile validation answers each problem as a coded issue with id-free params, beside the
 * `errors` rendered from those issues, so a caller tells one problem from another without prose.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CURRENCY_PROFILE_CODES as CODES,
  validateCurrencyProfile,
} from '../src/systems/currencyProfile.js';

function unit(id, contains = []) {
  return {
    id,
    label: `${id}-label`,
    abbreviation: id,
    actorPath: `system.currency.${id}`,
    contains,
  };
}

const coded = (profile) => profile.issues.map(({ code, params }) => ({ code, params }));

test('an empty profile answers only the no-units issue', () => {
  const profile = validateCurrencyProfile([]);
  assert.equal(profile.valid, false);
  assert.deepEqual(
    profile.issues.map((issue) => issue.code),
    [CODES.NO_UNITS]
  );
});

test('a unit summing two base units answers the mixed-base issue, naming that unit', () => {
  const profile = validateCurrencyProfile([
    unit('a'),
    unit('b'),
    unit('pair', [
      { unitId: 'a', amount: 1 },
      { unitId: 'b', amount: 1 },
    ]),
  ]);
  assert.ok(
    coded(profile).some(
      ({ code, params }) => code === CODES.MIXED_BASE_UNITS && params.label === 'pair-label'
    )
  );
});

test('a unit whose only sub-unit is unknown answers the unknown and unresolved issues with their params', () => {
  const profile = validateCurrencyProfile([unit('gp', [{ unitId: 'missing', amount: 10 }])]);
  const issues = coded(profile);
  const unknown = issues.find(({ code }) => code === CODES.UNKNOWN_SUB_UNIT);
  assert.ok(unknown);
  assert.ok(Object.values(unknown.params).includes('missing'), 'it names the unknown unit id');
  assert.ok(
    issues.some(
      ({ code, params }) => code === CODES.UNRESOLVED_BASE_UNIT && params.label === 'gp-label'
    )
  );
});

test('a cycle answers the circular issue with the path it walked', () => {
  const profile = validateCurrencyProfile([
    unit('gp', [{ unitId: 'sp', amount: 10 }]),
    unit('sp', [{ unitId: 'gp', amount: 10 }]),
  ]);
  const circular = coded(profile).find(({ code }) => code === CODES.CIRCULAR_REFERENCE);
  assert.ok(circular);
  assert.ok(circular.params.path.includes('gp') && circular.params.path.includes('sp'));
  assert.deepEqual(
    profile.errors,
    profile.issues.map((issue) => issue.message)
  );
});
