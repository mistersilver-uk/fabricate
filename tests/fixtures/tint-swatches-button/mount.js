/**
 * Mounts the published `TintSwatches` in its button form through the page-session seam, as a
 * companion does, in a frame with no Fabricate root and no manager window. `?host=` is `page`,
 * the square beside a field in the page; `dialog`, in a modal `<dialog>`; `detached`, in a window
 * `window.open` opens once `[data-fixture-open-detached]` is pressed, whose document is the
 * page's own. The companion holds `value` and passes each choice back through `update`; the
 * choices are recorded on `globalThis.__tintButton.calls` and the window it was drawn in on
 * `globalThis.__tintButton.host`.
 */
import '../../../src/ui/publishedComponents.svelte.js';
import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

Object.assign(globalThis, { game: { fabricate: { ready: true } } });

const host = new URLSearchParams(globalThis.location.search).get('host') ?? 'page';
const calls = [];
const state = { calls, host: null, update: null };
Object.assign(globalThis, { __tintButton: state });

function mountIn(doc, container) {
  const field = doc.createElement('input');
  field.setAttribute('aria-label', 'Name');
  field.dataset.fixtureField = '';
  const target = doc.createElement('span');
  target.dataset.fixtureTarget = '';
  container.dataset.host = host;
  container.append(field, target);
  let value = 'azure';
  const props = () => ({
    value,
    ariaLabel: 'Colour',
    form: 'button',
    onChange: (next) => {
      calls.push(next);
      value = next;
      handle.update(props());
    },
  });
  const handle = publishedComponentSeam.publicApi.mount('TintSwatches', {
    target,
    props: props(),
  });
  state.host = doc === document ? 'page' : 'detached';
  return handle;
}

if (host === 'dialog') {
  const dialog = document.createElement('dialog');
  dialog.style.width = '420px';
  document.body.append(dialog);
  mountIn(document, dialog);
  dialog.showModal();
} else if (host === 'detached') {
  const open = document.createElement('button');
  open.type = 'button';
  open.dataset.fixtureOpenDetached = '';
  open.textContent = 'Open';
  open.addEventListener('click', () => {
    const popout = globalThis.open('', '', 'popup,width=480,height=360');
    popout.document.head.append(
      ...[...document.querySelectorAll('link[rel="stylesheet"], style')].map((node) =>
        popout.document.importNode(node, true)
      )
    );
    mountIn(
      popout.document,
      popout.document.body.appendChild(popout.document.createElement('div'))
    );
    state.popout = popout;
  });
  document.body.append(open);
} else {
  mountIn(document, document.body.appendChild(document.createElement('div')));
}

Object.assign(globalThis, { __tintButtonReady: true });
