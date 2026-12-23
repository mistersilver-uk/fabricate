import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  activeCursorIndex,
  createRowAction,
  filteredCountLabel,
  focusReturnTarget,
  gridColumnCount,
  groupedOptionBuckets,
  labelOrHintSubstringFilter,
  labelSubstringFilter,
  latestSourceRequest,
  listedOptions,
  membershipChange,
  optionListGeneration,
  optionTreeLevels,
  pickerEmptiness,
  pickerStatus,
  refiningSource,
  renderedOptionOrder,
  selectedOptionIds,
  sourceRows,
  spreadableTriggerAttributes,
  stagedMembership,
  watchAnchor,
  withTreeParents,
} from '../../src/ui/svelte/util/pickerOptionModel.js';

// The arithmetic a picker's option list is built from, unit-tested without mounting.

const row = (id, group) => ({ id, label: id, ...(group ? { group } : {}) });

describe('picker option model: the list arithmetic', () => {
  describe('labelSubstringFilter', () => {
    it('short-circuits an empty query to the list it was handed', () => {
      const options = [row('iron'), row('copper')];
      assert.equal(labelSubstringFilter(options, ''), options);
    });

    it('matches a lower-cased substring of the label, anywhere in it', () => {
      const options = [
        { id: 'a', label: 'Iron Ingot' },
        { id: 'b', label: 'Copper Wire' },
      ];
      assert.deepEqual(
        labelSubstringFilter(options, 'ingot').map((option) => option.id),
        ['a']
      );
      assert.deepEqual(
        labelSubstringFilter(options, 'wir').map((option) => option.id),
        ['b']
      );
    });

    it('reads a missing label as the empty string rather than throwing on it', () => {
      assert.deepEqual(labelSubstringFilter([{ id: 'a' }], 'a'), []);
    });
  });

  describe('labelOrHintSubstringFilter', () => {
    it('keeps a row whose label or hint holds the query, and reads a missing one as empty', () => {
      const options = [
        { id: 'a', label: 'Smiths', hint: 'Forge and anvil' },
        { id: 'b', label: 'Anvil Hall' },
        { id: 'c', hint: null },
      ];
      assert.equal(labelOrHintSubstringFilter(options, ''), options);
      assert.deepEqual(
        labelOrHintSubstringFilter(options, 'anvil').map((option) => option.id),
        ['a', 'b']
      );
      assert.deepEqual(labelOrHintSubstringFilter(options, 'forge'), [options[0]]);
    });
  });

  describe('optionTreeLevels', () => {
    it('draws a numeric level of 1 or more at 1 and any other value at 0', () => {
      const parent = { label: 'Guild', icon: 'fas fa-hammer' };
      const nested = { level: 1, parent: 'Guild', parentGlyph: true };
      const root = { level: 0, parent: '', parentGlyph: false };
      for (const level of [1, 2, 1.5, Infinity]) {
        assert.deepEqual(optionTreeLevels([parent, { label: 'x', level }])[1], nested, level);
      }
      for (const level of ['1', 0, 0.5, -1, NaN, null, undefined, true]) {
        assert.deepEqual(optionTreeLevels([parent, { label: 'x', level }])[1], root, level);
      }
    });

    it('draws a nested option with nothing above it at 0, and names a plain parent glyph-free', () => {
      assert.deepEqual(optionTreeLevels([{ label: 'Stray', level: 1 }]), [
        { level: 0, parent: '', parentGlyph: false },
      ]);
      assert.deepEqual(optionTreeLevels([{ label: 'Court' }, { label: 'Heralds', level: 1 }])[1], {
        level: 1,
        parent: 'Court',
        parentGlyph: false,
      });
    });
  });

  describe('createRowAction', () => {
    it('offers a query no label names, ignoring case and runs of white space', () => {
      const pressed = [];
      const action = createRowAction({
        template: 'New “{name}”',
        labels: [' Ember Court ', 'Heralds', undefined],
        onPress: (query) => {
          pressed.push(query);
        },
      });
      assert.equal(action.hook, 'create');
      assert.equal(action.template, 'New “{name}”');
      for (const typed of ['Ember Court', 'EMBER COURT', 'Ember  Court', 'heralds']) {
        assert.equal(action.offer(typed), false, typed);
      }
      assert.equal(action.offer('Tidewatch'), true);
      action.onActivate({ query: 'Tidewatch' });
      assert.deepEqual(pressed, ['Tidewatch']);
    });
  });

  describe('withTreeParents', () => {
    const tree = [
      { id: 'guild', label: 'Guild', level: 0 },
      { id: 'smiths', label: 'Smiths', level: 1 },
      { id: 'court', label: 'Court', level: 0 },
      { id: 'heralds', label: 'Heralds', level: 1 },
      { id: 'scribes', label: 'Scribes', level: 1 },
    ];

    it('lists a dropped parent once, marked, above each child the query keeps', () => {
      const listed = withTreeParents(labelSubstringFilter)(tree, 's');
      assert.deepEqual(
        listed.map((option) => [option.id, Boolean(option.filterContext)]),
        [
          ['guild', true],
          ['smiths', false],
          ['court', true],
          ['heralds', false],
          ['scribes', false],
        ]
      );
      assert.deepEqual(
        listed[0].data,
        { 'data-filter-context': '' },
        'the row is marked for the DOM'
      );
      assert.ok(!tree[0].filterContext && !tree[0].data, 'a copy is marked, not the caller’s row');
    });

    it('leaves a kept parent unmarked and an empty query to the filter it wraps', () => {
      const listed = withTreeParents(labelSubstringFilter)(tree, 'guild');
      assert.deepEqual(listed, [tree[0]]);
      assert.equal(withTreeParents(labelSubstringFilter)(tree, ''), tree);
    });
  });

  describe('groupedOptionBuckets', () => {
    it('offsets each bucket by the rows before it, which is what makes the cursor flat', () => {
      const buckets = groupedOptionBuckets(
        [row('a', 'metal'), row('b', 'metal'), row('c', 'wood')],
        [
          { id: 'metal', label: 'Metals' },
          { id: 'wood', label: 'Woods' },
        ]
      );
      assert.deepEqual(
        buckets.map((bucket) => [bucket.id, bucket.offset, bucket.options.length]),
        [
          ['metal', 0, 2],
          ['wood', 2, 1],
        ]
      );
    });

    it('drops an emptied bucket and re-offsets the ones after it', () => {
      // A group whose rows all filtered out disappears, so the offsets cannot be read off the
      // declared group order — they have to be accumulated over the surviving buckets.
      const buckets = groupedOptionBuckets(
        [row('a', 'metal'), row('c', 'wood')],
        [{ id: 'metal' }, { id: 'stone' }, { id: 'wood' }]
      );
      assert.deepEqual(
        buckets.map((bucket) => [bucket.id, bucket.offset]),
        [
          ['metal', 0],
          ['wood', 1],
        ]
      );
    });

    it('collects ungrouped and unknown-group rows into one unlabelled bucket, last', () => {
      const buckets = groupedOptionBuckets(
        [row('a', 'metal'), row('loose'), row('elsewhere', 'not-declared')],
        [{ id: 'metal', label: 'Metals' }]
      );
      assert.deepEqual(
        buckets.map((bucket) => [bucket.id, bucket.label, bucket.options.map((o) => o.id)]),
        [
          ['metal', 'Metals', ['a']],
          ['__ungrouped', '', ['loose', 'elsewhere']],
        ]
      );
    });

    it('answers with no buckets when no group is declared, rather than one holding everything', () => {
      // The ungrouped shape is a different render — no `role="group"`, no heading — so "one bucket
      // of everything" would be a silently different panel rather than a tidier answer.
      assert.deepEqual(groupedOptionBuckets([row('a')], []), []);
      assert.deepEqual(groupedOptionBuckets([row('a')], undefined), []);
      assert.deepEqual(groupedOptionBuckets([row('a')], [{ label: 'no id' }]), []);
    });
  });

  describe('renderedOptionOrder', () => {
    it('flattens the buckets, and falls back to the filtered rows when there are none', () => {
      const filtered = [row('a'), row('b')];
      assert.deepEqual(
        renderedOptionOrder([{ options: [row('b')] }, { options: [row('a')] }], filtered).map(
          (option) => option.id
        ),
        ['b', 'a']
      );
      assert.equal(renderedOptionOrder([], filtered), filtered);
    });
  });

  describe('optionListGeneration', () => {
    it('changes with the open state, the query, the length and both end ids', () => {
      const options = [row('a'), row('b')];
      const stamp = optionListGeneration({ open: true, query: '', options });
      assert.notEqual(stamp, optionListGeneration({ open: false, query: '', options }));
      assert.notEqual(stamp, optionListGeneration({ open: true, query: 'a', options }));
      assert.notEqual(
        stamp,
        optionListGeneration({ open: true, query: '', options: [row('a'), row('b'), row('c')] })
      );
      assert.notEqual(
        stamp,
        optionListGeneration({ open: true, query: '', options: [row('z'), row('b')] })
      );
      assert.notEqual(
        stamp,
        optionListGeneration({ open: true, query: '', options: [row('a'), row('z')] })
      );
    });

    it('is stable across two reads of the same list, so a cursor survives a re-render', () => {
      const first = optionListGeneration({
        open: true,
        query: 'ir',
        options: [row('a'), row('b')],
      });
      const second = optionListGeneration({
        open: true,
        query: 'ir',
        options: [row('a'), row('b')],
      });
      assert.equal(first, second);
      assert.equal(optionListGeneration({ open: false, query: '', options: [] }), 'closed//0//');
    });
  });

  describe('activeCursorIndex', () => {
    it('answers the sentinel for a position stamped against an older list', () => {
      assert.equal(activeCursorIndex({ generation: 'now', index: 2 }, 'now', 4), 2);
      assert.equal(activeCursorIndex({ generation: 'before', index: 2 }, 'now', 4), -1);
      assert.equal(activeCursorIndex(undefined, 'now', 4), -1);
    });

    it('clamps a position past the end, which the stamp alone cannot see', () => {
      // A caller's own `filterOptions` narrows the list from state the stamp does not read, so the
      // range check is a second guard rather than a restatement of the first.
      assert.equal(activeCursorIndex({ generation: 'now', index: 3 }, 'now', 4), 3);
      assert.equal(activeCursorIndex({ generation: 'now', index: 4 }, 'now', 4), -1);
      assert.equal(activeCursorIndex({ generation: 'now', index: 0 }, 'now', 0), -1);
      assert.equal(activeCursorIndex({ generation: 'now', index: -1 }, 'now', 4), -1);
    });
  });

  describe('selectedOptionIds', () => {
    it('is a set only in multiple mode, and admits the empty-string id', () => {
      assert.deepEqual([...selectedOptionIds(['a', 'b'], true)], ['a', 'b']);
      assert.deepEqual([...selectedOptionIds('a', true)], ['a']);
      assert.deepEqual([...selectedOptionIds('', true)], ['']);
      assert.equal(selectedOptionIds('a', false).size, 0);
    });
  });

  describe('filteredCountLabel', () => {
    it('substitutes both placeholders in the caller’s own template', () => {
      assert.equal(filteredCountLabel('{matched} of {total}', 3, 12), '3 of 12');
      assert.equal(filteredCountLabel('{total} total, {matched} shown', 0, 5), '5 total, 0 shown');
      assert.equal(filteredCountLabel('no placeholders', 3, 12), 'no placeholders');
    });
  });

  describe('pickerEmptiness', () => {
    it('separates a list holding nothing from a query that emptied one', () => {
      assert.deepEqual(
        pickerEmptiness({
          total: 0,
          matched: 0,
          noMatchesText: 'No matches',
          emptyHint: 'Nothing here',
          emptyDetail: 'Add one first',
        }),
        { message: 'Nothing here', body: 'Add one first' }
      );
      assert.deepEqual(
        pickerEmptiness({
          total: 4,
          matched: 0,
          noMatchesText: 'No matches',
          emptyHint: 'Nothing here',
          emptyDetail: 'Add one first',
        }),
        { message: 'No matches', body: '' }
      );
    });
  });

  describe('the async source and the trigger spread', () => {
    it('settles only the latest request, however late an earlier one answers', async () => {
      const answers = new Map();
      const source = (query) => new Promise((resolve) => answers.set(query, resolve));
      const settled = [];
      const run = latestSourceRequest();
      const settle = (state) => {
        settled.push(state);
      };
      run(source, 'a', settle);
      run(source, 'ab', settle);
      await Promise.resolve();
      answers.get('ab')([{ id: 'fast', label: 'fast' }]);
      answers.get('a')([{ id: 'slow', label: 'slow' }]);
      await new Promise((done) => setTimeout(done, 0));
      assert.deepEqual(settled, [
        { rows: [{ id: 'fast', label: 'fast' }], total: 1, pending: false, failed: false },
      ]);
    });

    it('drops an earlier request that rejects after a later one succeeded', async () => {
      const answers = new Map();
      const source = (query) =>
        new Promise((resolve, reject) => answers.set(query, { resolve, reject }));
      const settled = [];
      const run = latestSourceRequest();
      const settle = (state) => {
        settled.push(state);
      };
      run(source, 'a', settle);
      run(source, 'ab', settle);
      await Promise.resolve();
      answers.get('ab').resolve([{ id: 'fast', label: 'fast' }]);
      answers.get('a').reject(new Error('stale'));
      await new Promise((done) => setTimeout(done, 0));
      assert.deepEqual(settled, [
        { rows: [{ id: 'fast', label: 'fast' }], total: 1, pending: false, failed: false },
      ]);
    });

    it('retires every request still out when called with no source', async () => {
      const answers = [];
      const settled = [];
      const run = latestSourceRequest();
      const source = () =>
        new Promise((resolve) => {
          answers.push(resolve);
        });
      run(source, '', (state) => {
        settled.push(state);
      });
      run();
      await Promise.resolve();
      answers[0]([{ id: 'late', label: 'late' }]);
      await new Promise((done) => setTimeout(done, 0));
      assert.deepEqual(settled, []);
    });

    it('settles a rejected latest request as failed', async () => {
      const settled = [];
      latestSourceRequest()(
        () => Promise.reject(new Error('offline')),
        '',
        (state) => {
          settled.push(state);
        }
      );
      await new Promise((done) => setTimeout(done, 0));
      assert.deepEqual(settled, [{ rows: [], total: 0, pending: false, failed: true }]);
    });

    it('reads an array or `{ options, total }`', () => {
      assert.deepEqual(sourceRows([{ id: 'a', label: 'a' }]).total, 1);
      assert.deepEqual(sourceRows({ options: [{ id: 'a', label: 'a' }], total: 412 }).total, 412);
      assert.deepEqual(sourceRows(null).rows, []);
    });

    it('puts the error before the wait, and replaces the list with a wait only while it is empty', () => {
      const texts = { errorText: 'Failed', loadingText: 'Loading' };
      assert.deepEqual(pickerStatus({ failed: true, pending: true, rowCount: 3, ...texts }), {
        kind: 'error',
        text: 'Failed',
        replacesList: true,
      });
      assert.deepEqual(pickerStatus({ failed: false, pending: true, rowCount: 0, ...texts }), {
        kind: 'loading',
        text: 'Loading',
        replacesList: true,
      });
      assert.deepEqual(pickerStatus({ failed: false, pending: true, rowCount: 2, ...texts }), {
        kind: 'refining',
        text: '',
        replacesList: false,
      });
      assert.equal(pickerStatus({ failed: false, pending: false, rowCount: 0, ...texts }), null);
    });

    it('keeps the settled rows and total while a refinement is out', () => {
      const rows = [{ id: 'a', label: 'a' }];
      const settled = { rows, total: 9, pending: false, failed: true };
      assert.deepEqual(refiningSource(settled), {
        rows,
        total: 9,
        pending: true,
        failed: false,
      });
    });

    it('lists no row at all while a status replaces the list', () => {
      const base = {
        options: [
          { id: 'a', label: 'a' },
          { id: 'b', label: 'b' },
        ],
        filterOptions: labelSubstringFilter,
        query: '',
        errorText: 'Failed',
        loadingText: 'Loading',
      };
      const errored = listedOptions({ ...base, error: 'Down' });
      assert.deepEqual(errored.rows, []);
      assert.equal(errored.status.text, 'Down');
      const busy = listedOptions({ ...base, loading: true });
      assert.equal(busy.rows.length, 2, 'a wait over listed rows keeps them');
      assert.equal(busy.status.kind, 'refining');
      const remote = { rows: [], total: 0, pending: false, failed: false };
      const sourced = listedOptions({ ...base, source: () => [], remote });
      assert.deepEqual(sourced.rows, [], 'an empty answer never falls back to `options`');
      assert.equal(sourced.status, null);
      assert.equal(listedOptions(base).total, 2);
    });

    it('counts the rows the filter matched, not the rows it lists as context', () => {
      const listed = listedOptions({
        options: [{ id: 'a' }, { id: 'b' }],
        filterOptions: (options) => [{ ...options[0], filterContext: true }, options[1]],
        query: 'b',
      });
      assert.equal(listed.rows.length, 2);
      assert.equal(listed.matched, 1);
    });

    it('spreads no undefined value and no disabled pair onto a trigger snippet', () => {
      assert.deepEqual(
        spreadableTriggerAttributes({
          type: 'button',
          title: undefined,
          disabled: false,
          'aria-disabled': 'true',
        }),
        { type: 'button' }
      );
    });

    it('states what a membership move adds and removes', () => {
      assert.deepEqual(membershipChange(['a', 'b'], ['b', 'c']), { added: ['c'], removed: ['a'] });
      assert.deepEqual(membershipChange(['a'], ['a']), { added: [], removed: [] });
    });

    it('lays a staged change over the live membership', () => {
      const change = { added: ['c'], removed: ['a'] };
      assert.deepEqual(stagedMembership(['a', 'b'], change), ['b', 'c']);
      assert.deepEqual(stagedMembership(['a', 'b', 'd'], change), ['b', 'd', 'c']);
      assert.deepEqual(stagedMembership(['b', 'c'], change), ['b', 'c'], 'an add already made');
    });
  });
});

