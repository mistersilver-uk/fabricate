/** What the workshop's shelves hold: the systems with their craftable counts, and each shelf's recipes. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { newlyLearned, workshopShelves } from '../src/ui/model/workshopShelves.js';
import { buildListingSystems } from '../src/ui/presenters/listingSystems.js';

const DAY = 86_400;
const NOW = 100 * DAY;
const CLOCK = { now: NOW, secondsPerDay: DAY };

const row = (id, extra = {}) => ({
  id,
  name: id,
  systemId: 'alchemy',
  systemName: 'Alchemy',
  browseStatus: 'missingMaterials',
  requirementGap: { almost: false },
  redaction: { redacted: false, hiddenFields: [] },
  learnedAtWorld: null,
  ...extra,
});
const craftable = (id, extra = {}) => row(id, { browseStatus: 'available', ...extra });
const almost = (id, extra = {}) => row(id, { requirementGap: { almost: true }, ...extra });
const idsOf = (list) => list.map((item) => item.id);

describe('newly learned', () => {
  it('counts 14 days of world time, inclusive, and a learn time ahead of the clock too', () => {
    const learned = (days) => craftable(`d${days}`, { learnedAtWorld: NOW - days * DAY });
    assert.deepEqual(
      idsOf(newlyLearned([learned(14), learned(15), learned(0), learned(-2)], CLOCK)),
      ['d-2', 'd0', 'd14']
    );
  });

  it('lists the most recently learned first, then A to Z', () => {
    const learned = (id, days) => craftable(id, { learnedAtWorld: NOW - days * DAY });
    assert.deepEqual(
      idsOf(
        newlyLearned([learned('b', 3), learned('c', 1), learned('a', 3), learned('d', 2)], CLOCK)
      ),
      ['c', 'd', 'a', 'b']
    );
  });

  it('never counts a recipe with no learn time or a redacted one', () => {
    const rows = [
      craftable('none'),
      craftable('teaser', {
        learnedAtWorld: NOW,
        redaction: { redacted: true, hiddenFields: [] },
      }),
    ];
    assert.deepEqual(newlyLearned(rows, CLOCK), []);
  });

  it('reads a calendar whose day is not 86,400 seconds', () => {
    const rows = [craftable('a', { learnedAtWorld: NOW - 10 * 1000 })];
    assert.equal(newlyLearned(rows, { now: NOW, secondsPerDay: 1000 }).length, 1);
    assert.equal(newlyLearned(rows, { now: NOW, secondsPerDay: 500 }).length, 0);
  });
});

describe('workshop shelves', () => {
  it('sorts the craftable and almost-craftable shelves favourites first, then A to Z', () => {
    const shelves = workshopShelves({
      summaries: [craftable('b'), craftable('a'), craftable('c'), almost('z'), almost('y')],
      favouriteIds: ['c', 'z'],
      clock: CLOCK,
    });
    assert.deepEqual(idsOf(shelves.craftable), ['c', 'a', 'b']);
    assert.deepEqual(idsOf(shelves.almost), ['z', 'y']);
  });

  it('keeps a redacted recipe off the ready shelves and out of the craftable count', () => {
    const teaser = craftable('secret', {
      systemId: 'cooking',
      systemName: 'Cooking',
      redaction: { redacted: true, hiddenFields: [] },
    });
    const shelves = workshopShelves({
      summaries: [teaser, craftable('a')],
      systems: [
        { id: 'alchemy', name: 'Alchemy', description: '', img: null },
        { id: 'cooking', name: 'Cooking', description: '', img: null },
      ],
      clock: CLOCK,
    });
    assert.deepEqual(idsOf(shelves.craftable), ['a']);
    const cooking = shelves.systems.find((system) => system.id === 'cooking');
    assert.deepEqual([cooking.craftable, cooking.total], [0, 1]);
  });

  it('names no system the listing has no recipe for', () => {
    const shelves = workshopShelves({
      summaries: [craftable('a')],
      systems: [
        { id: 'alchemy', name: 'Alchemy', description: '', img: null },
        { id: 'unseen', name: 'Unseen', description: '', img: null },
      ],
    });
    assert.deepEqual(idsOf(shelves.systems), ['alchemy']);
  });

  it('reads the systems from the recipes when the listing carries none', () => {
    const shelves = workshopShelves({ summaries: [craftable('a')], systems: undefined });
    assert.deepEqual(
      shelves.systems.map((system) => [system.id, system.name, system.img]),
      [['alchemy', 'Alchemy', null]]
    );
  });

  it('keeps the favourites in the player order and drops an id the listing lacks', () => {
    const shelves = workshopShelves({
      summaries: [craftable('a'), craftable('b')],
      favouriteIds: ['b', 'gone', 'a'],
      shoppingIds: ['a'],
    });
    assert.deepEqual(idsOf(shelves.favourites), ['b', 'a']);
    assert.deepEqual(idsOf(shelves.shopping), ['a']);
  });
});

describe('the listing systems', () => {
  const systems = {
    alchemy: { name: 'Alchemy', description: 'Brews.', img: ' icons/a.webp ' },
    cooking: { name: 'Cooking', img: ' '.repeat(3) },
  };

  it('names each system once, in the order its first recipe appears, with a trimmed picture or none', () => {
    const summaries = [
      { systemId: 'cooking' },
      { systemId: 'alchemy' },
      { systemId: 'cooking' },
      { systemId: null },
    ];
    assert.deepEqual(
      buildListingSystems(summaries, (id) => systems[id]),
      [
        { id: 'cooking', name: 'Cooking', description: '', img: null },
        { id: 'alchemy', name: 'Alchemy', description: 'Brews.', img: 'icons/a.webp' },
      ]
    );
  });

  it('names no system a recipe has not already shown, and carries nothing but its four fields', () => {
    const listed = buildListingSystems([{ systemId: 'alchemy' }], (id) => ({
      ...systems[id],
      secretGmNotes: 'leak',
      recipes: ['x'],
    }));
    assert.deepEqual(
      Object.keys(listed[0]).sort((left, right) => left.localeCompare(right)),
      ['description', 'id', 'img', 'name']
    );
    assert.deepEqual(
      buildListingSystems([], () => systems.alchemy),
      []
    );
  });

  it('falls back to the recipe’s system name when the system is not found', () => {
    assert.equal(
      buildListingSystems([{ systemId: 'x', systemName: 'Lost' }], () => null)[0].name,
      'Lost'
    );
  });
});
