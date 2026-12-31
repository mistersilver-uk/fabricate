/** The pure half of the world Component screens. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  COMPONENT_SECTIONS,
  componentEssenceMapsEqual,
  normalizeComponentEssenceMap,
  resolveComponentScope,
} from '../../src/systems/componentScope.js';
import {
  componentScopeValidation,
  componentScopeValidationPresentation,
} from '../../src/ui/model/componentScopeValidation.js';
import {
  COMPONENT_CATEGORY_FILTER_NONE,
  componentCategoryFilter,
} from '../../src/ui/svelte/apps/manager/scoped/componentCategoryFilter.js';
import {
  componentAttributionNote,
  componentBulkDeleteNote,
  componentBulkDeletePlan,
  componentBulkEssenceCarried,
  componentBulkEssencePlan,
  componentCategoryInheritOffered,
  componentCategoryNote,
  componentDeleteNote,
  componentEssenceChips,
  componentEssenceFilter,
  componentEssenceInheritOffered,
  componentEssenceNote,
  componentHoldingSystemNames,
  componentRowEssenceChips,
  componentWorldEssenceNote,
  componentRowStats,
  componentSalvageInLabel,
  componentSalvageSummary,
  componentWorldCategoryNote,
  componentWorldEssenceMap,
  componentWorldTagNote,
  mergeStagedEssences,
  offeredWorldComponentCategories,
} from '../../src/ui/svelte/apps/manager/scoped/componentScoped.js';
import { createKeyedI18n, rendered } from '../helpers/localizedCopy.js';

/** The keyed localizer these leaves take: each key renders as a token carrying its filled slots. */
const i18n = createKeyedI18n({ fillSlots: true });
const phrase = (key, _fallback, data) => i18n.format(key, data);

const SYSTEM = 'Forge';
const SCOPED = 'FABRICATE.Admin.Manager.Scoped.Component';
const COMPONENT = 'FABRICATE.Admin.Manager.Component';
const VALIDATION = `${SCOPED}.Validation`;
const SHARED = {
  editor: [
    `${COMPONENT}.SharedNoteEditorNone`,
    `${COMPONENT}.SharedNoteEditorOne`,
    `${COMPONENT}.SharedNoteEditor`,
  ],
  list: [
    `${COMPONENT}.SharedNoteListNone`,
    `${COMPONENT}.SharedNoteListOne`,
    `${COMPONENT}.SharedNoteList`,
  ],
};
const INHERIT_ONE = `${SCOPED}.WorldCategoryInheritOne`;
const INHERIT_MANY = `${SCOPED}.WorldCategoryInherit`;
const OVERRIDE_ONE = `${SCOPED}.WorldCategoryOverrideOne`;
const OVERRIDE_MANY = `${SCOPED}.WorldCategoryOverride`;
const WORLD_NONE = `${SCOPED}.WorldCategoryNoneNote`;
const worldNote = (inheritKey, inheriting, members, overrideKey, overriding) =>
  `${rendered(inheritKey, { inheriting: String(inheriting), members: String(members) })} · ` +
  rendered(overrideKey, { overriding: String(overriding) });
const sharedNote = (key, count) => rendered(key, { count: String(count), system: SYSTEM });

/** A one-component world corpus, with the inherit switch and the world category as parameters. */
function corpus({ inheriting, worldCategory }) {
  return {
    entities: [{ id: 'ingot', name: 'Iron Ingot' }],
    defaults: worldCategory === undefined ? [] : [{ id: 'ingot', category: worldCategory }],
    membership: [{ entityId: 'ingot', systemId: 'sys-forge', inherit: { category: inheriting } }],
  };
}

/** The system's own surviving in-system array, which carries its own category. */
const IN_SYSTEM = [{ id: 'ingot', name: 'Iron Ingot', category: 'ingot', tags: [] }];

describe('the component read union answers an inheriting category from the world default', () => {
  // The world category is the premise every inheriting row relies on.
  it('resolves the WORLD value when the section is marked inheriting', () => {
    const [row] = resolveComponentScope(
      corpus({ inheriting: true, worldCategory: 'reagent' }),
      'sys-forge',
      IN_SYSTEM
    );
    assert.equal(
      row.category,
      'reagent',
      'an inheriting section resolves from the world default, on the shipped field name'
    );
  });

  it('and the IN-SYSTEM value when the section is marked overriding', () => {
    // THE POSITIVE CONTROL. Without it the assertion above is satisfied by an implementation
    // that always answers the world value, which would revert every system's own category.
    const [row] = resolveComponentScope(
      corpus({ inheriting: false, worldCategory: 'reagent' }),
      'sys-forge',
      IN_SYSTEM
    );
    assert.equal(row.category, 'ingot', 'an overriding section answers the in-system record');
  });

  it('and the in-system value when the world default authored NOTHING', () => {
    // THE SECOND CONTROL, and it is what the note's third branch exists for: an UNAUTHORED world
    // category applies nothing, so an inheriting system keeps its own value and is not
    // "following the world value" at all.
    const [row] = resolveComponentScope(
      corpus({ inheriting: true, worldCategory: undefined }),
      'sys-forge',
      IN_SYSTEM
    );
    assert.equal(row.category, 'ingot', 'an unauthored world section applies nothing');
  });
});

describe('the world category picker refuses the reserved bucket', () => {
  // A plain-equality implementation passes every fixture that spells the bucket one way,
  // and ships a control through which `General` reaches the world defaults — where
  // `resolveComponentCategory` treats it as authored and the union then writes it onto every
  // inheriting row, resetting each of them on the first resolve.
  it('drops every spelling of the bucket, case- and whitespace-insensitively', () => {
    const offered = offeredWorldComponentCategories([
      'general',
      'General',
      ' GENERAL ',
      'ingot',
      'reagent',
    ]);
    assert.deepEqual(offered, ['ingot', 'reagent']);
  });

  it('and the offered set is NON-EMPTY, so the assertion above is a measurement', () => {
    // Without this an implementation that returned `[]` for every input would satisfy the
    // refusal assertion completely.
    assert.ok(offeredWorldComponentCategories(['ingot']).length > 0);
  });

  it('withholds the inherit affordance only when NO world value is authored', () => {
    assert.equal(componentCategoryInheritOffered('reagent'), true);
    assert.equal(componentCategoryInheritOffered(''), false);
    assert.equal(componentCategoryInheritOffered('   '), false);
    assert.equal(componentCategoryInheritOffered(undefined), false);
  });
});

