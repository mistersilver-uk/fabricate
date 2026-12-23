/**
 * The props a published entry's own file passes a child component straight through: the reading
 * the controls gate (`tests/published-component-controls.test.js`) uses to tell when a control in
 * another published entry's own file is reached by the drawing entry's key rather than the owner's,
 * and, for a control a child draws, whether the key naming it is data the entry requires.
 */
import { walkNodes } from './moduleAst.js';
import { propLocals, publishedLocals, referencedNames } from './publishedComponentGate.js';

/** Whether a key is `data` that is required, or required while the control's own guard holds. */
export const isRequiredData = (spec, guard = null) =>
  spec?.kind === 'data' &&
  (spec.required === true || (guard !== null && spec.requiredWhen === guard));

/**
 * Each prop of the child at `childPath` that the drawing entry's own file passes it under the name
 * of one of the entry's published keys, reading that key, as the child's local by the entry's key.
 * A child drawn through another file between them is `relayedProps`'s.
 *
 * @param {{props: object}} drawer The drawing entry.
 * @param {object} drawerAst The drawing entry's own parsed component.
 * @param {string} childPath The child's repository-relative path.
 * @param {object} childAst The child's parsed component.
 * @returns {Map<string, string>} The entry's key by the child's local name for that prop.
 */
export function forwardedProps(drawer, drawerAst, childPath, childAst) {
  return passedThrough(publishedLocals(drawer, drawerAst), drawerAst, childPath, childAst);
}

/** The child's local by the key, for each prop `parentAst` passes it reading a local `published` maps to that key. */
function passedThrough(published, parentAst, childPath, childAst) {
  const name = childPath
    .split('/')
    .at(-1)
    .replace(/\.svelte$/, '');
  const childLocals = new Map(propLocals(childAst).map(({ key, local }) => [key, local]));
  const forwarded = new Map();
  for (const node of walkNodes(parentAst.fragment)) {
    if (node.type !== 'Component' || node.name !== name) continue;
    for (const attribute of node.attributes) {
      if (attribute.type !== 'Attribute' || !childLocals.has(attribute.name)) continue;
      const reads = [attribute.value]
        .flat()
        .flatMap((part) =>
          part?.type === 'ExpressionTag' ? [...referencedNames(part.expression)] : []
        );
      if (reads.some((local) => published.get(local) === attribute.name)) {
        forwarded.set(childLocals.get(attribute.name), attribute.name);
      }
    }
  }
  return forwarded;
}

/**
 * The props of the file at `childPath` that a child of the drawing entry passes on straight through,
 * each one the entry passed that child straight through: the entry's key by the grandchild's local.
 * `files` lists the drawn closure, each parsed by `reader.component`; a file one of `owners`, the
 * paths of the published entries, reads nothing, being an entry of its own.
 */
export function relayedProps(drawer, drawerAst, childPath, childAst, { reader, files, owners }) {
  const relayed = new Map();
  if (owners.includes(childPath)) return relayed;
  for (const path of files) {
    if (path === childPath || path === drawer.path) continue;
    const ast = reader.component(path);
    const reached = forwardedProps(drawer, drawerAst, path, ast);
    if (reached.size === 0) continue;
    for (const [local, key] of passedThrough(reached, ast, childPath, childAst)) {
      relayed.set(local, key);
    }
  }
  return relayed;
}
