import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Result } from '../src/models/Result.js';
import {
  componentSubject,
  hiddenResultFor,
  isSet,
  toggledHidden,
  trimmedDisclosure,
  withDisclosure,
  withHiddenText,
  withToolDisclosure,
} from '../src/ui/svelte/apps/manager/recipe/disclosureRows.js';
import { toolSubject } from '../src/ui/svelte/apps/manager/recipe/toolDisclosureSubject.js';

const labelOf = (tool) => tool.label;
const COMPONENTS = [
  {
    id: 'c1',
    name: 'Iron',
    description: 'Cold.',
    registeredItemUuid: 'Item.reg',
    originItemUuid: 'Item.org',
  },
  { id: 'c2', name: 'Coal', description: '', originItemUuid: 'Item.coal' },
];
const ingredient = (componentId, extra = {}) => ({
  quantity: 1,
  match: { type: 'component', componentId },
  ...extra,
});
const result = (componentId, extra = {}) => ({ id: 'r1', componentId, quantity: 1, ...extra });

describe('the subject a component row names', () => {
  it('reads the component, preferring its registered Item for the sheet', () => {
    assert.deepEqual(componentSubject(ingredient('c1'), COMPONENTS), {
      kind: 'component',
      id: 'c1',
      name: 'Iron',
      sourceText: 'Cold.',
      sheetUuid: 'Item.reg',
    });
    assert.equal(componentSubject(result('c2'), COMPONENTS).sheetUuid, 'Item.coal');
  });

  it('names none for a row without a named component', () => {
    assert.equal(componentSubject(ingredient(null), COMPONENTS), null);
    assert.equal(componentSubject({ match: { type: 'tags', tags: ['a'] } }, COMPONENTS), null);
    assert.equal(componentSubject({ id: 'r', kind: 'currency', unit: 'gp' }, COMPONENTS), null);
  });

  it('keeps a row whose component the catalogue lost, unnamed', () => {
    const subject = componentSubject(ingredient('gone'), COMPONENTS);
    assert.deepEqual([subject.id, subject.name, subject.sheetUuid], ['gone', '', '']);
  });
});

describe('the subject a Tool row names', () => {
  const tool = (extra = {}) => ({ id: 't1', label: 'Hammer', componentId: 'c1', ...extra });
  const option = (toolId) => ({ match: { type: 'tool', toolId }, quantity: 1 });

  it('reads its component’s text and opens its own Item, else its component’s', () => {
    const subject = toolSubject(
      option('t1'),
      [tool({ registeredItemUuid: 'Item.tool' })],
      COMPONENTS,
      labelOf
    );
    assert.deepEqual(
      [subject.kind, subject.name, subject.sourceText, subject.sheetUuid],
      ['tool', 'Hammer', 'Cold.', 'Item.tool']
    );
    assert.equal(toolSubject(option('t1'), [tool()], COMPONENTS, labelOf).sheetUuid, 'Item.reg');
  });

  it('falls back to the Tool’s own description through the plain-text reader', () => {
    const subject = toolSubject(option('t1'), [tool({ componentId: 'c2' })], COMPONENTS, labelOf);
    assert.equal(subject.sourceText, '');
  });

  it('names none for a row naming no Tool', () => {
    assert.equal(toolSubject(option(null), [tool()], COMPONENTS, labelOf), null);
    assert.equal(toolSubject(ingredient('c1'), [tool()], COMPONENTS, labelOf), null);
  });
});

