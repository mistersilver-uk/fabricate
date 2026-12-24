/**
 * The Svelte context through which a Fabricate app root hands its tree `localize(key)`, so a shared
 * primitive localizes its own fallback copy without importing `foundryBridge`. A tree mounted with
 * none, a published mount among them, draws the fallback and calls no `game.i18n`.
 */
export const APP_LOCALIZER = Symbol('fabricate.appLocalizer');

/**
 * The context holding the tooltip facade `{ show(element, text), hide(element), owns(element),
 * holdDescribedBy(element, read) }` a root hands its tree, so `IconButton` opens a focus tooltip
 * without reading `game`; a tree mounted with none opens none. A registry key, which
 * `Button` and `Stepper` read by name.
 */
export const APP_TOOLTIPS = Symbol.for('fabricate.appTooltips');

/**
 * The context holding the drag reader `(event) => payload` a root hands its tree, so `LinkField`
 * reads a drop as every Fabricate drop target does, through the host bridge, without importing it;
 * a tree mounted with none, a published mount among them, reads the drop's `text/plain` JSON.
 */
export const APP_DRAG_READER = Symbol('fabricate.appDragReader');

/**
 * The context a published mount hands its tree, `true`, so a primitive whose published default
 * differs from its in-app one, as `PageHeader`'s heading level does, draws the published one.
 */
export const PUBLISHED_TREE = Symbol.for('fabricate.publishedTree');

/**
 * Svelte's `mount` for a Fabricate root: each tree carries `localize`, and `tooltips` and
 * `readDrag` when given, beside the caller's context.
 */
export const mountWithLocalizer = (mount, localize, tooltips, readDrag) => (component, options) =>
  mount(component, {
    ...options,
    context: new Map([
      ...(options?.context ?? []),
      [APP_LOCALIZER, localize],
      ...(tooltips ? [[APP_TOOLTIPS, tooltips]] : []),
      ...(readDrag ? [[APP_DRAG_READER, readDrag]] : []),
    ]),
  });