describe('the system-scope category note branches on the WORLD VALUE first', () => {
  // An implementation that tested the switch first tells an inheriting system
  // it is "following the world value" over a value that does not exist.
  it('states the unauthored branch whichever way the switch is set', () => {
    for (const inheriting of [true, false]) {
      const note = componentCategoryNote(
        { worldCategory: '', inheriting, systemName: SYSTEM },
        phrase
      );
      assert.equal(note.state, 'unset');
      assert.equal(note.text, rendered(`${SCOPED}.CatNoteUnset`));
    }
  });

  it('states the inheriting branch on the INFO tone, never a raw hex', () => {
    const note = componentCategoryNote(
      { worldCategory: 'reagent', inheriting: true, systemName: SYSTEM },
      phrase
    );
    assert.equal(note.state, 'inherited');
    assert.equal(note.tone, 'info');
    assert.equal(note.text, rendered(`${SCOPED}.CatNoteInherited`));
  });

  it('and names the world value and the system when the switch is off', () => {
    const note = componentCategoryNote(
      { worldCategory: 'reagent', inheriting: false, systemName: SYSTEM },
      phrase
    );
    assert.equal(note.state, 'overridden');
    assert.equal(
      note.text,
      rendered(`${SCOPED}.CatNoteOverridden`, { category: 'reagent', system: SYSTEM })
    );
  });
});

describe('the attribution sentence is clamped at zero', () => {
  // The prototype's own `system` string is unclamped, so transcribing it renders
  // `shared with -1 other systems` for a component no system has adopted.
  const noteFor = (surface, memberCount) =>
    componentAttributionNote({ surface, memberCount, systemName: SYSTEM }, phrase);

  it('states no sharing for a component held by one system, or by none', () => {
    // Every imported component starts held by one system, so this is the default.
    for (const memberCount of [1, 0]) {
      assert.equal(noteFor('list', memberCount), sharedNote(SHARED.list[0], 0));
      assert.equal(noteFor('editor', memberCount), sharedNote(SHARED.editor[0], 0));
    }
  });

  it('and 2 other systems for a component three systems hold', () => {
    // The positive control: with the count above zero the clamp is invisible, which is exactly
    // why the zero fixture is the one that proves the clamp.
    assert.equal(noteFor('list', 3), sharedNote(SHARED.list[2], 2));
    assert.equal(noteFor('editor', 3), sharedNote(SHARED.editor[2], 2));
  });

  it('and pluralises the singular case rather than saying "1 other systems"', () => {
    assert.equal(noteFor('list', 2), sharedNote(SHARED.list[1], 1));
    assert.equal(noteFor('editor', 2), sharedNote(SHARED.editor[1], 1));
  });

  it('and still counts the others past two', () => {
    assert.equal(noteFor('list', 5), sharedNote(SHARED.list[2], 4));
    assert.equal(noteFor('editor', 5), sharedNote(SHARED.editor[2], 4));
  });

  it('and the ENTRY surface counts members rather than OTHERS, in all three branches', () => {
    // THE THIRD SURFACE WAS UNTESTED, and it is the one that cannot reuse either sentence above.
    const entryNote = (memberCount) =>
      componentAttributionNote({ surface: 'entry', memberCount }, phrase);

    assert.equal(entryNote(0), rendered(`${SCOPED}.SharedNoteEntryNone`));
    assert.equal(entryNote(1), rendered(`${SCOPED}.SharedNoteEntryOne`, { count: '1' }));
    // AND IT IS NOT THE LIST SENTENCE WITH A DIFFERENT COUNT. A surface that fell through to the
    // default branch would answer `2 other systems` for three members and read plausibly.
    assert.equal(entryNote(3), rendered(`${SCOPED}.SharedNoteEntry`, { count: '3' }));
  });
});

describe('the world category note pluralises BOTH of its counts', () => {
  // The counts pluralise on DIFFERENT numbers — the left clause on the member total, the right on
  // the override count — so a single composed sentence with one plural rule cannot be right for
  // both.
  const noteFor = (members, inheriting) =>
    componentWorldCategoryNote(
      { membershipCount: members, inheritCounts: { category: inheriting } },
      phrase
    );

  it('says "1 system inherits" and "1 overrides" on the one-system record', () => {
    assert.equal(noteFor(1, 0), worldNote(INHERIT_ONE, 0, 1, OVERRIDE_ONE, 1));
    assert.equal(noteFor(1, 1), worldNote(INHERIT_ONE, 1, 1, OVERRIDE_MANY, 0));
  });

  it('and keeps the plural forms where they are right', () => {
    // The positive control: an implementation that simply swapped in the singular strings would
    // pass the case above and fail here.
    assert.equal(noteFor(6, 1), worldNote(INHERIT_MANY, 1, 6, OVERRIDE_MANY, 5));
  });

  it('and states the unused case as a sentence rather than as a fraction of nothing', () => {
    assert.equal(noteFor(0, 0), rendered(WORLD_NONE));
  });
});

describe('the delete note refuses while any system holds rules', () => {
  // The in-use branch is refusal copy, not the prototype's proceed copy.
  const control = {
    remove: rendered(`${SCOPED}.Entry.RemoveFromSystem`),
    systemsTitle: rendered(`${SCOPED}.Entry.SystemsTitle`),
  };

  it('names the systems and the control that frees them', () => {
    const held = [SYSTEM, 'Alchemy'];
    const note = componentDeleteNote(held, phrase);
    assert.equal(note.refused, true);
    const refused = { count: String(held.length), systems: held.join(', '), ...control };
    assert.equal(note.text, rendered(`${SCOPED}.DeleteRefused`, refused));
    assert.equal(
      componentDeleteNote([held[0]], phrase).text,
      rendered(`${SCOPED}.DeleteRefusedOne`, { count: '1', systems: held[0], ...control })
    );
  });

  it('lists the first three and counts the rest', () => {
    const held = ['A', 'B', 'C', 'D', 'E'];
    const note = componentDeleteNote(held, phrase);
    const more = { names: held.slice(0, 3).join(', '), count: String(held.length - 3) };
    const systems = rendered(`${SCOPED}.DeleteReachMore`, more);
    const refused = { count: String(held.length), systems, ...control };
    assert.equal(note.text, rendered(`${SCOPED}.DeleteRefused`, refused));
  });

  it('and states that no system holds it when none does', () => {
    const note = componentDeleteNote([], phrase);
    assert.equal(note.refused, false);
    assert.equal(note.text, rendered(`${SCOPED}.DeleteFree`));
  });
});

