/**
 * Two published searchable `Select`s drawing a two-level tree with glyphs, at the `inline` and
 * `form` rungs, mounted through the real seam in a Fabricate window, for
 * `select-tree-width-rendered.test.js`. Each target is `data-case` by its rung, and
 * `<body data-fixture-ready>` marks both mounted.
 */
import '../../../src/ui/publishedComponents.svelte.js';
import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

// ratchet-exempt(lint): the seam's ready check reads Foundry's `game`, which this page stands in for
globalThis.game = { fabricate: { ready: true } };

const { mount } = publishedComponentSeam.publicApi;

/** Nested labels long enough that the indent past a parent's glyph squeezes them below the trigger. */
const OPTIONS = Object.freeze([
  { value: 'smithing', label: 'Smithing Guild', icon: 'fas fa-hammer' },
  { value: 'bladesmiths', label: 'Bladesmiths', level: 1 },
  { value: 'locksmiths', label: 'Locksmiths', level: 1 },
  { value: 'court', label: 'Ember Court', icon: 'fas fa-crown' },
  { value: 'heralds', label: 'Heralds', level: 1, hint: 'Criers and envoys' },
  { value: 'tidewatch', label: 'Tidewatch' },
  { value: 'pilots', label: 'Harbour Pilots', level: 1 },
]);

const frame = document.createElement('div');
frame.className = 'application fabricate fabricate-app';
const cases = document.createElement('div');
cases.dataset.fixtureCases = '';
frame.append(cases);
document.body.append(frame);

for (const size of ['inline', 'form']) {
  const target = document.createElement('div');
  target.dataset.case = size;
  target.style.display = 'flex';
  cases.append(target);
  mount('Select', {
    target,
    props: {
      options: OPTIONS,
      value: 'bladesmiths',
      size,
      ariaLabel: 'Patron',
      showSearch: true,
      searchLabel: 'Search patrons',
      noMatchesHint: 'Nothing matches',
      onChange: () => {},
    },
  });
}

document.body.dataset.fixtureReady = '';
