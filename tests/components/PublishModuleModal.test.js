/** The Publish modal, mounted over the real publish controller and the two-system fixture. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createPublishController } from '../../src/publishing/publishController.js';
import { installKeyedI18n, localized, localizedIn } from '../helpers/localizedCopy.js';
import {
  PUBLISH_MODULE_COMPILED_MODULES,
  PUBLISH_MODULE_RAW_MODULES,
} from '../helpers/publishModuleHarness.js';
import { commit, deferred, settle, type } from '../helpers/publishModuleMount.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { ITEMS, MODULE, payloadA, payloadB } from '../publishing/publicationFixture.js';
import { createSeams } from '../publishing/publicationSeams.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const KEY = 'FABRICATE.Admin.Manager.PublishModule';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-publish-module-',
  rawModules: [...PUBLISH_MODULE_RAW_MODULES],
  compiledModules: [...PUBLISH_MODULE_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/manager/PublishModuleModal.svelte',
});

const ENVIRONMENT = {
  gameSystem: { id: 'dnd5e', title: 'Fifth Edition' },
  worldTitle: 'Harbour Town',
  installedPackageIds: ['addon'],
};
const SYSTEMS = [
  { id: 'sys-a', name: 'Alpha' },
  { id: 'sys-b', name: 'Beta' },
];
const RECORD = {
  module: { ...MODULE, authors: ['Ann'], version: '1.0.0' },
  systemIds: ['sys-a'],
  publishedAt: '2026-01-01T00:00:00.000Z',
};
const OTHER_RECORD = {
  module: {
    id: 'other-mod',
    title: 'Other',
    description: '',
    authors: [],
    version: '2.3.4',
    url: '',
  },
  systemIds: ['sys-b'],
  publishedAt: '2025-01-01T00:00:00.000Z',
};

/** The real controller over the fixture world, journalling every plan and publish. */
function world({ items = ITEMS, publish = null } = {}) {
  const calls = { plan: [], publish: [], closed: 0, notified: [], confirm: [] };
  const { classifierSeams, loadItemSource } = createSeams({ items });
  const payloads = { 'sys-a': payloadA(), 'sys-b': payloadB() };
  const controller = createPublishController({
    exportSystem: (systemId) => structuredClone(payloads[systemId] ?? null),
    foundry: () => ({ ...classifierSeams, loadItemSource, environment: () => ENVIRONMENT }),
    getSetting: () => ({}),
    setSetting: async () => {},
    updateSystem: async () => {},
    downloadBytes: async () => {},
    now: () => '2026-02-01T00:00:00.000Z',
  });
  return {
    calls,
    props: {
      environment: ENVIRONMENT,
      systems: SYSTEMS,
      records: { [MODULE.id]: RECORD, 'other-mod': OTHER_RECORD },
      planDelay: 0,
      onPlan: (request) => {
        calls.plan.push(request);
        return controller.plan(request);
      },
      onPublish: async (request) => {
        calls.publish.push(request);
        return publish ? publish(request) : controller.publish(request);
      },
      onClose: () => (calls.closed += 1),
      confirmDiscard: async () => {
        calls.confirm.push(true);
        return false;
      },
      notify: (message) => {
        calls.notified.push(message);
      },
    },
  };
}

const dialog = () => document.querySelector('[data-publish-module]');
const download = () => document.querySelector('[data-publish-download]');
const field = (name) => document.querySelector(`[data-publish-field="${name}"]`);
const footerStatus = () => document.querySelector('[data-publish-footer-status]');