describe('only a system holding a row and a membership holds a component', () => {
  const systems = [
    { systemId: 'a', systemName: 'Forge', member: true, holdsRow: true },
    { systemId: 'b', systemName: 'Alchemy', member: true, holdsRow: false },
    { systemId: 'c', systemName: 'Tide', member: false, holdsRow: true },
  ];

  it('names only the held pair, so an inert membership does not refuse', () => {
    assert.deepEqual(componentHoldingSystemNames(systems), ['Forge']);
    assert.deepEqual(componentHoldingSystemNames(systems.slice(1)), []);
    assert.deepEqual(componentHoldingSystemNames(null), []);
  });

  it('and the bulk plan reads the same list', () => {
    const entries = [
      { id: 'held', entity: { name: 'Ore' }, systems },
      { id: 'inert', entity: { name: 'Ash' }, systems: systems.slice(1) },
    ];
    assert.deepEqual(componentBulkDeletePlan(entries, ['held', 'inert']), {
      deletable: ['inert'],
      blocked: [{ id: 'held', name: 'Ore', systemNames: ['Forge'] }],
    });
  });

  it('and the bulk notes end with the bulk panel direction', () => {
    const held = { id: 'held', name: 'Ore', systemNames: ['Forge'] };
    const detail = rendered(`${SCOPED}.BulkDeleteHeldEntry`, {
      name: held.name,
      systems: held.systemNames.join(', '),
    });
    const removeFrom = rendered(`${SCOPED}.BulkRemoveFrom`);
    assert.equal(
      componentBulkDeleteNote({ deletable: ['x'], blocked: [] }, phrase).text,
      rendered(`${SCOPED}.BulkDeleteNote`)
    );
    assert.equal(
      componentBulkDeleteNote({ deletable: [], blocked: [held] }, phrase).text,
      rendered(`${SCOPED}.BulkDeleteAllHeld`, { detail, removeFrom })
    );
    assert.equal(
      componentBulkDeleteNote({ deletable: ['x'], blocked: [held] }, phrase).text,
      rendered(`${SCOPED}.BulkDeleteSkipping`, {
        deletable: '1',
        count: '2',
        skipped: '1',
        detail,
        removeFrom,
      })
    );
  });
});

describe('the catalogue row states its two reach counts as a value over a label', () => {
  it('states the membership fraction for a component no system holds', () => {
    const row = componentRowStats({ membershipCount: 0, recipeCount: 0 }, 3, phrase);
    const systems = row.stats.find((stat) => stat.id === 'systems');
    assert.equal(systems.value, rendered(`${SCOPED}.MemberRatio`, { members: '0', systems: '3' }));
    assert.equal(systems.label, rendered(`${SCOPED}.SystemStatLabel`));
  });

  it('and counts both reaches for one two systems hold', () => {
    const row = componentRowStats({ membershipCount: 2, recipeCount: 4 }, 3, phrase);
    assert.equal(
      row.stats.find((stat) => stat.id === 'systems').value,
      rendered(`${SCOPED}.MemberRatio`, { members: '2', systems: '3' })
    );
    const recipes = row.stats.find((stat) => stat.id === 'recipes');
    assert.equal(recipes.value, '4');
    assert.equal(recipes.label, rendered(`${SCOPED}.RecipeStatLabel`));
  });
});

describe('the world entry notes count MEMBERS only', () => {
  it('says no system has rules for an unadopted component', () => {
    assert.equal(
      componentWorldCategoryNote({ membershipCount: 0, inheritCounts: { category: 0 } }, phrase),
      rendered(WORLD_NONE)
    );
  });

  it('and splits the member count between inheriting and overriding', () => {
    assert.equal(
      componentWorldCategoryNote({ membershipCount: 4, inheritCounts: { category: 3 } }, phrase),
      // `1 overrides` is singular: the two clauses pluralise on different counts.
      worldNote(INHERIT_MANY, 3, 4, OVERRIDE_ONE, 1)
    );
  });

  it('states the tag list with its muting exceptions', () => {
    const note = componentWorldTagNote(
      {
        defaults: { tags: ['ore', 'bulk'] },
        systems: [
          { member: true, mutedTags: ['bulk'] },
          { member: true, mutedTags: [] },
          { member: false, mutedTags: ['ore'] },
        ],
      },
      phrase
    );
    // The non-member's muted list is NOT counted: it names a record the resolver never reaches.
    const applied = rendered(`${SCOPED}.WorldTagsSet`, { count: '2' });
    assert.equal(note, applied + rendered(`${SCOPED}.WorldTagsMutedOne`, { count: '1' }));
  });

  it('and CLAIMS NO REACH when nothing is muted, because the tags reach nothing yet', () => {
    // The note does not close ` in every system that has rules`: world tags are merged
    // by the resolver only and the read union discards them, so no system sees this list.
    const note = componentWorldTagNote(
      { defaults: { tags: ['ore'] }, systems: [{ member: true, mutedTags: [] }] },
      phrase
    );
    assert.equal(note, rendered(`${SCOPED}.WorldTagsSetOne`, { count: '1' }));
  });
});