describe('gridColumnCount', () => {
  it('admits 2 to 6 in the grid form and answers one column for anything else', () => {
    for (const columns of [2, 3, 4, 5, 6]) assert.equal(gridColumnCount('grid', columns), columns);
    for (const columns of [1, 7, 0, -2, 1.5, '4', null, undefined, NaN]) {
      assert.equal(gridColumnCount('grid', columns), 1, String(columns));
    }
    assert.equal(
      gridColumnCount('list', 4),
      1,
      'the list form has one column whatever it is passed'
    );
  });
});

describe('focusReturnTarget', () => {
  const node = (isConnected, name) => ({ isConnected, name });
  const root = (container, button) => ({
    closest: (selector) => (selector === '[tabindex]' ? container : null),
    querySelector: (selector) => (selector === 'button' ? button : null),
  });

  it('returns an anchored picker to its anchor only while it is connected', () => {
    const anchor = node(true, 'anchor');
    const container = node(true, 'container');
    assert.equal(focusReturnTarget({ anchor }, root(container, null)), anchor);
    assert.equal(
      focusReturnTarget({ anchor: node(false, 'gone') }, root(container, null)),
      container
    );
    assert.equal(focusReturnTarget({ anchor: null }, root(container, null)), container);
    assert.equal(
      focusReturnTarget({ anchor: null }, root(null, null)),
      null,
      'no [tabindex] container: focus is left to the browser'
    );
  });

  it('returns a triggered picker to its trigger, else the root`s first button', () => {
    const trigger = node(true, 'trigger');
    const button = node(true, 'button');
    assert.equal(focusReturnTarget({ trigger }, root(null, button)), trigger);
    assert.equal(focusReturnTarget({ trigger: null }, root(null, button)), button);
    assert.equal(focusReturnTarget({ trigger: node(false, 'gone') }, root(null, button)), null);
    assert.equal(focusReturnTarget({ trigger: null }, null), null);
  });
});

