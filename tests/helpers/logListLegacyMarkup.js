/**
 * Mounts that pass none of `LogList`'s row-action or entry-detail props, and the markup
 * `tests/fixtures/log-list/legacy-markup.json` pins for them: each entry's line, its outcome chip
 * beside the name, and the `action` snippet. The reading keeps the list's own elements, with each
 * `Chip` and `Medallion` drawn as a placeholder keeping its classes and `data-*` hooks, and
 * Svelte's scoping classes, comments and the blanks between tags dropped, so only a change to
 * the list's own markup moves it.
 */

const ENTRIES = Object.freeze([
  {
    key: 'a',
    text: 'Iron sword',
    when: 'Today',
    art: 'icons/svg/sword.svg',
    outcome: { icon: 'fa-circle-check', label: 'Succeeded', tone: 'success' },
    props: { 'data-probe-entry': 'a' },
  },
  {
    key: 'b',
    text: 'Healing draught',
    when: '',
    tone: 'danger',
    outcome: {
      icon: 'fa-circle-xmark',
      label: 'Failed',
      tone: 'danger',
      props: { 'data-probe-outcome': 'b' },
    },
    props: { 'data-probe-entry': 'b' },
  },
]);

/** Each legacy mount's props by name, its `action` snippet built with `createRawSnippet`. */
export function legacyCases(createRawSnippet) {
  const action = createRawSnippet((entry) => ({
    render: () => `<button type="button" data-probe-action="${entry().key}">x</button>`,
  }));
  const open = () => {};
  return {
    inert: { entries: ENTRIES, ariaLabel: 'History' },
    open: { entries: ENTRIES, ariaLabel: 'History', selectedKey: 'b', onOpen: open },
    snippet: { entries: ENTRIES, ariaLabel: 'History', onOpen: open, action, class: 'is-caller' },
  };
}

const PLACEHOLDERS = Object.freeze([
  ['.manager-chip', 'x-chip'],
  ['.fab-medallion', 'x-medallion'],
]);

/** `root`'s inner markup with the list's own elements kept and its leaves stood in for. */
export function legacyMarkup(root) {
  const copy = root.cloneNode(true);
  for (const [selector, tag] of PLACEHOLDERS) {
    for (const node of copy.querySelectorAll(selector)) {
      const stand = node.ownerDocument.createElement(tag);
      stand.textContent = node.textContent.trim();
      for (const { name, value } of node.attributes) {
        if (name === 'class' || name.startsWith('data-')) stand.setAttribute(name, value);
      }
      const art = node.querySelector('img')?.getAttribute('src');
      if (art) stand.setAttribute('art', art);
      node.replaceWith(stand);
    }
  }
  for (const node of copy.querySelectorAll('[class]')) {
    const kept = [...node.classList].filter((name) => !name.startsWith('svelte-'));
    node.setAttribute('class', kept.join(' '));
  }
  return copy.innerHTML.replaceAll(/<!--[^]*?-->/gu, '').replaceAll(/>\s+</gu, '><');
}
