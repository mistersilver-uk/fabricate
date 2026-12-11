/**
 * Classifies and rewrites the document references of a publication: Item UUIDs under a known key,
 * under a known Item path, inside known HTML fields, and in `aliasItemUuids`. A string under any
 * other key is never touched. Every Foundry read comes through seams.
 */
import { compareStrings } from './codePointOrder.js';

/** Every `*Uuid` key a crafting-system export payload holds, each carrying one UUID string. */
export const UUID_KEYS = Object.freeze(
  new Set([
    'itemUuid',
    'linkedItemUuid',
    'linkedRecipeItemUuid',
    'macroUuid',
    'originItemUuid',
    'propertyMacroUuid',
    'readMacroUuid',
    'registeredItemUuid',
    'sceneRegionUuid',
    'sceneUuid',
    'sourceItemUuid',
    'spendMacroUuid',
  ])
);

/** The one key whose array holds superseded UUIDs (the history class). */
export const HISTORY_KEY = 'aliasItemUuids';

/** Item-document paths (array indices omitted) that hold a single UUID under a non-`*Uuid` key. */
export const ITEM_UUID_PATHS = Object.freeze([
  'effects.origin',
  'flags.core.sourceId',
  '_stats.compendiumSource',
  '_stats.duplicateSource',
]);

/** Item-document paths (array indices omitted) that hold HTML with document links. */
export const ITEM_HTML_PATHS = Object.freeze([
  'system.description.value',
  'system.description.chat',
  'system.unidentified.description',
  'effects.description',
]);

const WORLD_DOCUMENT_LINKS = Object.freeze([
  'Actor',
  'Adventure',
  'Cards',
  'ChatMessage',
  'Combat',
  'JournalEntry',
  'Macro',
  'Playlist',
  'RollTable',
  'Scene',
  'User',
]);

const LINK_PATTERN = new RegExp(
  String.raw`@(UUID|Embed|Compendium|Item|${WORLD_DOCUMENT_LINKS.join('|')})\[([^\]]*)\]`,
  'g'
);

const SEVERITY = Object.freeze({ unresolved: 'blocker', sourceWorldOnly: 'warning' });

function safely(fn, ...args) {
  try {
    return fn(...args) ?? null;
  } catch {
    return null;
  }
}

function packageNameOf(packId) {
  return packId.split('.', 1)[0];
}

function classifyNonItem(parsed, seams) {
  const { packId, documentType, embedded = [] } = parsed;
  if (!packId) {
    const code =
      documentType === 'Actor' && embedded[0] === 'Item' ? 'embeddedActorItem' : 'worldDocument';
    return { cls: 'sourceWorldOnly', code };
  }
  if (packageNameOf(packId) === 'world')
    return { cls: 'sourceWorldOnly', code: 'compendiumNonItem' };
  return classifyPackage(packId, seams) ?? externalOf(packId, seams);
}

/** An unresolved result when the pack's package is not active, else `null`. */
function classifyPackage(packId, seams) {
  const state = safely(seams.packageState, packageNameOf(packId));
  if (!state || state.state === 'uninstalled') {
    return { cls: 'unresolved', code: 'packageUninstalled', guidance: 'installPackage' };
  }
  if (state.state !== 'active') {
    return { cls: 'unresolved', code: 'packageInactive', guidance: 'enableModule' };
  }
  return null;
}

function externalOf(packId, seams) {
  const packageName = packageNameOf(packId);
  const packageType = safely(seams.packageState, packageName)?.type ?? 'module';
  return { cls: 'external', packageName, packageType };
}

function classifyItem(parsed, seams) {
  const { packId, documentId } = parsed;
  const base = packId ? `Compendium.${packId}.Item.${documentId}` : `Item.${documentId}`;
  const suffix = (parsed.embedded ?? []).map((segment) => `.${segment}`).join('');
  const packaged = !packId || packageNameOf(packId) === 'world';
  const blocked = packaged ? null : classifyPackage(packId, seams);
  if (blocked) return { ...blocked, canonical: base, suffix };
  if (!safely(seams.resolve, base)) {
    return { cls: 'unresolved', code: 'unresolvedItem', canonical: base, suffix };
  }
  if (packaged) return { cls: 'packaged', canonical: base, suffix };
  return { ...externalOf(packId, seams), canonical: base, suffix };
}