describe('watchAnchor', () => {
  /** A stand-in observer that records what it watches and fires when the test says so. */
  function fakeObserver() {
    const seen = { observed: null, options: null, disconnected: 0, fire: null };
    class Observer {
      constructor(callback) {
        seen.fire = callback;
      }

      observe(root, options) {
        seen.observed = root;
        seen.options = options;
      }

      disconnect() {
        seen.disconnected += 1;
      }
    }
    return { seen, Observer };
  }

  it('calls onLost once a mutation leaves the anchor disconnected, and disconnects on return', () => {
    const { seen, Observer } = fakeObserver();
    const anchor = { isConnected: true };
    const root = { name: 'root' };
    let lost = 0;
    const stop = watchAnchor(
      () => anchor,
      () => (lost += 1),
      root,
      Observer
    );
    assert.equal(seen.observed, root, 'it watches the root it was handed');
    assert.deepEqual(seen.options, { childList: true, subtree: true });

    seen.fire();
    assert.equal(lost, 0, 'a mutation that leaves the anchor connected is not a loss');
    anchor.isConnected = false;
    seen.fire();
    assert.equal(lost, 1, 'the disconnected anchor is reported once');

    stop();
    assert.equal(seen.disconnected, 1, 'the returned function disconnects the observer');
  });

  it('watches the anchor’s own document unless given a root, else this one', () => {
    const ownerDocument = { name: 'detached' };
    const owned = fakeObserver();
    watchAnchor(
      () => ({ isConnected: true, ownerDocument }),
      () => {},
      undefined,
      owned.Observer
    );
    assert.equal(owned.seen.observed, ownerDocument, 'a detached window’s anchor is watched there');
    const none = fakeObserver();
    watchAnchor(
      () => null,
      () => {},
      undefined,
      none.Observer
    );
    assert.equal(none.seen.observed, globalThis.document, 'no anchor falls back to this document');
  });
});