describe('writing a disclosure onto a row', () => {
  it('is set only by a departure from the component’s description, or an Item sheet', () => {
    assert.equal(isSet(null), false);
    assert.equal(isSet({ hidden: true }), false);
    assert.equal(isSet({ description: 'component' }), false);
    assert.equal(isSet({ description: 'none' }), true);
    assert.equal(isSet({ description: 'own', text: 'T' }), true);
    assert.equal(isSet({ openSheet: true }), true);
  });

  it('drops the key where the disclosure is the default, and keeps the row otherwise', () => {
    const row = ingredient('c1', { disclosure: { openSheet: true } });
    assert.equal('disclosure' in withDisclosure(row, null), false);
    assert.equal('disclosure' in withDisclosure(row, { description: 'component' }), false);
    assert.deepEqual(withDisclosure(row, { description: 'none' }).disclosure, {
      description: 'none',
    });
    assert.equal(withDisclosure(row, { description: 'none' }).match.componentId, 'c1');
  });

  it('keeps the stand-in words whether or not hidden, and an own description with its text', () => {
    assert.deepEqual(trimmedDisclosure({ hiddenName: 'x', hiddenHint: 'y' }), {
      hiddenName: 'x',
      hiddenHint: 'y',
    });
    assert.equal(trimmedDisclosure({ hiddenName: '', hiddenHint: '' }), null);
    assert.deepEqual(
      trimmedDisclosure({
        description: 'own',
        text: 'T',
        hidden: true,
        hiddenName: 'N',
        hiddenHint: '',
      }),
      { description: 'own', text: 'T', hidden: true, hiddenName: 'N' }
    );
  });

  it('toggles hidden, keeping the stand-in words so a misclick loses nothing', () => {
    const hidden = toggledHidden({ description: 'none' });
    assert.deepEqual(hidden, { description: 'none', hidden: true });
    const words = { ...hidden, hiddenName: 'N', hiddenHint: 'H' };
    const shown = toggledHidden(words);
    assert.deepEqual(shown, { description: 'none', hiddenName: 'N', hiddenHint: 'H' });
    const row = result('c1', { disclosure: words });
    const back = withDisclosure(row, toggledHidden(withDisclosure(row, shown).disclosure));
    assert.equal(
      JSON.stringify(back.disclosure),
      JSON.stringify(withDisclosure(row, words).disclosure),
      'turning the eye back on restores the same draft, key for key'
    );
  });

  it('leaves the stand-in words of a shown result for the model to drop on save', () => {
    const shown = { description: 'none', hiddenName: 'N', hiddenHint: 'H' };
    const saved = new Result({ id: 'r1', componentId: 'c1', quantity: 1, disclosure: shown });
    assert.deepEqual(saved.toJSON().disclosure, { description: 'none' });
    const bare = new Result({
      id: 'r1',
      componentId: 'c1',
      quantity: 1,
      disclosure: { hiddenName: 'N' },
    });
    assert.equal('disclosure' in bare.toJSON(), false, 'words alone persist nothing');
  });
});

describe('the hidden result body', () => {
  const hiddenRow = (disclosure) => result('c1', { disclosure });

  it('opens only on a named component result that is hidden', () => {
    assert.equal(
      hiddenResultFor(result('c1'), () => {}),
      null
    );
    assert.equal(
      hiddenResultFor(hiddenRow({ description: 'component' }), () => {}),
      null
    );
    assert.equal(
      hiddenResultFor(result(null, { disclosure: { hidden: true } }), () => {}),
      null
    );
    assert.equal(
      hiddenResultFor(
        { id: 'r', kind: 'currency', unit: 'gp', disclosure: { hidden: true } },
        () => {}
      ),
      null
    );
  });

  it('writes what is typed untrimmed, so the field keeps its text', () => {
    const writes = [];
    const body = hiddenResultFor(hiddenRow({ hidden: true, hiddenName: 'Unf' }), (next) => {
      writes.push(next);
    });
    assert.deepEqual([body.name, body.hint], ['Unf', '']);
    body.onChange({ label: 'Unf ' });
    body.onChange({ reason: ' a ' });
    assert.equal(writes[0].disclosure.hiddenName, 'Unf ');
    assert.equal(writes[1].disclosure.hiddenHint, ' a ');
    assert.equal(withHiddenText({ hidden: true }, { label: '' }).hiddenName, '');
  });

  it('clearing a field removes its key and leaves the row hidden', () => {
    const [write] = [];
    const writes = [];
    const body = hiddenResultFor(
      hiddenRow({ hidden: true, hiddenName: 'A', hiddenHint: 'B' }),
      (next) => {
        writes.push(next);
      }
    );
    body.onChange({ label: '' });
    assert.deepEqual(writes[0].disclosure, { hidden: true, hiddenHint: 'B' });
    assert.equal(write, undefined);
  });
});

describe('the recipe’s Tool disclosures', () => {
  it('sets and clears one Tool’s entry', () => {
    const one = withToolDisclosure(undefined, 't1', { openSheet: true });
    assert.deepEqual(one, { t1: { openSheet: true } });
    assert.deepEqual(withToolDisclosure(one, 't2', { description: 'own', text: 'x' }), {
      t1: { openSheet: true },
      t2: { description: 'own', text: 'x' },
    });
  });

  it('writes an emptied map whole, never the missing key a stored map would survive', () => {
    const next = withToolDisclosure({ t1: { openSheet: true } }, 't1', null);
    assert.deepEqual(next, {});
    assert.deepEqual(withToolDisclosure(null, 't1', null), {});
  });
});