/**
 * A memoised classifier over the resolver seams.
 *
 * `seams.parseUuid(uuid)` answers `{ documentType, documentId, packId, embedded }` (redirects
 * applied; `packId` is `<package>.<pack>` or null for a world document; `embedded` is the flat
 * `[Type, id, ...]` tail) or null. `seams.resolve(uuid)` answers the document or null, as
 * `fromUuidSync(uuid, { strict: false })` does. `seams.packageState(name)` answers
 * `{ state: 'active'|'inactive'|'uninstalled', type: 'module'|'system'|'world' }`.
 *
 * A classification is `{ cls, code?, guidance?, canonical?, suffix?, packageName?, packageType? }`
 * with `cls` one of `packaged`, `external`, `sourceWorldOnly` or `unresolved`; `canonical` is the
 * Item UUID without its embedded suffix.
 *
 * @returns {(uuid: string) => object}
 */
export function createReferenceClassifier(seams) {
  const memo = new Map();
  return (uuid) => {
    if (!memo.has(uuid)) memo.set(uuid, classifyUncached(uuid, seams));
    return memo.get(uuid);
  };
}

function classifyUncached(uuid, seams) {
  const parsed = safely(seams.parseUuid, uuid);
  if (!parsed?.documentType || !parsed.documentId) {
    return { cls: 'unresolved', code: 'malformedUuid' };
  }
  return parsed.documentType === 'Item'
    ? classifyItem(parsed, seams)
    : classifyNonItem(parsed, seams);
}

/** Record `path` with array indices dropped, so a table entry matches every element. */
const pathKey = (segments) => segments.filter((segment) => typeof segment === 'string').join('.');

/**
 * Rewrites a value's references. Pass 1 may omit `packagedTarget` to scan: packaged references are
 * then reported but kept. Otherwise `packagedTarget(canonicalItemUuid)` answers the module
 * compendium UUID (`Compendium.<module>.<pack>.Item.<id>`) or null.
 *
 * @param {object} options
 * @param {(uuid: string) => object} options.classify from {@link createReferenceClassifier}
 * @param {(canonical: string) => string|null} [options.packagedTarget]
 * @param {Iterable<string>} [options.selfUuids] Item UUIDs of the document being walked
 * @param {Iterable<string>} [options.uuidPaths] extra single-UUID paths, as {@link ITEM_UUID_PATHS}
 * @param {Iterable<string>} [options.htmlPaths] HTML field paths, as {@link ITEM_HTML_PATHS}
 * @returns {(value: unknown) => RewriteResult}
 */
export function createReferenceRewriter({
  classify,
  packagedTarget = null,
  selfUuids = [],
  uuidPaths = [],
  htmlPaths = [],
}) {
  const ctx = {
    classify,
    packagedTarget,
    selfUuids: new Set(selfUuids),
    uuidPaths: new Set(uuidPaths),
    htmlPaths: new Set(htmlPaths),
  };
  return (value) => {
    const references = [];
    const rewritten = walk(value, [], { ...ctx, references });
    return summarize(rewritten, references);
  };
}

function walk(node, segments, ctx) {
  if (Array.isArray(node)) {
    return node.map((child, index) => walk(child, [...segments, index], ctx));
  }
  if (!node || typeof node !== 'object') return node;
  return Object.fromEntries(
    Object.entries(node).map(([key, child]) => [
      key,
      walkMember(key, child, [...segments, key], ctx),
    ])
  );
}

function walkMember(key, child, segments, ctx) {
  const where = pathKey(segments);
  if (key === HISTORY_KEY && Array.isArray(child)) return rewriteHistory(child, segments, ctx);
  if (typeof child === 'string') {
    if (UUID_KEYS.has(key) || ctx.uuidPaths.has(where)) return rewriteScalar(child, segments, ctx);
    if (ctx.htmlPaths.has(where)) return rewriteHtml(child, segments, ctx);
    return child;
  }
  return walk(child, segments, ctx);
}

/** The text a classified reference becomes, and the entry that reports it (null when excluded). */
function applyClass(uuid, found, segments, ctx) {
  const entry = { cls: found.cls, path: segments.join('.'), uuid, code: found.code };
  if (found.guidance) entry.guidance = found.guidance;
  if (found.cls === 'external') {
    entry.packageName = found.packageName;
    entry.packageType = found.packageType;
  }
  if (found.cls !== 'packaged') return { text: uuid, entry };
  entry.canonical = found.canonical;
  const own = ctx.selfUuids.has(found.canonical);
  if (!ctx.packagedTarget) return { text: uuid, entry: own ? null : entry };
  const target = ctx.packagedTarget(found.canonical);
  if (!target) {
    return { text: uuid, entry: { ...entry, cls: 'unresolved', code: 'packagedTargetMissing' } };
  }
  entry.target = `${target}${found.suffix}`;
  return { text: entry.target, entry: own ? null : entry };
}