describe('the entry validation check set renders at its declared severity', () => {
  // The two `warn` severities are load-bearing: promoting `No world category` to blocking
  // makes a legitimately blank entry look broken while still satisfying a presence-only check.
  const blank = {
    name: 'Iron Ingot',
    hasSourceLink: false,
    worldCategory: '',
    worldTags: [],
    systemKnown: true,
    member: true,
    systemName: SYSTEM,
    resolvedCategory: '',
  };

  it('presents every check the evaluator returned, and no others', () => {
    const { checks, groups } = componentScopeValidationPresentation(blank, phrase);
    const presented = groups.flatMap((group) => group.rows.map((row) => row.id));
    assert.deepEqual(
      [...presented].sort(),
      checks.map((check) => check.id).sort(),
      'the row builder FILTERS BEFORE IT MAPS, so a registered-but-unpresented check is dropped ' +
        'in silence rather than throwing; this is what would catch one'
    );
  });

  it('warns on a blank classification and blocks on a missing source', () => {
    const { groups, counts } = componentScopeValidationPresentation(blank, phrase);
    const byId = new Map(groups.flatMap((group) => group.rows).map((row) => [row.id, row]));

    assert.equal(byId.get('worldCategory').status, 'warn');
    assert.equal(byId.get('worldTags').status, 'warn');
    assert.equal(byId.get('source').status, 'block');
    assert.equal(byId.get('systemCategory').status, 'block');
    assert.ok(counts.warnings >= 2, 'a blank classification warns twice');
    assert.ok(counts.blocking >= 1, 'and an unlinked record blocks');
  });

  it('titles the two failing classification rows in the words the validation list shows', () => {
    const { groups } = componentScopeValidationPresentation(blank, phrase);
    const titles = groups.flatMap((group) => group.rows.map((row) => row.title));
    assert.ok(titles.includes(rendered(`${VALIDATION}.WorldCategoryMissing`)));
    assert.ok(titles.includes(rendered(`${VALIDATION}.WorldTagsMissing`)));
    assert.ok(titles.includes(rendered(`${VALIDATION}.SourceMissing`)));
  });

  it('RETURNS after the system-rules gate rather than reporting passes about no record', () => {
    const { checks } = componentScopeValidation({ ...blank, member: false });
    const ids = checks.map((check) => check.id);
    assert.ok(ids.includes('systemRules'), 'the gate itself is reported');
    assert.ok(
      !ids.includes('systemCategory'),
      'and the check it gates is OMITTED, not reported as a pass about a record nobody authored'
    );
  });

  it('and the gate itself WARNS rather than blocking', () => {
    // A world component with no rules in the system in view is a normal state — the catalogue holds
    // every component, and a system adopts the ones it wants — so the check is guidance, not a
    // hazard: it must not block a save of the world record.
    const { groups, counts } = componentScopeValidationPresentation(
      { ...blank, member: false },
      phrase
    );
    const row = groups.flatMap((group) => group.rows).find((entry) => entry.id === 'systemRules');
    assert.ok(Boolean(row), 'the gate renders a row');
    assert.equal(row.status, 'warn');
    assert.equal(row.title, rendered(`${VALIDATION}.SystemRulesMissing`, { system: SYSTEM }));
    assert.ok(counts.warnings >= 1, 'it counts toward Warnings');
    assert.ok(counts.blocking >= 1, 'and the missing source still blocks on its own');
  });

  it('omits the whole system pass when no crafting system is in view', () => {
    const { checks } = componentScopeValidation({ ...blank, systemKnown: false });
    assert.deepEqual(
      checks.map((check) => check.id),
      ['source', 'name', 'worldCategory', 'worldTags']
    );
  });

  it('BLOCKS on an empty name, which no fixture in this file ever drove', () => {
    // `name` is a blocking check and every fixture here named the record `Iron Ingot`, so
    // collapsing the evaluator's `trimmed(context.name) ? 'authored' : 'missing'` to a bare
    // `'authored'` left this whole file green at 32/32 and the entry's mounted suite green at
    // 64/64.
    const { groups, counts } = componentScopeValidationPresentation(
      { ...blank, name: '   ', hasSourceLink: true, resolvedCategory: 'Refined' },
      phrase
    );
    const row = groups.flatMap((group) => group.rows).find((entry) => entry.id === 'name');
    assert.ok(Boolean(row), 'the identity group renders a row for the name');
    assert.equal(row.status, 'block');
    assert.equal(row.title, rendered(`${VALIDATION}.NameMissing`));
    assert.equal(
      counts.blocking,
      1,
      'and it is the ONLY blocking row on this fixture, so the tally is its own rather than the ' +
        'missing source item being counted twice'
    );
  });

  it('and a named record passes that row, so the check is discriminating', () => {
    const { groups, counts } = componentScopeValidationPresentation(
      { ...blank, hasSourceLink: true, resolvedCategory: 'Refined' },
      phrase
    );
    const row = groups.flatMap((group) => group.rows).find((entry) => entry.id === 'name');
    assert.equal(row.status, 'pass');
    assert.equal(row.title, rendered(`${VALIDATION}.NameSet`));
    assert.equal(counts.blocking, 0);
  });

  it('and the world-tag row counts ONE tag in the singular', () => {
    // Reviewer finding 9: `WorldTagsSet` shipped as `{count} world tags set` with no `…One` twin,
    // so a record with exactly one world tag rendered `1 world tags set`.
    const titleFor = (worldTags) =>
      componentScopeValidationPresentation(
        { ...blank, worldTags, hasSourceLink: true, resolvedCategory: 'Refined' },
        phrase
      )
        .groups.flatMap((group) => group.rows)
        .find((entry) => entry.id === 'worldTags').title;

    assert.equal(titleFor(['ore']), rendered(`${VALIDATION}.WorldTagsSetOne`, { count: '1' }));
    assert.equal(
      titleFor(['ore', 'fuel']),
      rendered(`${VALIDATION}.WorldTagsSet`, { count: '2' })
    );
  });

  it('and reports SIX passes on a complete record, so failure is discriminating', () => {
    const { counts } = componentScopeValidation({
      name: 'Iron Ingot',
      hasSourceLink: true,
      worldCategory: 'ingot',
      worldTags: ['ore'],
      systemKnown: true,
      member: true,
      resolvedCategory: 'ingot',
    });
    assert.equal(counts.warnings, 0);
    assert.equal(counts.blocking, 0);
    assert.equal(counts.passing, 6);
  });
});

