/**
 * Classifies and rewrites the document references of a publication: Item UUIDs under a known key,
 * provenance paths, `aliasItemUuids`, and the document links inside known HTML fields. A string
 * under any other key is never touched. Every Foundry read comes through seams.
 */
import { compareCodePoints } from '../utils/canonicalJson.js';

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

/** The keys of {@link UUID_KEYS} that name a non-Item document, so a malformed value only warns. */
export const NON_ITEM_UUID_KEYS = Object.freeze(
  new Set([
    'macroUuid',
    'propertyMacroUuid',
    'readMacroUuid',
    'sceneRegionUuid',
    'sceneUuid',
    'spendMacroUuid',
  ])
);

/** The one key whose array holds superseded UUIDs (the history class). */
export const HISTORY_KEY = 'aliasItemUuids';

/**
 * Item-document paths (array indices omitted) that record where a document came from. A provenance
 * value follows history semantics: rewritten when packaged with a target, kept when external
 * (declaring no owner), otherwise dropped with a warning. It never blocks.
 */
export const PROVENANCE_PATHS = Object.freeze([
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

/** Core's content-link document types other than Item, which is resolved on its own. */
const WORLD_DOCUMENT_LINKS = Object.freeze([
  'Actor',
  'Cards',
  'JournalEntry',
  'Macro',
  'PlaylistSound',
  'RollTable',
  'Scene',
]);

const LINK_PATTERN = new RegExp(
  String.raw`@(UUID|Compendium|Item|${WORLD_DOCUMENT_LINKS.join('|')})\[([^#\]]+)(?:#([^\]]+))?\]`,
  'g'
);
const EMBED_PATTERN = /@Embed\[([^\]]+)\]/gi;
const TOKEN_PATTERN = /(?:[^\s"]+|"[^"]*")+/g;
const ID_PATTERN = /^[A-Za-z0-9]{16}$/;
const SEVERITY = Object.freeze({ unresolved: 'blocker', sourceWorldOnly: 'warning' });
const DROP = Symbol('drop');

function safely(fn, ...args) {
  try {
    return fn(...args) ?? null;
  } catch {
    return null;
  }
}

const packageNameOf = (packId) => packId.split('.', 1)[0];

/** The `<package>.<pack>` of a `Compendium.` UUID string, else null. */
function packIdOf(uuid) {
  const [head, scope, pack] = uuid.split('.', 3);
  return head === 'Compendium' && scope && pack ? `${scope}.${pack}` : null;
}

function classifyNonItem(parsed, packId, seams) {
  const { documentType, embedded = [] } = parsed;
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

function classifyItem(parsed, packId, seams) {
  const base = packId
    ? `Compendium.${packId}.Item.${parsed.documentId}`
    : `Item.${parsed.documentId}`;
  const suffix = (parsed.embedded ?? []).map((segment) => `.${segment}`).join('');
  const world = !packId || packageNameOf(packId) === 'world';
  const blocked = world ? null : classifyPackage(packId, seams);
  if (blocked) return { ...blocked, canonical: base, suffix };
  if (!safely(seams.resolve, base)) {
    return { cls: 'unresolved', code: 'unresolvedItem', canonical: base, suffix };
  }
  if (world) return { cls: 'packaged', canonical: base, suffix };
  return { ...externalOf(packId, seams), canonical: base, suffix };
}

/**
 * A memoised classifier over the resolver seams.
 *
 * `seams.parseUuid(uuid)` is `foundry.utils.parseUuid`: it answers `{ uuid, documentType,
 * documentId, embedded, ... }` with redirects applied, where `embedded` is the flat `[Type, id, ...]`
 * tail after the primary document. It carries no pack id: the pack comes from the answered `uuid`
 * string. For an untyped UUID into a pack that is not loaded, `documentType` is undefined.
 * `seams.resolve(uuid)` answers the document or null, as `fromUuidSync(uuid, { strict: false })`.
 * `seams.packageState(name)` answers `{ state: 'active'|'inactive'|'uninstalled',
 * type: 'module'|'system'|'world' }`.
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
  if (!parsed) return { cls: 'unresolved', code: 'malformedUuid' };
  const packId = packIdOf(typeof parsed.uuid === 'string' ? parsed.uuid : uuid);
  if (!parsed.documentType || !parsed.documentId) {
    const blocked =
      packId && packageNameOf(packId) !== 'world' ? classifyPackage(packId, seams) : null;
    return blocked ?? { cls: 'unresolved', code: 'malformedUuid' };
  }
  return parsed.documentType === 'Item'
    ? classifyItem(parsed, packId, seams)
    : classifyNonItem(parsed, packId, seams);
}

/** Record `path` with array indices dropped, so a table entry matches every element. */
const pathKey = (segments) => segments.filter((segment) => typeof segment === 'string').join('.');

/**
 * Rewrites a value's references. Pass 1 may omit `packagedTarget` to scan: packaged references are
 * then reported but kept. Otherwise `packagedTarget(canonicalItemUuid)` answers the module
 * compendium UUID (`Compendium.<module>.<pack>.Item.<id>`) or null. An alias or provenance value
 * never forces packaging: with no target it is dropped with a warning.
 *
 * @param {object} options
 * @param {(uuid: string) => object} options.classify from {@link createReferenceClassifier}
 * @param {(canonical: string) => string|null} [options.packagedTarget]
 * @param {(type: string, packId: string|null, target: string) => string|null} [options.resolveLegacy]
 *   a legacy by-name link target to its canonical UUID
 * @param {Iterable<string>} [options.selfUuids] Item UUIDs of the document being walked
 * @param {Iterable<string>} [options.provenancePaths] paths as {@link PROVENANCE_PATHS}
 * @param {Iterable<string>} [options.htmlPaths] HTML field paths, as {@link ITEM_HTML_PATHS}
 * @returns {(value: unknown) => RewriteResult}
 */
export function createReferenceRewriter({
  classify,
  packagedTarget = null,
  resolveLegacy = null,
  selfUuids = [],
  provenancePaths = [],
  htmlPaths = [],
}) {
  const ctx = {
    classify,
    packagedTarget,
    resolveLegacy,
    selfUuids: new Set(selfUuids),
    provenancePaths: new Set(provenancePaths),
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
  const members = Object.entries(node)
    .map(([key, child]) => [key, walkMember(key, child, [...segments, key], ctx)])
    .filter(([, child]) => child !== DROP);
  return Object.fromEntries(members);
}

function walkMember(key, child, segments, ctx) {
  const where = pathKey(segments);
  if (key === HISTORY_KEY && Array.isArray(child)) return rewriteHistory(child, segments, ctx);
  if (typeof child !== 'string') return walk(child, segments, ctx);
  if (UUID_KEYS.has(key)) return rewriteScalar(child, segments, ctx, NON_ITEM_UUID_KEYS.has(key));
  if (ctx.provenancePaths.has(where)) return rewriteProvenance(child, segments, ctx);
  if (ctx.htmlPaths.has(where)) return rewriteHtml(child, segments, ctx);
  return child;
}

function baseEntry(uuid, found, segments) {
  const entry = { cls: found.cls, path: segments.join('.'), uuid, code: found.code };
  if (found.guidance) entry.guidance = found.guidance;
  if (found.cls === 'external') {
    entry.packageName = found.packageName;
    entry.packageType = found.packageType;
  }
  if (found.canonical) entry.canonical = found.canonical;
  return entry;
}

/** The text a classified reference becomes, and the entry that reports it (null when excluded). */
function applyClass(uuid, found, segments, ctx) {
  const entry = baseEntry(uuid, found, segments);
  if (found.cls !== 'packaged') return { rewritten: uuid, entry };
  const own = ctx.selfUuids.has(found.canonical);
  if (!ctx.packagedTarget) return { rewritten: uuid, entry: own ? null : entry };
  const target = ctx.packagedTarget(found.canonical);
  if (!target) {
    return {
      rewritten: uuid,
      entry: { ...entry, cls: 'unresolved', code: 'packagedTargetMissing' },
    };
  }
  entry.target = `${target}${found.suffix}`;
  return { rewritten: entry.target, entry: own ? null : entry };
}

/**
 * History semantics for a superseded or provenance value: rewritten when packaged with a target
 * (or while scanning), kept when external, otherwise dropped with a warning. `kind` names the
 * entry class and the not-packaged code.
 */
function applySoft(uuid, found, segments, ctx, kind) {
  const entry = { ...baseEntry(uuid, found, segments), cls: kind, underlying: found.cls };
  if (found.cls === 'external') return { rewritten: uuid, entry: { ...entry, outcome: 'kept' } };
  if (found.cls !== 'packaged') return { rewritten: DROP, entry: { ...entry, outcome: 'dropped' } };
  if (!ctx.packagedTarget) return { rewritten: uuid, entry: { ...entry, outcome: 'rewritten' } };
  const target = ctx.packagedTarget(found.canonical);
  if (!target) {
    const code = kind === 'history' ? 'aliasNotPackaged' : 'provenanceNotPackaged';
    return { rewritten: DROP, entry: { ...entry, code, outcome: 'dropped' } };
  }
  const rewritten = `${target}${found.suffix}`;
  const own = ctx.selfUuids.has(found.canonical);
  return { rewritten, entry: own ? null : { ...entry, target: rewritten, outcome: 'rewritten' } };
}

/** A malformed value under a non-Item key is a warning, not a blocker. */
function adjustMalformed(found, nonItem) {
  return nonItem && found.code === 'malformedUuid'
    ? { cls: 'sourceWorldOnly', code: 'malformedUuid' }
    : found;
}

function rewriteScalar(uuid, segments, ctx, nonItem) {
  if (uuid === '') return uuid;
  const found = adjustMalformed(ctx.classify(uuid), nonItem);
  const { rewritten, entry } = applyClass(uuid, found, segments, ctx);
  if (entry) ctx.references.push(entry);
  return rewritten;
}

function rewriteProvenance(uuid, segments, ctx) {
  if (uuid === '') return uuid;
  const { rewritten, entry } = applySoft(uuid, ctx.classify(uuid), segments, ctx, 'provenance');
  if (entry) ctx.references.push(entry);
  return rewritten;
}

function rewriteHistory(values, segments, ctx) {
  const kept = [];
  for (const [index, uuid] of values.entries()) {
    if (typeof uuid !== 'string' || uuid === '') continue;
    const { rewritten, entry } = applySoft(
      uuid,
      ctx.classify(uuid),
      [...segments, index],
      ctx,
      'history'
    );
    if (entry) ctx.references.push(entry);
    if (rewritten !== DROP && !kept.includes(rewritten)) kept.push(rewritten);
  }
  return kept;
}

function rewriteHtml(html, segments, ctx) {
  const linked = html.replaceAll(LINK_PATTERN, (match, type, target, anchor) => {
    return rewriteLink(type, target, anchor ? `#${anchor}` : '', segments, ctx) ?? match;
  });
  return linked.replaceAll(EMBED_PATTERN, (match, config) => {
    const next = rewriteEmbed(config, segments, ctx);
    return next === null ? match : `${match.slice(0, 6)}[${next}]`;
  });
}

/** The replacement text for one `@Type[target#anchor]` link, or null to keep it as written. */
function rewriteLink(type, target, anchor, segments, ctx) {
  if (WORLD_DOCUMENT_LINKS.includes(type)) {
    const uuid = `${type}.${target}`;
    ctx.references.push({
      cls: 'sourceWorldOnly',
      code: 'worldDocument',
      path: segments.join('.'),
      uuid,
    });
    return null;
  }
  if (type === 'UUID') {
    const rewritten = rewriteUuidText(target, segments, ctx);
    return rewritten === target ? null : `@UUID[${rewritten}${anchor}]`;
  }
  return rewriteLegacyLink(type, target, anchor, segments, ctx);
}

/** Rewrite one UUID string in a link; a relative `.x` UUID is left as is, and a sibling warns. */
function rewriteUuidText(uuid, segments, ctx) {
  if (uuid.startsWith('.')) {
    if (!uuid.slice(1).includes('.')) {
      ctx.references.push({
        cls: 'sourceWorldOnly',
        code: 'relativeSiblingLink',
        path: segments.join('.'),
        uuid,
      });
    }
    return uuid;
  }
  const { rewritten, entry } = applyClass(uuid, ctx.classify(uuid), segments, ctx);
  if (entry) ctx.references.push(entry);
  return rewritten;
}

/** The legacy link's UUID, pack and the name-or-id its last part holds. */
function describeLegacy(type, target) {
  if (type === 'Item') return { uuid: `Item.${target}`, packId: null, key: target };
  const body = target.startsWith('Compendium.') ? target.slice('Compendium.'.length) : target;
  const [scope, pack, ...rest] = body.split('.');
  const key = rest.join('.');
  return { uuid: `Compendium.${scope}.${pack}.${key}`, packId: `${scope}.${pack}`, key };
}

function rewriteLegacyLink(type, target, anchor, segments, ctx) {
  const legacy = describeLegacy(type, target);
  let uuid = legacy.uuid;
  let found = ctx.classify(uuid);
  const missed = found.cls === 'unresolved' && !found.guidance;
  if (missed && !ID_PATTERN.test(legacy.key)) {
    const named = safely(ctx.resolveLegacy, type, legacy.packId, legacy.key);
    if (!named) {
      ctx.references.push({
        cls: 'sourceWorldOnly',
        code: 'legacyNameLink',
        guidance: 'relinkAsUuid',
        path: segments.join('.'),
        uuid: `${type}.${target}`,
      });
      return null;
    }
    uuid = named;
    found = ctx.classify(uuid);
  }
  const { rewritten, entry } = applyClass(uuid, found, segments, ctx);
  if (entry) ctx.references.push(entry);
  return rewritten === uuid ? null : `@UUID[${rewritten}${anchor}]`;
}

/** The UUID token of an `@Embed` config as core reads it: `uuid=` first, else the first plain UUID. */
function findEmbedToken(tokens, ctx) {
  const keyed = tokens.find((token) => token[0].startsWith('uuid='));
  if (keyed) return { token: keyed, prefix: 'uuid=', uuid: keyed[0].slice('uuid='.length) };
  const plain = tokens.find(
    (token) =>
      !token[0].includes('=') &&
      (token[0].startsWith('.') || ctx.classify(token[0]).code !== 'malformedUuid')
  );
  return plain ? { token: plain, prefix: '', uuid: plain[0] } : null;
}

/** The embed config with only its UUID token rewritten, or null when nothing changes. */
function rewriteEmbed(config, segments, ctx) {
  const found = findEmbedToken([...config.matchAll(TOKEN_PATTERN)], ctx);
  if (!found) return null;
  const rewritten = rewriteUuidText(found.uuid, segments, ctx);
  if (rewritten === found.uuid) return null;
  const { token, prefix } = found;
  return `${config.slice(0, token.index)}${prefix}${rewritten}${config.slice(token.index + token[0].length)}`;
}

/**
 * @typedef {object} RewriteResult
 * @property {unknown} value the rewritten clone
 * @property {object[]} references every reported reference, ordered by path then UUID
 * @property {object[]} blockers the `unresolved` references
 * @property {object[]} warnings the `sourceWorldOnly` references and each dropped history or provenance value
 * @property {Array<{id: string, type: string}>} externalPackages sorted by id; history values kept as external count
 * @property {string[]} packagedItemUuids sorted canonical Item UUIDs of packaged references
 * @property {string[]} aliasPackagedItemUuids sorted canonical Item UUIDs of packaged aliases (informational)
 */
function summarize(value, references) {
  const sorted = references.toSorted(
    (a, b) => compareCodePoints(a.path, b.path) || compareCodePoints(a.uuid, b.uuid)
  );
  const severity = (entry) =>
    entry.outcome === undefined ? SEVERITY[entry.cls] : entry.outcome === 'dropped' && 'warning';
  const withSeverity = sorted.map((entry) => ({ ...entry, severity: severity(entry) || null }));
  const packages = new Map();
  for (const entry of withSeverity) {
    const declares =
      entry.cls === 'external' || (entry.cls === 'history' && entry.outcome === 'kept');
    if (declares) packages.set(entry.packageName, entry.packageType);
  }
  const canonicals = (matches) =>
    [...new Set(withSeverity.filter(matches).map((entry) => entry.canonical))].sort(
      compareCodePoints
    );
  return {
    value,
    references: withSeverity,
    blockers: withSeverity.filter((entry) => entry.severity === 'blocker'),
    warnings: withSeverity.filter((entry) => entry.severity === 'warning'),
    externalPackages: [...packages]
      .map(([id, type]) => ({ id, type }))
      .sort((a, b) => compareCodePoints(a.id, b.id)),
    packagedItemUuids: canonicals((entry) => entry.cls === 'packaged' && entry.canonical),
    aliasPackagedItemUuids: canonicals(
      (entry) => entry.cls === 'history' && entry.underlying === 'packaged'
    ),
  };
}
