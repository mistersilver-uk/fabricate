/**
 * A disabled `Field` control draws the manager baseline's disabled face (issue 3015). The face is the
 * shell's `:disabled` rule at (0,3,1), and the field's own box rule, whose `:not` chain scores
 * (0,5,1) on an input and (0,2,1) on a textarea, set the same `color` and `background` and out-ranked
 * it, so a disabled input drew as an enabled one. This pins the companion rule beside the box rule:
 * the same three declarations as the shell face, strictly above the rest face on specificity.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  censusRules,
  formatSpecificity,
  specificityOf,
} from '../scripts/lib/stylesheetSelectorCensus.js';
import { readStylesheet } from '../scripts/lib/stylesheetSource.js';

const rules = censusRules(readStylesheet()).filter(({ atKey }) => atKey === '');
const FACE = ['color', 'background', 'cursor'];

const memberOf = (selector, matches) => {
  const rule = rules.find(({ selectors }) => selectors.some((member) => matches(member)));
  assert.ok(rule, `${selector} has a rule`);
  const member = rule.selectors.find((candidate) => matches(candidate));
  return { rule, member, specificity: specificityOf(member) };
};
const faceOf = ({ declarations }) =>
  FACE.map((property) => {
    const found = declarations.filter((declaration) => declaration.property === property);
    assert.equal(found.length, 1, `one \`${property}\``);
    return [property, found[0].value, found[0].important];
  });
const outranks = (a, b) => {
  for (const index of [0, 1, 2]) {
    if (a[index] !== b[index]) return a[index] > b[index];
  }
  return false;
};

const isField = (member) => member.startsWith('.fabricate-field.fabricate-field ');
const restInput = memberOf(
  'the field input rest face',
  (member) => isField(member) && / input:not\(/u.test(member) && !member.includes(':disabled')
);
const restTextarea = memberOf(
  'the field textarea rest face',
  (member) => member === '.fabricate-field.fabricate-field textarea'
);
const disabledInput = memberOf(
  'the field input disabled face',
  (member) => isField(member) && / input:not\(/u.test(member) && member.endsWith(':disabled')
);
const disabledTextarea = memberOf(
  'the field textarea disabled face',
  (member) => member === '.fabricate-field.fabricate-field textarea:disabled'
);
const shellFace = memberOf(
  'the manager baseline disabled face',
  (member) => member === '.fabricate-manager textarea:disabled'
);

describe('a disabled Field control draws the manager disabled face', () => {
  it('draws the same colour, fill and cursor as the manager baseline', () => {
    assert.deepEqual(faceOf(disabledInput.rule), faceOf(shellFace.rule));
    assert.deepEqual(faceOf(disabledTextarea.rule), faceOf(shellFace.rule));
  });

  it('shares one rule between the input and the textarea, so neither can drift', () => {
    assert.equal(disabledInput.rule, disabledTextarea.rule);
  });

  it('outranks the rest face on an input, which paints the same colour and fill', () => {
    assert.ok(
      restInput.rule.declarations.some(({ property }) => property === 'background'),
      'the rest face is the one that paints over the baseline'
    );
    assert.ok(
      outranks(disabledInput.specificity, restInput.specificity),
      `${formatSpecificity(disabledInput.specificity)} must outrank ${formatSpecificity(restInput.specificity)}`
    );
  });

  it('outranks the rest face on a textarea, whose selector ties the baseline and wins by order', () => {
    assert.ok(
      outranks(disabledTextarea.specificity, restTextarea.specificity),
      `${formatSpecificity(disabledTextarea.specificity)} must outrank ${formatSpecificity(restTextarea.specificity)}`
    );
    assert.ok(
      outranks(disabledTextarea.specificity, shellFace.specificity),
      'and the shell face, so it does not rest on the sheet order'
    );
  });

  it('keeps the stepper, search, range and check controls out of the rule', () => {
    for (const excluded of ['.fab-stepper-input', "[type='search']", "[type='range']"]) {
      assert.ok(disabledInput.member.includes(excluded), `${excluded} stays excluded`);
    }
  });
});