describe('the inspector’s `Salvage in` heading names the system as its own node', () => {
  // The reference draws `Salvage in {{ d.sysName }}` as the caption and the name in two text
  // nodes of one line, not as one localized string.
  const SALVAGE_IN = `${COMPONENT}.SalvageIn`;
  const text = (key) => i18n.localize(key);
  const only = (template) => (key) => (key === SALVAGE_IN ? template : i18n.localize(key));

  it('splits the shipped template around the system token, which stays the name', () => {
    const parts = componentSalvageInLabel(SYSTEM, text);
    assert.equal(parts.name, SYSTEM);
    assert.equal(parts.lead + parts.name + parts.trail, rendered(SALVAGE_IN, { system: SYSTEM }));
  });

  it('keeps a translation that puts the name FIRST, so the token is honoured wherever it sits', () => {
    const parts = componentSalvageInLabel(SYSTEM, only('{system}: caption'));
    assert.deepEqual(parts, { lead: '', name: SYSTEM, trail: ': caption' });
    assert.equal(parts.lead + parts.name + parts.trail, `${SYSTEM}: caption`);
  });

  it('and a template with no token still draws the name, after the caption', () => {
    assert.deepEqual(componentSalvageInLabel(SYSTEM, only('caption')), {
      lead: 'caption ',
      name: SYSTEM,
      trail: '',
    });
  });
});

describe('the inspector’s salvage note', () => {
  const base = { featureEnabled: true, componentEnabled: true, modeLabel: 'Routed by check' };
  const part = (name, data) => phrase(`${COMPONENT}.${name}`, '', data);

  it('counts result sets for a routed system and states no DC where none is passed', () => {
    const note = componentSalvageSummary(
      { ...base, routed: true, setCount: 3, resultCount: 0, dc: null },
      phrase
    );
    assert.ok(note.includes(part('InspectorSalvageSets', { count: 3 })), note);
    assert.ok(!note.includes(part('InspectorSalvageResults', { count: 0 })), note);
    assert.equal(
      note,
      part('InspectorSalvageNoDc', {
        mode: 'Routed by check',
        results: part('InspectorSalvageSets', { count: 3 }),
      })
    );
  });

  it('states the DC a routed relative check carries, and the singular set', () => {
    const note = componentSalvageSummary({ ...base, routed: true, setCount: 1, dc: 12 }, phrase);
    assert.equal(
      note,
      part('InspectorSalvageWithDc', {
        mode: 'Routed by check',
        dc: 12,
        results: part('InspectorSalvageSetsOne', { count: 1 }),
      })
    );
  });

  it('leaves the ordered results of the other modes as they were', () => {
    const note = componentSalvageSummary(
      { ...base, modeLabel: 'Progressive', resultCount: 2, dc: 4 },
      phrase
    );
    assert.equal(
      note,
      part('InspectorSalvageWithDc', {
        mode: 'Progressive',
        dc: 4,
        results: part('InspectorSalvageResults', { count: 2 }),
      })
    );
  });
});

// The world bulk `Essence values` group writes the world section.
describe('the world bulk essence instruction is ONE world write per changed record', () => {
  // Three world records, each carrying a different world map: `coal` has an elected map, `ingot` an
  // authored EMPTY one, and `orphan` none at all.
  const ENTRIES = [
    { id: 'coal', defaults: { category: 'Raw', essences: { flame: 2, tide: 1 } } },
    { id: 'ingot', defaults: { category: 'Refined', essences: {} } },
    { id: 'orphan' },
    { id: 'resin', defaults: { essences: { flame: 9 } } },
  ];
  const ROSTER = [
    { id: 'sys-forge', components: [{ id: 'orphan', essences: { earth: 4 } }] },
  ];

  it('merges the staged map over each record’s WORLD map: a positive value sets, a zero strips, an unnamed key is left alone', () => {
    assert.deepEqual(mergeStagedEssences({ flame: 2, tide: 1 }, { flame: 3, tide: 0, earth: 1 }), {
      flame: 3,
      earth: 1,
    });
    assert.deepEqual(mergeStagedEssences({}, { flame: 0 }), {}, 'a strip of nothing is nothing');
    assert.deepEqual(mergeStagedEssences({ flame: 2 }, { flame: 'x' }), { flame: 2 }, 'a non-number is ignored');
  });

  it('plans one `updateWorldDefaultSection(id, "essences", map)` per SELECTED record whose map changes, in selection order', () => {
    assert.deepEqual(
      componentBulkEssencePlan(['coal', 'ingot', 'orphan'], { flame: 3, tide: 0 }, { entries: ENTRIES, systems: ROSTER }),
      [
        { entityId: 'coal', essences: { flame: 3 } },
        { entityId: 'ingot', essences: { flame: 3 } },
        // `orphan` has no world section: the union fallback (`earth: 4`) is its current map, so
        // the write carries it forward beside the staged value rather than erasing it.
        { entityId: 'orphan', essences: { earth: 4, flame: 3 } },
      ]
    );
  });

  it('skips a record whose world map would not change, and plans nothing for an empty instruction', () => {
    assert.deepEqual(
      componentBulkEssencePlan(['coal', 'ingot'], { flame: 2 }, { entries: ENTRIES, systems: ROSTER }),
      [{ entityId: 'ingot', essences: { flame: 2 } }],
      '`coal` already carries flame at 2, so only `ingot` is written'
    );
    assert.deepEqual(
      componentBulkEssencePlan(['coal', 'ingot'], { earth: 0 }, { entries: ENTRIES, systems: ROSTER }),
      [],
      'a strip of an essence nobody carries writes nothing'
    );
    assert.deepEqual(componentBulkEssencePlan(['coal'], {}, { entries: ENTRIES, systems: ROSTER }), []);
    assert.deepEqual(componentBulkEssencePlan(['coal'], { flame: 1 }, {}), [
      { entityId: 'coal', essences: { flame: 1 } },
    ], 'an unknown record is written from an empty base rather than skipped');
  });

  it('counts the `n/N` off each selected record’s WORLD map', () => {
    assert.deepEqual(
      componentBulkEssenceCarried(['coal', 'ingot', 'orphan'], { entries: ENTRIES, systems: ROSTER }),
      { flame: 1, tide: 1, earth: 1 }
    );
    assert.deepEqual(componentBulkEssenceCarried([], { entries: ENTRIES }), {});
    assert.deepEqual(
      componentBulkEssenceCarried(['resin'], { entries: ENTRIES }),
      { flame: 1 },
      'the count reads the world section, never a system roster'
    );
  });
});

