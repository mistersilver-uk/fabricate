/**
 * The two readings the published control gate takes for a key a closure child, not the entry,
 * hands to a control: a key a child of the entry relays to a file of its own
 * (`relayedProps`), and a key the entry requires only while the guard drawing a control holds
 * (`isRequiredData`). `tests/published-component-controls.test.js` reads both over the shipped
 * closures.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { templateOf } from './helpers/apiConvention.js';
import { isRequiredData, relayedProps } from './helpers/publishedForwardedProps.js';

describe('a key a child of the entry relays to a file of its own', () => {
  const entry = {
    name: 'E',
    path: 'src/E.svelte',
    props: { shown: { kind: 'data' }, label: { kind: 'data' } },
  };
  const ast = (source) => templateOf('relay.svelte', source).ast;
  const drawer = ast(
    "<script>import Mid from './Mid.svelte'; let { shown, label } = $props();</script>" +
      '<Mid {shown} heading={label} />'
  );
  const leaf = ast('<script>let { shown, heading } = $props();</script>');
  const relayOver = (mid, owners = []) => ({
    reader: { component: (path) => ({ 'src/Mid.svelte': mid, 'src/Leaf.svelte': leaf })[path] },
    files: new Set([entry.path, 'src/Mid.svelte', 'src/Leaf.svelte']),
    owners,
  });
  const passesOn = ast(
    "<script>import Leaf from './Leaf.svelte'; let { shown, heading } = $props();</script>" +
      '<Leaf {shown} {heading} />'
  );

  it('reads a key the child passes on under its own name, and no key it renames', () => {
    assert.deepEqual(
      [...relayedProps(entry, drawer, 'src/Leaf.svelte', leaf, relayOver(passesOn))],
      [['shown', 'shown']]
    );
  });

  it('reads nothing a child derives before passing it on', () => {
    const mid = ast(
      "<script>import Leaf from './Leaf.svelte'; let { shown } = $props(); const on = $derived(!shown);</script>" +
        '<Leaf shown={on} />'
    );
    assert.equal(relayedProps(entry, drawer, 'src/Leaf.svelte', leaf, relayOver(mid)).size, 0);
  });

  it('reads nothing in a file another published entry owns', () => {
    const relay = relayOver(passesOn, ['src/Leaf.svelte']);
    assert.equal(relayedProps(entry, drawer, 'src/Leaf.svelte', leaf, relay).size, 0);
  });
});

describe('a key required while the control’s own guard holds', () => {
  const props = {
    shown: { kind: 'data' },
    title: { kind: 'data', required: true },
    label: { kind: 'data', requiredWhen: 'shown' },
    press: { kind: 'callback', required: true },
  };

  it('is required data under that guard, and under no other', () => {
    assert.equal(isRequiredData(props.label, 'shown'), true);
    assert.equal(isRequiredData(props.label, 'hidden'), false);
    assert.equal(isRequiredData(props.label), false);
  });

  it('leaves a required data key required under any guard, and a callback never data', () => {
    assert.equal(isRequiredData(props.title), true);
    assert.equal(isRequiredData(props.title, 'shown'), true);
    assert.equal(isRequiredData(props.press, 'shown'), false);
    assert.equal(isRequiredData(props.shown, 'shown'), false);
  });
});
