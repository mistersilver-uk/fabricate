/**
 * The Workpiece's circumstance banner (issue 3090, D-5): each state's reading over the lab's
 * `circumstance-*` runs, drawn only while the run's circumstances are on with one listed, its ended,
 * resting and due states as its title with no badge (issue 3212), and the follower the step skips
 * never named.
 */
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { circumstanceBanner } from '../../src/ui/presenters/iterative/iterativeCircumstance.js';
import { restReading } from '../../src/ui/presenters/iterative/iterativeRest.js';
import {
  WORKPIECE_NOW,
  installWorkpieceEnv,
  workpieceLocalize as localize,
  workpieceModel,
} from '../helpers/iterativeJournalListing.js';

before(installWorkpieceEnv);

const HOUR = 3600;
const WORLDS = { resting: 'resting', due: 'restDue' };
const modelOf = (state, mutate = () => {}) =>
  workpieceModel(`iterative-circumstance-${state}`, { iterative: WORLDS[state], mutate });
/** The banner of `view` with its rest read as the Workpiece view reads it, at `now`, worded `when`. */
const bannerAt = (view, now, when) =>
  circumstanceBanner(view, restReading(view.rest, { now, whenOf: () => when, localize }), localize);
const bannerOf = (state, { mutate, now = WORKPIECE_NOW, when = 'Day 4 09:30' } = {}) =>
  bannerAt(modelOf(state, mutate).iterative, now, when);

describe('the banner of a worked step', () => {
  test('names this session’s circumstance in its tint, its description, and what follows', () => {
    assert.deepEqual(bannerOf('working'), {
      state: 'working',
      id: 'good',
      next: 'always',
      label: 'This session',
      ariaLabel: '',
      title: '',
      badge: { label: 'Good', tone: '', tint: 'sage' },
      note: 'A hot spot glows.',
      follow: 'Then Normal',
    });
  });

  test('reads a rolled follower with its roll and range, and the roll with none', () => {
    assert.equal(bannerOf('follow').next, 'rolled');
    assert.equal(bannerOf('follow').follow, 'Then Poor on 1d100 31–60');
    assert.equal(bannerOf('rolled').follow, 'Next is rolled');
    assert.equal(bannerOf('rolled').next, 'roll');
  });

  test('drops the range of a follower rolled across 1–100, and reads an open end', () => {
    const follow = (range) => (run) => {
      const good = run.termsSnapshot.iterative.circumstances.list.find((e) => e.id === 'good');
      good.next = { ...good.next, range };
    };
    const value = (range) => bannerOf('follow', { mutate: follow(range) }).follow;
    assert.equal(value({ min: 1, max: 100 }), 'Then Poor on 1d100');
    assert.equal(value({ min: 31, max: null }), 'Then Poor on 1d100 31 or more');
    assert.equal(value({ min: null, max: 60 }), 'Then Poor on 1d100 60 or less');
  });

  test('never names a follower the step does not allow, so the next is rolled', () => {
    const followedBy = (circumstanceIds) => (run) => {
      const good = run.termsSnapshot.iterative.circumstances.list.find((e) => e.id === 'good');
      good.next = { ...good.next, circumstanceId: 'excellent' };
      run.termsSnapshot.recipe.steps[0].iterative.circumstances = { mode: 'only', circumstanceIds };
    };
    const allowed = bannerOf('working', { mutate: followedBy(['good', 'excellent']) });
    assert.equal(allowed.follow, 'Then Excellent', 'an allowed follower is named');
    const banner = bannerOf('working', { mutate: followedBy(['good', 'poor']) });
    assert.equal(banner.next, 'roll');
    assert.equal(banner.follow, 'Next is rolled');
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
    assert.equal(banner.ariaLabel, 'This session', 'the strip is still named');
    assert.equal(banner.title, 'The step has ended');
    assert.equal(banner.badge, null, 'no badge');
    assert.equal(banner.note, 'No more sessions are worked on this step.');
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
    assert.equal(resting.title, 'Tempering until Day 4 09:30');
    assert.equal(resting.badge, null);
    assert.equal(resting.note, 'No sessions are worked while it rests.');
    const later = bannerOf('resting', { now: WORKPIECE_NOW + 18 * HOUR });
    assert.equal(later.state, 'due');
    assert.equal(later.title, 'Tempering is over');
    assert.equal(later.badge, null);
    assert.equal(later.note, '', 'a passed rest draws no note');
    assert.equal(bannerOf('due').state, 'due');
    assert.equal(bannerOf('due').follow, '');
    assert.ok(!('facts' in bannerOf('due')));
    assert.equal(bannerOf('due').note, '');
  });

  test('shows an authored rest name exactly as authored', () => {
    const run = modelOf('resting');
    run.iterative.rest = { ...run.iterative.rest, label: 'Slow TEMPERING' };
    const banner = bannerAt(run.iterative, WORKPIECE_NOW, 'Day 4');
    assert.equal(banner.title, 'Slow TEMPERING until Day 4');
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

describe('the statuses row beside an ended step’s banner (issue 3212)', () => {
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

  test('a system without statuses and a closed record draw no statuses row', () => {
    assert.equal(ended('workpiece').statuses, null);
    assert.equal(workpieceModel('iterative-record').iterative.statuses, null, 'a closed record');
  });
});
