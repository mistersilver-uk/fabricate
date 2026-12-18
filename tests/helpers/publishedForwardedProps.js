/**
 * The props a published entry's own file passes a child component straight through: the reading
 * the controls gate (`tests/published-component-controls.test.js`) uses to tell when a control in
 * another published entry's own file is reached by the drawing entry's key rather than the owner's.
 */
import { walkNodes } from './moduleAst.js';
import { propLocals, publishedLocals, referencedNames } from './publishedComponentGate.js';

/**
 * Each prop of the child at `childPath` that the drawing entry's own file passes it under the name
 * of one of the entry's published keys, reading that key, as the child's local by the entry's key.
 * A child drawn through another file between them is not read.
 *
 * @param {{props: object}} drawer The drawing entry.
 * @param {object} drawerAst The drawing entry's own parsed component.
 * @param {string} childPath The child's repository-relative path.
 * @param {object} childAst The child's parsed component.
 * @returns {Map<string, string>} The entry's key by the child's local name for that prop.
 */
export function forwardedProps(drawer, drawerAst, childPath, childAst) {
  const name = childPath
    .split('/')
    .at(-1)
    .replace(/\.svelte$/, '');
  const published = publishedLocals(drawer, drawerAst);
  const childLocals = new Map(propLocals(childAst).map(({ key, local }) => [key, local]));
  const forwarded = new Map();
  for (const node of walkNodes(drawerAst.fragment)) {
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