function keydown(target, key, init = {}) {
  const event = new globalThis.KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

async function open(options = {}) {
  const setup = world(options);
  await harness.mount(setup.props);
  await settle();
  return setup;
}

let restoreI18n = null;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n();
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

describe('PublishModuleModal (mounted)', () => {
  it('names the game system before Download, in a trapped, non-dismissing modal', async () => {
    await open();
    const root = dialog();
    assert.equal(root.getAttribute('aria-modal'), 'true');
    const strip = root.querySelector('[data-publish-game-system]');
    assert.ok(strip.textContent.includes(ENVIRONMENT.gameSystem.id));
    assert.ok(
      strip.compareDocumentPosition(download()) & globalThis.Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it('prefills from the latest record entry and plans its systems at the suggested version', async () => {
    const { calls } = await open();
    assert.equal(field('id').value, MODULE.id);
    assert.equal(field('version').value, '1.0.1', 'a patch bump of the recorded module version');
    assert.deepEqual(
      calls.plan[0].selections,
      [{ systemId: 'sys-a', exportVersion: null }],
      'the latest entry selects its systems; an untouched version asks for the suggestion'
    );
    assert.equal(document.querySelector('[data-publish-version="sys-a"]').value, '1.0.0');
    assert.ok(document.querySelector('[data-publish-suggested="new"]'));
    assert.ok(
      document.activeElement.matches('[data-publish-select="sys-a"]'),
      'focus starts on the first system'
    );
  });

  it('checking a row plans that system too', async () => {
    const { calls } = await open();
    document.querySelector('[data-publish-select="sys-b"]').click();
    await settle();
    assert.deepEqual(
      calls.plan.at(-1).selections.map(({ systemId }) => systemId),
      ['sys-a', 'sys-b']
    );
    assert.ok(
      document.querySelector('[data-publish-class="external"]'),
      'Beta reaches an external pack'
    );
  });

  it('an invalid version blocks Download, which does nothing when pressed', async () => {
    const { calls } = await open();
    const version = document.querySelector('[data-publish-version="sys-a"]');
    type(version, '1.0');
    await settle();
    assert.equal(version.getAttribute('aria-invalid'), 'true');
    const error = document.querySelector('[data-publish-version-error="sys-a"]');
    assert.equal(error.textContent.trim(), localized(`${KEY}.FieldError.invalidVersion`));
    assert.ok(version.getAttribute('aria-describedby').split(' ').includes(error.id));
    assert.ok(
      document.querySelector('[data-publish-blocked]'),
      'one blocking notice counts the problems'
    );
    assert.ok(
      document.querySelector('[data-publish-system="sys-a"]').classList.contains('is-tone-danger')
    );
    const button = download();
    assert.equal(button.getAttribute('aria-disabled'), 'true');
    assert.ok(
      button.textContent.includes(localized(`${KEY}.Blocked.TitleOne`, { count: 1 })),
      'Download is described by the blocking notice'
    );
    assert.equal(
      footerStatus().textContent.trim(),
      '',
      'the footer leaves the reason to the notice'
    );
    button.focus();
    button.click();
    await settle();
    assert.equal(calls.publish.length, 0);
    assert.ok(document.activeElement === button, 'focus stays on Download');
  });

  it('a field error shows a line the control is described by, and blocks Download', async () => {
    await open();
    const id = field('id');
    type(id, 'bad id!');
    await settle();
    assert.equal(id.getAttribute('aria-invalid'), 'true');
    const line = document.querySelector(`#${id.getAttribute('aria-describedby')}`);
    assert.equal(line.textContent.trim(), localized(`${KEY}.FieldError.invalidId`));
    assert.equal(footerStatus().textContent.trim(), localized(`${KEY}.DownloadReason.FixFields`));
    assert.equal(download().getAttribute('aria-describedby'), footerStatus().id);
  });

  it('committing the id of another entry re-prefills from it; an unknown id keeps the typing', async () => {
    await open();
    commit(field('id'), 'other-mod');
    await settle();
    assert.equal(field('title').value, OTHER_RECORD.module.title);
    assert.equal(field('version').value, '2.3.5');
    type(field('title'), 'Typed title');
    commit(field('id'), 'brand-new');
    await settle();
    assert.equal(field('title').value, 'Typed title');
  });

  it('typing an id one character at a time through an existing id keeps the typed fields', async () => {
    await open();
    type(field('title'), 'Typed title');
    type(field('version'), '4.0.0');
    const target = 'other-mod2';
    for (let length = 1; length <= target.length; length += 1) {
      type(field('id'), target.slice(0, length));
    }
    await settle();
    assert.equal(field('title').value, 'Typed title', 'passing through other-mod refills nothing');
    assert.equal(field('version').value, '4.0.0');
    commit(field('id'), target);
    await settle();
    assert.equal(field('title').value, 'Typed title', 'an id no entry holds keeps the typing');
  });

  it('a successful download notifies and closes', async () => {
    const { calls } = await open();
    download().click();
    await settle();
    assert.equal(calls.publish.length, 1);
    assert.deepEqual(calls.publish[0].selections, [{ systemId: 'sys-a', exportVersion: '1.0.0' }]);
    assert.equal(calls.closed, 1);
    assert.deepEqual(
      localizedIn(calls.notified[0]).map(({ key }) => key),
      [`${KEY}.Published`]
    );
  });

  it('a build failure shows a dismissable notice and keeps the edits', async () => {
    const { calls } = await open({
      publish: () => {
        throw new Error('boom');
      },
    });
    type(field('title'), 'Kept title');
    await settle();
    download().click();
    await settle();
    assert.equal(calls.closed, 0);
    assert.ok(document.querySelector('[data-publish-failed="build"]'));
    assert.equal(field('title').value, 'Kept title');
  });

  it('a plan that throws states why Download is unavailable instead of checking forever', async () => {
    const setup = world();
    setup.props.onPlan = async () => {
      throw new Error('resolver exploded');
    };
    await harness.mount(setup.props);
    await settle();
    assert.equal(footerStatus().textContent.trim(), localized(`${KEY}.DownloadReason.PlanFailed`));
    assert.equal(footerStatus().getAttribute('data-tone'), 'danger');
    const notice = document.querySelector('[data-publish-failed="plan"]');
    assert.ok(notice.textContent.includes(localized(`${KEY}.PlanFailed.Detail`)));
  });

  it('a dismiss with edits asks first, through Escape as through Cancel', async () => {
    const { calls } = await open();
    document.querySelector('[data-publish-cancel]').click();
    await settle();
    assert.equal(calls.closed, 1, 'no edits: Cancel closes at once');
    await harness.remount();
    const edited = await open();
    type(field('title'), 'Edited');
    document.activeElement.dispatchEvent(
      new globalThis.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    );
    await settle();
    assert.equal(edited.calls.confirm.length, 1);
    assert.equal(edited.calls.closed, 0, 'declining the confirmation keeps the modal');
  });

  it('opens on the module id field when the record holds no entry', async () => {
    const setup = world();
    await harness.mount({ ...setup.props, records: {} });
    await settle();
    assert.ok(document.activeElement === field('id'));
    assert.equal(field('id').value, 'harbour-town', 'derived from the world title');
  });

  it('draws no hard-coded English', async () => {
    await open();
    const data = [
      ...SYSTEMS.flatMap(({ id, name }) => [id, name]),
      ENVIRONMENT.gameSystem.id,
      ENVIRONMENT.gameSystem.title,
      `${MODULE.id}-1.0.1.zip`,
    ];
    let text = dialog().textContent.replaceAll(/⟦[^⟦⟧]*⟧/g, ' ');
    for (const value of data) text = text.replaceAll(value, ' ');
    assert.deepEqual(text.match(/[A-Za-z]{2,}/g) ?? [], []);
  });
});

describe('PublishModuleModal planning, building and focus (mounted)', () => {
  it('opens on the first selected system, wherever it sits in the table', async () => {
    const setup = world();
    const later = { ...OTHER_RECORD, publishedAt: '2027-01-01T00:00:00.000Z' };
    await harness.mount({ ...setup.props, records: { [MODULE.id]: RECORD, 'other-mod': later } });
    await settle();
    assert.ok(document.activeElement.matches('[data-publish-select="sys-b"]'));
  });

  it('names each checkbox by its system through the Select key', async () => {
    await open();
    const box = document.querySelector('[data-publish-select="sys-a"]');
    assert.equal(
      box.getAttribute('aria-label'),
      localized(`${KEY}.Systems.Select`, { system: 'Alpha' })
    );
  });

  it('a module detail other than the id never re-plans; the id and the versions do', async () => {
    const { calls } = await open();
    const before = calls.plan.length;
    for (const name of ['title', 'version', 'authors', 'url', 'description']) {
      type(field(name), `edited ${name}`);
    }
    await settle();
    assert.equal(calls.plan.length, before, 'display fields leave the plan alone');
    type(field('id'), 'another-module');
    await settle();
    assert.equal(calls.plan.length, before + 1, 'one plan per settled id edit');
    type(document.querySelector('[data-publish-version="sys-a"]'), '1.2.0');
    await settle();
    assert.equal(calls.plan.length, before + 2);
    assert.deepEqual(calls.plan.at(-1).selections, [{ systemId: 'sys-a', exportVersion: '1.2.0' }]);
  });

  it('the live headline holds the last settled result while a plan is checking', async () => {
    const setup = world();
    const pending = [];
    const plan = setup.props.onPlan;
    setup.props.onPlan = (request) => {
      const gate = deferred();
      pending.push(() => plan(request).then(gate.resolve));
      return gate.promise;
    };
    await harness.mount(setup.props);
    await settle();
    const headline = document.querySelector('[data-publish-headline]');
    assert.ok(document.querySelector('[data-publish-checking]'), 'checking is shown');
    assert.equal(headline.getAttribute('aria-live'), 'polite');
    assert.equal(localizedIn(headline.textContent).length, 0, 'nothing is announced yet');
    await pending.shift()();
    await settle();
    assert.ok(document.querySelector('[data-publish-checking]') === null);
    const settledKeys = localizedIn(headline.textContent).map(({ key }) => key);
    assert.deepEqual(settledKeys, [`${KEY}.Summary.ReadyOne`]);
    document.querySelector('[data-publish-select="sys-b"]').click();
    await settle();
    assert.ok(document.querySelector('[data-publish-checking]'));
    assert.deepEqual(
      localizedIn(headline.textContent).map(({ key }) => key),
      settledKeys,
      'a new check keeps the settled line in the live region'
    );
  });

  it('a plan that answers after a newer one is ignored', async () => {
    const setup = world();
    const gates = [];
    const plan = setup.props.onPlan;
    setup.props.onPlan = (request) => {
      const gate = deferred();
      gates.push({ run: () => plan(request).then(gate.resolve) });
      return gate.promise;
    };
    await harness.mount(setup.props);
    await settle();
    document.querySelector('[data-publish-select="sys-b"]').click();
    await settle();
    assert.equal(gates.length, 2);
    await gates[1].run();
    await settle();
    assert.ok(document.querySelector('[data-publish-class="external"]'), 'the newer plan landed');
    await gates[0].run();
    await settle();
    assert.ok(
      document.querySelector('[data-publish-class="external"]'),
      'the older plan, answering last, is dropped'
    );
  });

  it('Check again re-runs a failed plan, and deselecting every system clears the failure', async () => {
    const setup = world();
    const plan = setup.props.onPlan;
    let fail = true;
    setup.props.onPlan = (request) => {
      if (fail) return Promise.reject(new Error('resolver exploded'));
      return plan(request);
    };
    await harness.mount(setup.props);
    await settle();
    const action = document.querySelector('[data-publish-failed="plan"] [data-notice-action]');
    assert.ok(action.textContent.includes(localized(`${KEY}.PlanFailed.Retry`)));
    fail = false;
    action.click();
    await settle();
    assert.ok(document.querySelector('[data-publish-failed]') === null);
    assert.equal(download().getAttribute('aria-disabled'), null, 'the retry planned cleanly');

    fail = true;
    document.querySelector('[data-publish-select="sys-b"]').click();
    await settle();
    assert.ok(document.querySelector('[data-publish-failed="plan"]'));
    document.querySelector('[data-publish-select="sys-a"]').click();
    document.querySelector('[data-publish-select="sys-b"]').click();
    await settle();
    assert.ok(document.querySelector('[data-publish-failed]') === null, 'no stale failure');
    assert.equal(
      footerStatus().textContent.trim(),
      localized(`${KEY}.DownloadReason.SelectSystem`)
    );
  });

  it('Check again keeps focus in the modal, re-announces a repeat failure, then moves to Download', async () => {
    const setup = world();
    const plan = setup.props.onPlan;
    const answers = [];
    setup.props.onPlan = (request) => {
      const gate = deferred();
      answers.push((ok) => (ok ? plan(request).then(gate.resolve) : gate.reject(new Error('no'))));
      return gate.promise;
    };
    await harness.mount(setup.props);
    await settle();
    answers.shift()(false);
    await settle();
    const headlineKeys = () =>
      localizedIn(document.querySelector('[data-publish-headline]').textContent).map(
        ({ key }) => key
      );
    assert.deepEqual(headlineKeys(), [`${KEY}.Summary.PlanFailed`]);
    const action = document.querySelector('[data-publish-failed="plan"] [data-notice-action]');
    action.focus();
    action.click();
    await settle();
    assert.ok(document.activeElement === action, 'the Notice stays mounted while it re-checks');
    assert.ok(action.textContent.includes(localized(`${KEY}.PlanFailed.Retrying`)));
    answers.shift()(false);
    await settle();
    assert.ok(document.activeElement === action, 'a repeat failure keeps focus on Check again');
    assert.deepEqual(headlineKeys(), [`${KEY}.Summary.PlanFailedAgain`], 'a new line to announce');
    action.click();
    await settle();
    await answers.shift()(true);
    await settle();
    assert.ok(document.querySelector('[data-publish-failed]') === null);
    assert.ok(document.activeElement === download(), 'focus moves on, never to the body');
  });

  it('renders the live headline before any plan has settled', async () => {
    const setup = world();
    setup.props.onPlan = () => deferred().promise;
    await harness.mount(setup.props);
    await settle();
    const headline = document.querySelector('[data-publish-headline]');
    assert.ok(headline !== null, 'the live node exists from the first render');
    assert.equal(headline.getAttribute('aria-live'), 'polite');
    assert.equal(headline.hidden, false);
    assert.notEqual(globalThis.getComputedStyle(headline).display, 'none');
    assert.notEqual(globalThis.getComputedStyle(headline).visibility, 'hidden');
  });

  it('committing back to the entry it was filled from keeps the typed fields', async () => {
    await open();
    type(field('title'), 'Typed title');
    commit(field('id'), 'brand-new');
    await settle();
    commit(field('id'), MODULE.id);
    await settle();
    assert.equal(field('title').value, 'Typed title', 'the entry already filled them once');
  });

  it('while building, a second press, Escape and Cancel do nothing', async () => {
    const never = deferred();
    const { calls } = await open({ publish: () => never.promise });
    type(field('title'), 'Edited');
    await settle();
    download().click();
    download().click();
    await settle();
    assert.equal(calls.publish.length, 1, 'one build');
    const cancel = document.querySelector('[data-publish-cancel]');
    assert.equal(cancel.getAttribute('aria-disabled'), 'true');
    assert.ok(cancel.textContent.includes(localized(`${KEY}.Building`)));
    keydown(field('title'), 'Escape');
    cancel.click();
    await settle();
    assert.equal(calls.confirm.length, 0, 'no discard question mid-build');
    assert.equal(calls.closed, 0);
  });

  it('a download whose record failed keeps the modal open with its own notice', async () => {
    for (const stage of ['record', 'versions']) {
      const { calls } = await open({
        publish: async () => ({ ok: false, downloaded: true, stage, summary: null }),
      });
      download().click();
      await settle();
      const notice = document.querySelector(`[data-publish-after-download="${stage}"]`);
      assert.ok(notice.textContent.includes(localized(`${KEY}.AfterDownload.${stage}.Title`)));
      assert.ok(document.querySelector('[data-publish-failed]') === null, 'not the build copy');
      assert.equal(calls.closed, 0);
      await harness.remount();
    }
  });

  it('a typed version offers to restore the suggestion, which clears it and plans again', async () => {
    const { calls } = await open();
    const row = () => document.querySelector('[data-publish-system="sys-a"]');
    assert.deepEqual(
      localizedIn(row().querySelector('[data-publish-suggested]').textContent).map(
        ({ key }) => key
      ),
      [`${KEY}.Systems.Reason.new`]
    );
    assert.ok(!row().querySelector('[data-publish-restore]'), 'the suggestion needs no restore');
    type(document.querySelector('[data-publish-version="sys-a"]'), '3.0.0');
    await settle();
    const restore = row().querySelector('[data-publish-restore="sys-a"]');
    assert.equal(
      restore.getAttribute('aria-label'),
      localized(`${KEY}.Systems.Restore`, { version: '1.0.0' })
    );
    assert.ok(!row().querySelector('[data-publish-suggested]'), 'the restore replaces the reason');
    const plans = calls.plan.length;
    restore.click();
    await settle();
    assert.equal(document.querySelector('[data-publish-version="sys-a"]').value, '1.0.0');
    assert.deepEqual(calls.plan.at(-1).selections, [{ systemId: 'sys-a', exportVersion: null }]);
    assert.ok(calls.plan.length > plans, 'restoring plans again');
    assert.ok(!row().querySelector('[data-publish-restore]'));
  });

  it('Tab walks the dialog in order and wraps at both ends', async () => {
    await open();
    const root = dialog();
    const tabbable = [...root.querySelectorAll('button, input, textarea, [tabindex]')].filter(
      (node) => !node.disabled && node.tabIndex >= 0 && !node.closest('[hidden]')
    );
    const name = (node) =>
      [
        'data-manager-modal-close',
        'data-publish-select',
        'data-publish-version',
        'data-publish-field',
        'data-publish-url-toggle',
        'data-publish-cancel',
        'data-publish-download',
      ]
        .filter((attribute) => node.hasAttribute(attribute))
        .map((attribute) => `${attribute}=${node.getAttribute(attribute)}`)[0] ?? node.outerHTML;
    assert.deepEqual(tabbable.map(name), [
      'data-manager-modal-close=',
      'data-publish-select=sys-a',
      'data-publish-version=sys-a',
      'data-publish-select=sys-b',
      'data-publish-version=sys-b',
      'data-publish-field=id',
      'data-publish-field=title',
      'data-publish-field=version',
      'data-publish-field=authors',
      'data-publish-url-toggle=true',
      'data-publish-field=description',
      'data-publish-cancel=true',
      'data-publish-download=true',
    ]);
    const last = tabbable.at(-1);
    last.focus();
    assert.equal(keydown(last, 'Tab').defaultPrevented, true);
    assert.ok(document.activeElement === tabbable[0], 'Tab from Download wraps to the close');
    keydown(tabbable[0], 'Tab', { shiftKey: true });
    assert.ok(document.activeElement === last, 'Shift+Tab from the close wraps to Download');
  });

  it('the discard question takes focus over the trapped modal, and Enter or Escape answers it', async () => {
    for (const [key, closes] of [
      ['Enter', 1],
      ['Escape', 0],
    ]) {
      const setup = world();
      const asked = [];
      setup.props.confirmDiscard = () =>
        new Promise((answer) => {
          const box = document.createElement('div');
          box.setAttribute('role', 'dialog');
          const yes = document.createElement('button');
          box.append(yes);
          document.body.append(box);
          box.addEventListener('keydown', (event) => {
            if (!['Enter', 'Escape'].includes(event.key)) return;
            box.remove();
            answer(event.key === 'Enter');
          });
          yes.focus();
          asked.push(yes);
        });
      let closed = 0;
      setup.props.onClose = () => {
        closed += 1;
      };
      await harness.mount(setup.props);
      await settle();
      type(field('title'), 'Edited');
      keydown(field('title'), 'Escape');
      await settle();
      assert.equal(asked.length, 1, 'Escape with edits asks');
      assert.ok(document.activeElement === asked[0], 'focus stays in the question');
      keydown(asked[0], key);
      await settle();
      assert.equal(asked.length, 1, `${key} in the question is not the modal's Escape`);
      assert.equal(closed, closes);
      await harness.remount();
    }
  });
});
