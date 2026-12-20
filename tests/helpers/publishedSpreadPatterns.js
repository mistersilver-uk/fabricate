/**
 * The binding-pattern and attribute readers the published spread tracer in
 * `publishedComponentPublishable.js` resolves names through: pure functions of one AST node.
 */
import { walkNodes } from './moduleAst.js';

/** The names a script expression declares inside itself: callback parameters and local declarations. */
export function declaredWithin(expression) {
  const names = new Set();
  for (const node of walkNodes(expression)) {
    const patterns = [
      ...(node.type.endsWith('FunctionExpression') || node.type === 'ArrowFunctionExpression'
        ? node.params
        : []),
      ...(node.type === 'VariableDeclarator' ? [node.id] : []),
      ...(node.type === 'CatchClause' && node.param ? [node.param] : []),
    ];
    for (const pattern of patterns) for (const name of boundNames(pattern)) names.add(name);
  }
  return names;
}

/** The names a binding pattern introduces. */
export function boundNames(pattern) {
  if (pattern.type === 'Identifier') return [pattern.name];
  if (pattern.type === 'AssignmentPattern') return boundNames(pattern.left);
  if (pattern.type === 'RestElement') return boundNames(pattern.argument);
  if (pattern.type === 'ArrayPattern') {
    return pattern.elements.filter(Boolean).flatMap((element) => boundNames(element));
  }
  return pattern.properties.flatMap((property) =>
    boundNames(property.type === 'RestElement' ? property : property.value)
  );
}

/**
 * The members from the value a pattern binds down to `name`: `[]` for the pattern itself, `null`
 * for a name reached through a rest, an array or a computed key, `undefined` for a name the
 * pattern does not bind.
 */
export function bindingPath(pattern, name) {
  if (!boundNames(pattern).includes(name)) return undefined;
  if (pattern.type === 'Identifier') return [];
  if (pattern.type === 'AssignmentPattern') return bindingPath(pattern.left, name);
  if (pattern.type !== 'ObjectPattern') return null;
  const property = pattern.properties.find(
    (candidate) =>
      candidate.type === 'Property' &&
      boundNames(candidate.value).includes(name) &&
      !candidate.computed
  );
  const inner = property && bindingPath(property.value, name);
  return inner ? [property.key.name ?? property.key.value, ...inner] : null;
}

/** The expression an attribute value is exactly, bare or alone inside quotes; else `undefined`. */
export function singleExpression(value) {
  const parts = [value].flat();
  return parts.length === 1 ? parts[0]?.expression : undefined;
}
