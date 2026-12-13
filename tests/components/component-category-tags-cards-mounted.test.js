/** The rules editor's Category and Tags cards report every pick to their host. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import {
  callRecorder,
  componentCardHarness,
  keyedCardFormat,
  keyedCardText,
} from '../helpers/componentEditViewModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { chooseSelectOption } from '../helpers/select-control.js';

const harness = componentCardHarness('ComponentCategoryTagsCards');
const TAGS = 'FABRICATE.Admin.Manager.Component.TagsEdit';
const tagSubtitle = (target) =>
  target
    .querySelector(':scope [data-component-edit-section="tags"] .manager-component-rules-card-sub')
    .textContent.trim();
let restoreI18n;

function props(overrides = {}) {
  const { calls, record } = callRecorder();
  return {
    calls,
    props: {
      text: keyedCardText,
      format: keyedCardFormat,
      systemLabel: 'Smithing',
      categorySelectValue: 'material',
      categorySelectOptions: [
        { value: 'material', label: 'Material' },
        { value: 'reagent', label: 'Reagent' },
      ],
      categoryNote: {
        tone: 'subtle',
        state: 'own',
        icon: 'fas fa-circle',
        text: 'Note set by the test',
      },
      hasWorldEntry: true,
      worldTags: ['metal', 'heavy'],
      worldMutedTags: ['heavy'],
      tagDraft: [
        { tag: 'herb', checked: false },
        { tag: 'ore', checked: true },
      ],
      onCategorySelect: record('category'),
      onToggleTag: record('tag'),
      ...overrides,
    },
  };
}

describe('ComponentCategoryTagsCards', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });

  it('reports a category choice and each tag toggle with its next state', async () => {
    const { calls, props: mounted } = props();
    const target = await harness.mount(mounted);

    chooseSelectOption(target, '[data-component-edit-category]', 'reagent');

    target.querySelector('[data-component-edit-tag-toggle="herb"]').click();
    target.querySelector('[data-component-edit-tag-toggle="ore"]').click();
    assert.deepEqual(calls, [
      ['category', 'reagent'],
      ['tag', 'herb', true],
      ['tag', 'ore', false],
    ]);
    harness.remount();
  });

  it('draws the world run read-only with its muted paint, and the note and subtitles it is given', async () => {
    const target = await harness.mount(props({ categoryLocked: true }).props);
    const world = [...target.querySelectorAll('[data-component-edit-world-tag]')];
    assert.deepEqual(
      world.map((chip) => [
        chip.dataset.componentEditWorldTag,
        chip.dataset.componentWorldTagMuted,
      ]),
      [
        ['metal', 'false'],
        ['heavy', 'true'],
      ]
    );
    assert.ok(
      world.every((chip) => chip.tagName !== 'BUTTON'),
      'the world run is not a control'
    );
    assert.ok(Boolean(target.querySelector('[data-component-edit-category-locked]')));
    assert.equal(
      target.querySelector('[data-component-edit-category-note="own"]').textContent.trim(),
      'Note set by the test'
    );
    assert.equal(
      target.querySelector('[data-component-own-tags-label]').textContent,
      rendered(`${TAGS}.OwnGroup`, { system: 'Smithing' })
    );
    assert.equal(tagSubtitle(target), rendered(`${TAGS}.SubtitleWorld`, { system: 'Smithing' }));
    const one = (kind) =>
      rendered(`FABRICATE.Admin.Manager.Component.TagCount${kind}One`, { count: '1' });
    assert.equal(
      target.querySelector('[data-component-edit-world-tags-note]').textContent.trim(),
      `${one('Effective')} · ${one('Muted')}`,
      'one tag in effect, one world tag muted'
    );
    harness.remount();
  });

  it('withholds the world group without a world entry and disables the tags while saving', async () => {
    const target = await harness.mount(props({ hasWorldEntry: false, saving: true }).props);
    assert.ok(
      !target.querySelector('[data-component-edit-section="world-tags"]'),
      'no world group'
    );
    const toggles = [...target.querySelectorAll('[data-component-edit-tag-toggle]')];
    assert.equal(toggles.length, 2);
    assert.ok(toggles.every((toggle) => toggle.disabled));
    assert.ok(target.querySelector('[data-component-edit-category]').disabled, 'the category too');
    harness.remount();
  });

  it('re-derives the tag subtitle and own-group label when the world run and system change', async () => {
    const target = await harness.mount(props({ worldTags: [], hasWorldEntry: false }).props);
    assert.equal(tagSubtitle(target), rendered(`${TAGS}.SubtitleOwn`, { system: 'Smithing' }));
    await harness.setProps({ worldTags: ['metal'], hasWorldEntry: true, systemLabel: 'Alchemy' });
    assert.equal(tagSubtitle(target), rendered(`${TAGS}.SubtitleWorld`, { system: 'Alchemy' }));
    assert.equal(
      target.querySelector('[data-component-own-tags-label]').textContent,
      rendered(`${TAGS}.OwnGroup`, { system: 'Alchemy' })
    );
    harness.remount();
  });
});