// The entry's essence card and the editor's inherit choice.
describe('the essence inherit choice is offered exactly when the world has AUTHORED a map', () => {
  it('offers it for a map, including an authored EMPTY one, and withholds it for absence', () => {
    assert.equal(componentEssenceInheritOffered({ flame: 2 }), true);
    assert.equal(componentEssenceInheritOffered({}), true, '`{}` is an authored "no essences"');
    assert.equal(componentEssenceInheritOffered(undefined), false);
    assert.equal(componentEssenceInheritOffered(null), false);
    assert.equal(componentEssenceInheritOffered([]), false, 'an array is not a map');
    assert.equal(componentEssenceInheritOffered('flame'), false);
  });
});

describe('the system-scope essence note has the category note’s three branches', () => {
  it('is muted and `unset` when the world authored nothing', () => {
    const note = componentEssenceNote({ worldEssences: undefined, inheriting: true, systemName: SYSTEM }, phrase);
    assert.equal(note.state, 'unset');
    assert.equal(note.tone, 'muted');
    assert.equal(note.text, rendered(`${COMPONENT}.EssencesEdit.NoteUnset`));
  });

  it('is info and `inherited` while the switch is on', () => {
    const note = componentEssenceNote({ worldEssences: { flame: 2 }, inheriting: true, systemName: SYSTEM }, phrase);
    assert.equal(note.state, 'inherited');
    assert.equal(note.tone, 'info');
    assert.equal(note.icon, 'fas fa-earth-americas');
    assert.equal(note.text, rendered(`${COMPONENT}.EssencesEdit.NoteInherited`));
  });

  it('is warning and `overridden` while the switch is off, naming the system', () => {
    const note = componentEssenceNote({ worldEssences: {}, inheriting: false, systemName: SYSTEM }, phrase);
    assert.equal(note.state, 'overridden');
    assert.equal(note.tone, 'warning');
    assert.equal(
      note.text,
      rendered(`${COMPONENT}.EssencesEdit.NoteOverridden`, { system: SYSTEM })
    );
  });
});

describe('the world entry’s essence note counts inheriting and overriding members', () => {
  // `membershipCount` is the projection's own member tally, which is what the note counts against.
  const entry = (inheriting, members) => ({
    membershipCount: members,
    inheritCounts: { category: 0, essences: inheriting },
  });

  it('reads the two clauses off `inheritCounts.essences`, pluralised independently', () => {
    const noteFor = (inherit, members) => componentWorldEssenceNote(entry(inherit, members), phrase);
    assert.equal(noteFor(2, 3), worldNote(INHERIT_MANY, 2, 3, OVERRIDE_ONE, 1));
    assert.equal(noteFor(0, 1), worldNote(INHERIT_ONE, 0, 1, OVERRIDE_ONE, 1));
    assert.equal(noteFor(2, 2), worldNote(INHERIT_MANY, 2, 2, OVERRIDE_MANY, 0));
  });

  it('says so when no system has rules for the record', () => {
    assert.equal(componentWorldEssenceNote(entry(0, 0), phrase), rendered(WORLD_NONE));
  });

  it('and the category note is the SAME sentence over the other section, so the two cannot drift', () => {
    const both = { membershipCount: 3, inheritCounts: { category: 1, essences: 2 } };
    const category = componentWorldCategoryNote(both, phrase);
    assert.equal(category, worldNote(INHERIT_MANY, 1, 3, OVERRIDE_MANY, 2));
    const essences = componentWorldEssenceNote(both, phrase);
    assert.equal(essences, worldNote(INHERIT_MANY, 2, 3, OVERRIDE_ONE, 1));
  });
});

describe('an essence map is drawn as chips over the world catalogue, in its order', () => {
  const ESSENCES = [
    { id: 'flame', name: 'Flame', icon: 'fas fa-fire', colorToken: 'ember' },
    { id: 'earth', name: 'Earth' },
    { id: 'tide' },
  ];

  it('draws one chip per POSITIVE value the catalogue names, with the roster’s glyph and colour', () => {
    assert.deepEqual(componentEssenceChips({ tide: 1, flame: 2, ghost: 3, earth: 0 }, ESSENCES), [
      { id: 'flame', name: 'Flame', icon: 'fas fa-fire', colorToken: 'ember', quantity: 2 },
      { id: 'tide', name: 'tide', icon: 'fas fa-mortar-pestle', colorToken: '', quantity: 1 },
    ]);
    assert.deepEqual(componentEssenceChips({}, ESSENCES), []);
    assert.deepEqual(componentEssenceChips(null, ESSENCES), []);
    assert.deepEqual(componentEssenceChips({ flame: 2 }, []), []);
  });
});

