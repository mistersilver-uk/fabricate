/**
 * The Workpiece's circumstance banner: each state's reading over the lab's
 * `circumstance-*` runs, drawn only while the run's circumstances are on with one listed, its ended,
 * resting and due states as its title with no badge, and the follower the step skips
 * never named.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { circumstanceBanner } from '../../src/ui/presenters/iterative/iterativeCircumstance.js';
import { restReading } from '../../src/ui/presenters/iterative/iterativeRest.js';
import {
  WORKPIECE_NOW,
  installWorkpieceEnv,
  workpieceKeyedLocalize as localize,
  workpieceModel,
} from '../helpers/iterativeJournalListing.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

const ITERATIVE = 'FABRICATE.App.Journal.Iterative';
const L = (key, data = null) => localized(`${ITERATIVE}.${key}`, data);
let restore;
before(() => {
  installWorkpieceEnv();
  restore = installKeyedI18n();
});
after(() => restore());

const HOUR = 3600;
const WORLDS = { resting: 'resting', due: 'restDue' };
const modelOf = (state, mutate = () => {}) =>
  workpieceModel(`iterative-circumstance-${state}`, {
    iterative: WORLDS[state],
    mutate,
    localize,
  });
/** The banner of `view` with its rest read as the Workpiece view reads it, at `now`, worded `when`. */
const bannerAt = (view, now, when) =>
  circumstanceBanner(view, restReading(view.rest, { now, whenOf: () => when, localize }), localize);
const WHEN = 'Day 4 09:30';
const bannerOf = (state, { mutate, now = WORKPIECE_NOW, when = WHEN } = {}) =>
  bannerAt(modelOf(state, mutate).iterative, now, when);

describe('the banner of a worked step', () => {
  test('names this session’s circumstance in its tint, its description, and what follows', () => {
    const { current, follow } = modelOf('working').iterative.circumstance;
    assert.deepEqual(bannerOf('working'), {
      state: 'working',
      id: current.id,
      next: 'always',
      label: L('Circumstance.Kicker'),
      ariaLabel: '',
      title: '',
      badge: { label: current.label, tone: '', tint: current.tint },
      note: current.description,
      follow: L('Circumstance.Then', { label: follow.label }),
    });
  });

  test('reads a rolled follower with its roll and range, and the roll with none', () => {
    const { label, roll, range } = modelOf('follow').iterative.circumstance.follow;
    assert.equal(bannerOf('follow').next, 'rolled');
    assert.equal(
      bannerOf('follow').follow,
      L('Circumstance.ThenOnRange', {
        label,
        roll,
        range: L('Circumstance.Range', { min: range.min, max: range.max }),
      })
    );
    assert.equal(bannerOf('rolled').follow, L('Circumstance.Rolled'));
    assert.equal(bannerOf('rolled').next, 'roll');
  });

  test('drops the range of a follower rolled across 1–100, and reads an open end', () => {
    const follow = (range) => (run) => {
      const good = run.termsSnapshot.iterative.circumstances.list.find((e) => e.id === 'good');
      good.next = { ...good.next, range };
    };
    const value = (range) => bannerOf('follow', { mutate: follow(range) }).follow;
    const { label, roll } = modelOf('follow').iterative.circumstance.follow;
    assert.equal(value({ min: 1, max: 100 }), L('Circumstance.ThenOn', { label, roll, range: '' }));
    assert.equal(
      value({ min: 31, max: null }),
      L('Circumstance.ThenOnRange', { label, roll, range: L('Threshold.AtLeast', { value: 31 }) })
    );
    assert.equal(
      value({ min: null, max: 60 }),
      L('Circumstance.ThenOnRange', { label, roll, range: L('Threshold.AtMost', { value: 60 }) })
    );
  });

  test('never names a follower the step does not allow, so the next is rolled', () => {
    let excellent = '';
    const followedBy = (circumstanceIds) => (run) => {
      const { list } = run.termsSnapshot.iterative.circumstances;
      excellent = list.find((e) => e.id === 'excellent').label;
      const good = list.find((e) => e.id === 'good');
      good.next = { ...good.next, circumstanceId: 'excellent' };
      run.termsSnapshot.recipe.steps[0].iterative.circumstances = { mode: 'only', circumstanceIds };
    };
    const allowed = bannerOf('working', { mutate: followedBy(['good', 'excellent']) });
    assert.equal(
      allowed.follow,
      L('Circumstance.Then', { label: excellent }),
      'an allowed follower is named'
    );
    const banner = bannerOf('working', { mutate: followedBy(['good', 'poor']) });
    assert.equal(banner.next, 'roll');
    assert.equal(banner.follow, L('Circumstance.Rolled'));
  });

  test('draws no note for a circumstance without a description', () => {
    const plain = (run) => {
      delete run.termsSnapshot.iterative.circumstances.list.find((e) => e.id === 'good')
        .description;
    };
    assert.equal(bannerOf('working', { mutate: plain }).note, '');
  });
});

