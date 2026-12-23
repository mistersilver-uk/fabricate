// The manager's one colour vocabulary: the ten offered `--fab-tag-*` palette keys in
// render order, with their localization keys and English fallbacks. The labels are all a screen reader
// gets from a colour cell (`aria-label` and `title`), so they live under a SHARED namespace —
// `TintPicker` also draws the biome and character-modifier pickers, so the keys cannot sit
// under `Essence.*`. Import-free, and `localize` is the caller's: every mount harness compiling
// a colour component must copy this module verbatim, dependencies and all.
export const MANAGER_COLOR_TOKENS = Object.freeze([
  Object.freeze({ token: 'sage', label: 'Sage' }),
  Object.freeze({ token: 'mist', label: 'Mist' }),
  Object.freeze({ token: 'lavender', label: 'Lavender' }),
  Object.freeze({ token: 'rose', label: 'Rose' }),
  Object.freeze({ token: 'peach', label: 'Peach' }),
  Object.freeze({ token: 'butter', label: 'Butter' }),
  Object.freeze({ token: 'aqua', label: 'Aqua' }),
  Object.freeze({ token: 'mauve', label: 'Mauve' }),
  Object.freeze({ token: 'verdant', label: 'Verdant' }),
  Object.freeze({ token: 'azure', label: 'Azure' }),
]);

export const MANAGER_COLOR_TOKEN_KEYS = Object.freeze(
  MANAGER_COLOR_TOKENS.map((preset) => preset.token)
);

export const MANAGER_COLOR_TOKEN_KEY_PREFIX = 'FABRICATE.Admin.Manager.Colour.Token.';

// Both `--fab-tag-rose` and `rose` are in the wild, so accepting one spelling would silently mark
// nothing selected. Anything else folds onto `sage`, which is why `unset` is a separate flag.
export function normalizeManagerColorToken(value) {
  const token = String(value || '').replace(/^--fab-tag-/, '');
  return MANAGER_COLOR_TOKEN_KEYS.includes(token) ? token : 'sage';
}

// A caller's subset of the palette: an array's offered keys in its order, once each, exactly as
// written; anything else, or an array naming none of them, offers all ten.
export function offeredTintKeys(tints) {
  const offered = Array.isArray(tints)
    ? [...new Set(tints)].filter((token) => MANAGER_COLOR_TOKEN_KEYS.includes(token))
    : [];
  return offered.length > 0 ? offered : [...MANAGER_COLOR_TOKEN_KEYS];
}

// Interpolating the key is safe ONLY here: this module is the single producer over a frozen key set
// that `tests/lang-keys-no-orphans.test.js` reads, and that gate treats a literal as a PREFIX.
export function managerColorTokenLabel(token, localize) {
  const key = normalizeManagerColorToken(token);
  const preset = MANAGER_COLOR_TOKENS.find((entry) => entry.token === key);
  const fullKey = `${MANAGER_COLOR_TOKEN_KEY_PREFIX}${key}`;
  const translated = typeof localize === 'function' ? localize(fullKey) : '';
  return translated && translated !== fullKey ? translated : preset.label;
}

// A free hex is admitted only as `#RRGGBB`, uppercased, so a partial entry paints the preset.
export function validCustomHex(value) {
  const hex = String(value || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toUpperCase() : '';
}

/** The `--manager-color-swatch` declaration both tint components paint a swatch from. */
export function tintSwatchStyle(token, hex) {
  const custom = validCustomHex(hex);
  return `--manager-color-swatch: ${custom || `var(--fab-tag-${normalizeManagerColorToken(token)})`}`;
}

/**
 * The tint panel's list metrics, read from the window holding it: the rows for the whole-row floor,
 * the list's ring-reach padding, and the panel's natural height as the least it opens into.
 */
export function measureTintPanel({ popover, list }) {
  const tile = list?.querySelector('[role="option"]');
  const rowHeight = tile?.getBoundingClientRect().height ?? 0;
  if (!popover || !rowHeight) return {};
  const styles = (list.ownerDocument.defaultView ?? globalThis).getComputedStyle(list);
  const rowGap = Number.parseFloat(styles.rowGap) || 0;
  const chromeHeight = popover.offsetHeight - list.offsetHeight;
  return {
    rowPitch: rowHeight + rowGap,
    rowGap,
    chromeHeight,
    listExtra: Number.parseFloat(styles.paddingTop) + Number.parseFloat(styles.paddingBottom) || 0,
    minUsableHeight: chromeHeight + list.scrollHeight,
  };
}