// The row's essences and the essence filter.
describe('the catalogue reads one essence map per world component', () => {
  // `coal` carries flame in two systems at two values and tide in one; `ingot` carries an
  // essence the world catalogue does not list; `resin` carries a zero and a NaN.
  const ROSTER = [
    {
      id: 'sys-forge',
      components: [
        { id: 'coal', essences: { flame: 2 } },
        { id: 'ingot', essences: { earth: 1, ghost: 3 } },
      ],
    },
    {
      id: 'sys-alchemy',
      components: [
        { id: 'coal', essences: { flame: 1, tide: 1 } },
        { id: 'resin', essences: { earth: 0, tide: 'x' } },
      ],
    },
    { id: 'sys-bare' },
  ];
  const ESSENCES = [
    { id: 'flame', name: 'Flame', icon: 'fas fa-fire', colorToken: 'ember' },
    { id: 'earth', name: 'Earth', icon: 'fas fa-mountain' },
    { id: 'tide' },
  ];
  const entry = (id) => ({ id, entity: { id, name: id } });

  it('reads the WORLD section first when the record carries one, positive values only', () => {
    // The world essence map is read from `entry.defaults.essences`, where the section write
    // lands, and it wins over whatever the systems carry.
    const sectioned = { ...entry('coal'), defaults: { category: 'Raw', essences: { earth: 3, flame: 0 } } };
    assert.deepEqual(componentWorldEssenceMap(sectioned, ROSTER), { earth: 3 });
    const emptied = { ...entry('coal'), defaults: { essences: {} } };
    assert.deepEqual(componentWorldEssenceMap(emptied, ROSTER), {}, 'an authored EMPTY section is empty');
  });

  it('unions the per-system values where no world section exists, keeping the LARGEST where systems disagree', () => {
    // The union is the fallback for a record without a world essence map.
    assert.deepEqual(componentWorldEssenceMap(entry('coal'), ROSTER), { flame: 2, tide: 1 });
    const unsectioned = { ...entry('coal'), defaults: { category: 'Raw' } };
    assert.deepEqual(componentWorldEssenceMap(unsectioned, ROSTER), { flame: 2, tide: 1 });
  });

  it('drops zero and non-numeric values, and answers nothing for a record no system has rules for', () => {
    assert.deepEqual(componentWorldEssenceMap(entry('resin'), ROSTER), {});
    assert.deepEqual(componentWorldEssenceMap(entry('nobody'), ROSTER), {});
    assert.deepEqual(componentWorldEssenceMap(entry('coal'), null), {});
    assert.deepEqual(componentWorldEssenceMap(null, ROSTER), {});
  });

  it('draws the chips in the WORLD catalogue’s order, with the roster’s name and glyph', () => {
    assert.deepEqual(componentRowEssenceChips(entry('coal'), { systems: ROSTER, essences: ESSENCES }), [
      { id: 'flame', name: 'Flame', icon: 'fas fa-fire', colorToken: 'ember', quantity: 2 },
      { id: 'tide', name: 'tide', icon: 'fas fa-mortar-pestle', colorToken: '', quantity: 1 },
    ]);
  });

  it('draws no chip for an essence the world catalogue does not list', () => {
    assert.deepEqual(componentRowEssenceChips(entry('ingot'), { systems: ROSTER, essences: ESSENCES }), [
      { id: 'earth', name: 'Earth', icon: 'fas fa-mountain', colorToken: '', quantity: 1 },
    ]);
    assert.deepEqual(componentRowEssenceChips(entry('ingot'), { systems: ROSTER, essences: [] }), []);
  });
});

describe('the catalogue’s essence filter is the rules list’s, over the world catalogue', () => {
  const ROSTER = [
    {
      id: 'sys-forge',
      components: [
        { id: 'coal', essences: { flame: 2 } },
        { id: 'ingot', essences: { earth: 1 } },
      ],
    },
  ];
  const ESSENCES = [
    { id: 'flame', name: 'Flame' },
    { id: 'earth', name: 'Earth' },
  ];
  const entry = (id) => ({ id, entity: { id, name: id } });
  const [filter] = componentEssenceFilter({ essences: ESSENCES, systems: ROSTER }, phrase);

  it('is ONE lead-row descriptor with the reference’s option set', () => {
    assert.equal(filter.id, 'essence');
    assert.equal(filter.toolbarRow, 'lead');
    assert.equal(filter.label, rendered(`${SCOPED}.FilterEssence`));
    assert.deepEqual(
      filter.options.map((option) => [option.value, option.label]),
      [
        ['all', rendered(`${SCOPED}.FilterEssenceAll`)],
        ['__any', rendered(`${SCOPED}.FilterEssenceAny`)],
        ['__none', rendered(`${SCOPED}.FilterEssenceNone`)],
        [ESSENCES[0].id, ESSENCES[0].name],
        [ESSENCES[1].id, ESSENCES[1].name],
      ]
    );
  });

  it('applies the reference’s three predicates and a named essence', () => {
    const passes = (value) =>
      ['coal', 'ingot', 'orphan'].filter((id) => filter.matches(entry(id), value));
    assert.deepEqual(passes('all'), ['coal', 'ingot', 'orphan']);
    assert.deepEqual(passes('__any'), ['coal', 'ingot']);
    assert.deepEqual(passes('__none'), ['orphan']);
    assert.deepEqual(passes('flame'), ['coal']);
    assert.deepEqual(passes('earth'), ['ingot']);
    assert.deepEqual(passes('ghost'), [], 'an unknown value matches nothing rather than everything');
  });

  it('is WITHHELD over an empty world essence catalogue', () => {
    assert.deepEqual(componentEssenceFilter({ essences: [], systems: ROSTER }, phrase), []);
    assert.deepEqual(componentEssenceFilter({ systems: ROSTER }, phrase), []);
  });
});

describe('the catalogue’s category filter reads the trimmed `defaults.category`', () => {
  const entry = (id, category = '') => ({ id, defaults: { category } });
  const ENTRIES = [
    entry('a', 'Raw'),
    entry('b', ' Refined '),
    entry('c'),
    entry('d', 'Zed'),
    entry('e', 'Alpha'),
  ];
  const [filter] = componentCategoryFilter(
    { categories: ['Raw', 'Refined'], entries: ENTRIES },
    phrase
  );

  it('is one lead-row descriptor: all, none, the vocabulary, then strays by code point', () => {
    assert.equal(filter.id, 'category');
    assert.equal(filter.toolbarRow, 'lead');
    assert.equal(filter.label, rendered(`${SCOPED}.FilterCategory`));
    assert.deepEqual(
      filter.options.map((option) => [option.value, option.label]),
      [
        ['all', rendered(`${COMPONENT}.CategoryAll`)],
        [COMPONENT_CATEGORY_FILTER_NONE, rendered(`${SCOPED}.NoWorldCategory`)],
        ['Raw', 'Raw'],
        ['Refined', 'Refined'],
        ['Alpha', 'Alpha'],
        ['Zed', 'Zed'],
      ]
    );
  });

  it('matches all, none and the exact stored trim', () => {
    const passes = (value) => ENTRIES.filter((e) => filter.matches(e, value)).map((e) => e.id);
    assert.deepEqual(passes('all'), ['a', 'b', 'c', 'd', 'e']);
    assert.deepEqual(passes(COMPONENT_CATEGORY_FILTER_NONE), ['c']);
    assert.deepEqual(passes('Raw'), ['a']);
    assert.deepEqual(passes('Refined'), ['b'], 'the stored value is trimmed, nothing more');
    assert.deepEqual(passes('raw'), [], 'no case folding');
    assert.deepEqual(passes('ghost'), []);
  });

  it('trims the vocabulary so a padded value still matches and empties drop', () => {
    const [padded] = componentCategoryFilter(
      { categories: [' Raw ', '', '  '], entries: [entry('a', 'Raw')] },
      phrase
    );
    assert.deepEqual(
      padded.options.slice(2).map((option) => option.value),
      ['Raw']
    );
    assert.ok(padded.matches(entry('a', 'Raw'), 'Raw'));
  });

  it('is withheld when no category exists anywhere', () => {
    assert.deepEqual(
      componentCategoryFilter({ categories: [], entries: [entry('c')] }, phrase),
      []
    );
    assert.deepEqual(componentCategoryFilter({}, phrase), []);
  });
});