function rewriteScalar(uuid, segments, ctx) {
  if (uuid === '') return uuid;
  const { text, entry } = applyClass(uuid, ctx.classify(uuid), segments, ctx);
  if (entry) ctx.references.push(entry);
  return text;
}

function rewriteHistory(values, segments, ctx) {
  const kept = [];
  for (const [index, uuid] of values.entries()) {
    if (typeof uuid !== 'string' || uuid === '') continue;
    const where = [...segments, index];
    const { text, entry } = applyClass(uuid, ctx.classify(uuid), where, ctx);
    const survives = !entry || entry.cls === 'packaged' || entry.cls === 'external';
    ctx.references.push({
      ...(entry ?? { cls: 'packaged', path: where.join('.'), uuid }),
      cls: 'history',
      underlying: entry?.cls ?? 'packaged',
      outcome: survives ? (entry?.cls === 'external' ? 'kept' : 'rewritten') : 'dropped',
    });
    if (survives && !kept.includes(text)) kept.push(text);
  }
  return kept;
}

function rewriteHtml(html, segments, ctx) {
  return html.replaceAll(LINK_PATTERN, (match, type, body) => {
    const replacement = rewriteLink(type, body, segments, ctx);
    return replacement ?? match;
  });
}

/** The replacement text for one `@Type[body]` link, or null to keep it as written. */
function rewriteLink(type, body, segments, ctx) {
  if (WORLD_DOCUMENT_LINKS.includes(type)) {
    ctx.references.push({
      cls: 'sourceWorldOnly',
      code: 'worldDocument',
      path: segments.join('.'),
      uuid: `${type}.${body}`,
    });
    return null;
  }
  if (type === 'UUID') return rewriteUuidLink(body, '#', segments, ctx);
  if (type === 'Embed') return rewriteUuidLink(body, ' ', segments, ctx);
  const uuid = type === 'Item' ? `Item.${body}` : legacyCompendiumUuid(body);
  const { text, entry } = applyClass(uuid, ctx.classify(uuid), segments, ctx);
  if (entry) ctx.references.push(entry);
  return text === uuid ? null : `@UUID[${text}]`;
}

const legacyCompendiumUuid = (body) =>
  body.startsWith('Compendium.') ? body : `Compendium.${body}`;

/** Rewrite the UUID that leads `body`, up to `separator`; a relative `.x` UUID is left as is. */
function rewriteUuidLink(body, separator, segments, ctx) {
  if (body.startsWith('.')) return null;
  const cut = body.indexOf(separator);
  const uuid = cut === -1 ? body : body.slice(0, cut);
  const tail = cut === -1 ? '' : body.slice(cut);
  if (uuid === '') return null;
  const { text, entry } = applyClass(uuid, ctx.classify(uuid), segments, ctx);
  if (entry) ctx.references.push(entry);
  return text === uuid ? null : `@${separator === '#' ? 'UUID' : 'Embed'}[${text}${tail}]`;
}

/**
 * @typedef {object} RewriteResult
 * @property {unknown} value the rewritten clone
 * @property {object[]} references every reported reference, ordered by path then UUID
 * @property {object[]} blockers the `unresolved` references
 * @property {object[]} warnings the `sourceWorldOnly` references and each dropped history value
 * @property {Array<{id: string, type: string}>} externalPackages sorted by id
 * @property {string[]} packagedItemUuids sorted canonical Item UUIDs of packaged references
 */
function summarize(value, references) {
  const sorted = references.toSorted(
    (a, b) => compareStrings(a.path, b.path) || compareStrings(a.uuid, b.uuid)
  );
  const severe = (entry) =>
    entry.cls === 'history' ? entry.outcome === 'dropped' && 'warning' : SEVERITY[entry.cls];
  const withSeverity = sorted.map((entry) => ({ ...entry, severity: severe(entry) || null }));
  const packages = new Map();
  for (const entry of withSeverity) {
    if (entry.cls === 'external' || entry.outcome === 'kept')
      packages.set(entry.packageName, entry.packageType);
  }
  return {
    value,
    references: withSeverity,
    blockers: withSeverity.filter((entry) => entry.severity === 'blocker'),
    warnings: withSeverity.filter((entry) => entry.severity === 'warning'),
    externalPackages: [...packages]
      .map(([id, type]) => ({ id, type }))
      .sort((a, b) => compareStrings(a.id, b.id)),
    packagedItemUuids: [
      ...new Set(
        withSeverity
          .filter((entry) => entry.cls === 'packaged' && entry.canonical)
          .map((entry) => entry.canonical)
      ),
    ].sort(compareStrings),
  };
}