describe('the banner of a step that is not worked', () => {
  test('an ended step names no kicker and no badge, and says so as its title', () => {
    const banner = bannerOf('ended');
    assert.equal(banner.state, 'ended');
    assert.equal(banner.label, '', 'no kicker');
    assert.equal(banner.ariaLabel, L('Circumstance.Kicker'), 'the strip is still named');
    assert.equal(banner.title, L('Card.Ended'));
    assert.equal(banner.badge, null, 'no badge');
    assert.equal(banner.note, L('Circumstance.EndedNote'));
    assert.equal(banner.follow, '');
    assert.ok(!('facts' in banner));
    assert.equal(banner.next, null);
  });

  test('a resting step is titled "{rest} until {when}", then "is over" once due', () => {
    const resting = bannerOf('resting');
    assert.equal(resting.state, 'resting');
    assert.equal(resting.label, '');
    assert.equal(resting.follow, '');
    assert.ok(!('facts' in resting));
    const { label } = modelOf('resting').iterative.rest;
    assert.equal(resting.title, L('Card.Resting', { label, when: WHEN }));
    assert.equal(resting.badge, null);
    assert.equal(resting.note, L('Circumstance.RestingNote'));
    const later = bannerOf('resting', { now: WORKPIECE_NOW + 18 * HOUR });
    assert.equal(later.state, 'due');
    assert.equal(later.title, localized('FABRICATE.App.Journal.Status.restOver', { label }));
    assert.equal(later.badge, null);
    assert.equal(later.note, '', 'a passed rest draws no note');
    assert.equal(bannerOf('due').state, 'due');
    assert.equal(bannerOf('due').follow, '');
    assert.ok(!('facts' in bannerOf('due')));
    assert.equal(bannerOf('due').note, '');
  });

  test('shows an authored rest name exactly as authored', () => {
    const run = modelOf('resting');
    const authored = 'Slow TEMPERING';
    run.iterative.rest = { ...run.iterative.rest, label: authored };
    const banner = bannerAt(run.iterative, WORKPIECE_NOW, WHEN);
    assert.equal(banner.title, L('Card.Resting', { label: authored, when: WHEN }));
    assert.equal(banner.label, '', 'never the uppercasing kicker');
  });
});

describe('the banner is drawn only while circumstances are on with one listed', () => {
  test('switched off with its list still authored, the run draws no banner', () => {
    const off = (run) => {
      run.termsSnapshot.iterative.circumstances.enabled = false;
    };
    const run = modelOf('working', off);
    assert.equal(run.iterative.circumstance, null, 'no banner view while off');
  });

  test('off, empty or absent draws none', () => {
    const edits = {
      off: (run) => {
        run.termsSnapshot.iterative.circumstances.enabled = false;
      },
      empty: (run) => {
        run.termsSnapshot.iterative.circumstances.list = [];
      },
      absent: (run) => {
        delete run.termsSnapshot.iterative.circumstances;
      },
    };
    for (const [name, mutate] of Object.entries(edits)) {
      assert.equal(modelOf('working', mutate).iterative.circumstance, null, name);
      assert.equal(bannerOf('working', { mutate }), null, name);
    }
    assert.equal(workpieceModel('iterative-cards').iterative.circumstance, null, 'a plain run');
  });

  test('a worked step in no circumstance draws none, and a closed record carries none', () => {
    const unset = (run) => {
      run.steps[0].iterative.circumstanceId = null;
    };
    assert.equal(bannerOf('working', { mutate: unset }), null);
    assert.equal(workpieceModel('iterative-history').iterative.circumstance, null);
  });
});

describe('the statuses row beside an ended step’s banner', () => {
  const ended = (iterative, mutate = () => {}) =>
    workpieceModel('iterative-circumstance-ended', { iterative, mutate }).iterative;

  test('an ended live step keeps its statuses row, reading none active or what remains', () => {
    assert.deepEqual(ended('statuses').statuses, [], 'none active');
    const active = (run) => {
      run.steps[0].iterative.statuses = [{ statusId: 'veneration', remaining: 3, stacks: 2 }];
    };
    assert.deepEqual(
      ended('statuses', active).statuses.map((chip) => chip.statusId),
      ['veneration']
    );
  });

  // A closed record's missing row is held by iterative-workpiece-record-mounted, over archived terms.
  test('a system without statuses draws no statuses row', () => {
    assert.equal(ended('workpiece').statuses, null);
  });
});