// The world component record carries an `essences` section beside `category`, on the category
// model exactly: a world map every system with rules for the component inherits unless it
// overrides with its own.

/** A one-component corpus with the essences switch and the world map as parameters. */
function essenceCorpus({ inheriting, worldEssences }) {
  return {
    entities: [{ id: 'ingot', name: 'Iron Ingot' }],
    defaults: worldEssences === undefined ? [] : [{ id: 'ingot', essences: worldEssences }],
    membership: [
      {
        entityId: 'ingot',
        systemId: 'sys-forge',
        inherit: inheriting === undefined ? {} : { essences: inheriting },
      },
    ],
  };
}

/** The system's own surviving in-system row, carrying its own essence map. */
const IN_SYSTEM_ESSENCES = [{ id: 'ingot', name: 'Iron Ingot', essences: { iron: 2 }, tags: [] }];

describe('the component read union answers an inheriting essence map from the world', () => {
  it('declares `essences` as a component section beside `category`', () => {
    assert.deepEqual([...COMPONENT_SECTIONS], ['category', 'essences']);
  });

  it('resolves the WORLD map when the section is marked inheriting', () => {
    const [row] = resolveComponentScope(
      essenceCorpus({ inheriting: true, worldEssences: { fire: 3 } }),
      'sys-forge',
      IN_SYSTEM_ESSENCES
    );
    assert.deepEqual(row.essences, { fire: 3 }, 'the world map is the answer, whole');
    assert.equal(row.inherited.essences, true);
  });

  it('and an OMITTED switch inherits, which is the state "add to system" creates', () => {
    const [row] = resolveComponentScope(
      essenceCorpus({ inheriting: undefined, worldEssences: { fire: 3 } }),
      'sys-forge',
      IN_SYSTEM_ESSENCES
    );
    assert.deepEqual(row.essences, { fire: 3 });
  });

  it('and the IN-SYSTEM map when the section is marked overriding', () => {
    const [row] = resolveComponentScope(
      essenceCorpus({ inheriting: false, worldEssences: { fire: 3 } }),
      'sys-forge',
      IN_SYSTEM_ESSENCES
    );
    assert.deepEqual(row.essences, { iron: 2 }, 'the system keeps its own values');
    assert.equal(row.inherited.essences, false);
  });

  it('and the in-system map when the world default authored NOTHING', () => {
    const [row] = resolveComponentScope(
      essenceCorpus({ inheriting: true, worldEssences: undefined }),
      'sys-forge',
      IN_SYSTEM_ESSENCES
    );
    assert.deepEqual(row.essences, { iron: 2 }, 'absence at world scope is the world saying nothing');
  });

  it('an authored EMPTY world map clears an inheriting system, because `{}` is a value', () => {
    const [row] = resolveComponentScope(
      essenceCorpus({ inheriting: true, worldEssences: {} }),
      'sys-forge',
      IN_SYSTEM_ESSENCES
    );
    assert.deepEqual(row.essences, {}, '"no essences" is authored, not absent');
  });

  it('hands the row a COPY of the world map, never the corpus object itself', () => {
    const corpus = essenceCorpus({ inheriting: true, worldEssences: { fire: 3 } });
    const [row] = resolveComponentScope(corpus, 'sys-forge', IN_SYSTEM_ESSENCES);
    row.essences.fire = 99;
    assert.equal(corpus.defaults[0].essences.fire, 3, 'a consumer edit cannot reach the corpus');
  });
});

describe('the essence section normalizes to a map of positive quantities over trimmed ids', () => {
  it('keeps positive finite quantities, drops the rest, and trims the ids', () => {
    assert.deepEqual(
      normalizeComponentEssenceMap({ ' fire ': 2, water: 0, earth: -1, air: 'x', '': 4, moss: 1.5 }),
      { fire: 2, moss: 1.5 }
    );
  });

  it('answers an EMPTY map for an empty object, which is authored "no essences"', () => {
    assert.deepEqual(normalizeComponentEssenceMap({}), {});
  });

  it('and ABSENCE for anything that is not a plain object', () => {
    for (const junk of [undefined, null, 'fire', 3, ['fire'], true]) {
      assert.equal(normalizeComponentEssenceMap(junk), undefined, `${String(junk)} is not a map`);
    }
  });

  it('answers a NEW object, so a normalized record never aliases the caller\'s map', () => {
    const raw = { fire: 2 };
    const normalized = normalizeComponentEssenceMap(raw);
    assert.notEqual(normalized, raw);
    assert.deepEqual(normalized, raw);
  });

  it('compares two maps by their normalized content, absence reading as empty', () => {
    assert.equal(componentEssenceMapsEqual({ fire: 2, moss: 1 }, { moss: 1, fire: 2 }), true);
    assert.equal(componentEssenceMapsEqual({ fire: 2, water: 0 }, { fire: 2 }), true);
    assert.equal(componentEssenceMapsEqual(undefined, {}), true);
    assert.equal(componentEssenceMapsEqual({ fire: 2 }, { fire: 3 }), false);
    assert.equal(componentEssenceMapsEqual({ fire: 2 }, {}), false);
  });
});
