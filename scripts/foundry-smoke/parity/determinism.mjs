/**
 * The parity capture's sources of repeatability: a fixed seed, per-row seeds, a seeded uniform
 * generator, and Foundry-shaped document ids derived from a key. `installSeededDice`, `pinRunIds`
 * and `releaseRunIds` are `page.evaluate` bodies and `parityId` is self-contained, so each runs
 * from its source text alone; `PIN_RUN_IDS` hands `parityId` to `pinRunIds` as its mint. Seeded
 * document names are unique per type, so a name sort has no ties; nothing the capture records
 * may sort or render by `_stats.createdTime`, which differs between runs.
 */

/** The seed every per-row seed derives from. */
export const PARITY_SEED = 'fabricate-parity-capture';

/** 32-bit FNV-1a of `PARITY_SEED` and `id`: a row's draws never depend on another row's. */
export function rowSeed(id) {
  let hash = 0x81_1c_9d_c5;
  for (const char of `${PARITY_SEED}\u{0}${id}`) {
    hash = Math.imul(hash ^ char.codePointAt(0), 0x01_00_01_93) >>> 0;
  }
  return hash;
}

/** mulberry32 over `seed`: a generator of values in [0, 1), the same sequence for the same seed. */
export function seededUniform(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * A 16-character `[A-Za-z0-9]` Foundry document id for `key` of `kind`: two FNV-1a lanes, each
 * stepped by mulberry32, give eight characters apiece. Self-contained, so it also runs in a page.
 */
export function parityId(kind, key) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const text = `${kind}\u{0}${key}`;
  let id = '';
  for (const offset of [0x81_1c_9d_c5, 0x05_0c_5d_1f]) {
    let state = offset;
    for (const char of text) state = Math.imul(state ^ char.codePointAt(0), 0x01_00_01_93) >>> 0;
    for (let index = 0; index < 8; index += 1) {
      state = (state + 0x6d_2b_79_f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), state | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      id += alphabet[((t ^ (t >>> 14)) >>> 0) % alphabet.length];
    }
  }
  return id;
}

/**
 * In-page: draw every roll from `seededUniform(seed)`. `CONFIG.Dice.parityOriginal` is the same
 * generator, so a pinned-fraction block restores to it. Every `foundry.dice.MersenneTwister` seeds
 * from `seed` whatever its caller passes, through its prototype `seed`, as the namespace is
 * read-only. Answers whether two differently seeded Twisters were seen drawing alike.
 */
export function installSeededDice({ seed }) {
  let state = seed >>> 0;
  const uniform = () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
  CONFIG.Dice.randomUniform = uniform;
  CONFIG.Dice.parityOriginal = uniform;
  const Twister = globalThis.foundry?.dice?.MersenneTwister;
  if (typeof Twister?.prototype?.seed !== 'function') return { twister: false };
  CONFIG.Dice.parityTwisterSeed ??= Twister.prototype.seed;
  const coreSeed = CONFIG.Dice.parityTwisterSeed;
  const pinned = seed >>> 0;
  Twister.prototype.seed = function () {
    return coreSeed.call(this, pinned);
  };
  return { twister: new Twister(1).random() === new Twister(2).random() };
}

/** Seed `page`'s dice and Twister from `rowSeed(key)`; throws when the page cannot be seeded. */
export async function seedDice(page, key) {
  const seeded = await page
    .evaluate(installSeededDice, { seed: rowSeed(key) })
    .catch((error) => ({ error: error.message }));
  if (seeded?.twister !== true) {
    const why = seeded?.error ?? 'its Mersenne Twister ignores the pinned seed';
    throw new Error(`${key}: the dice are not seeded on this page (${why})`);
  }
}

/**
 * In-page: the crafting run manager mints its ids as `mint('run', n)` over a counter that carries
 * across pins, so no id repeats; the source it replaced is kept for `releaseRunIds`.
 */
export function pinRunIds(mint) {
  const manager = game.fabricate.getCraftingRunManager();
  const pin = (manager.parityRunIds ??= { next: 0, original: null });
  if (pin.original === null) pin.original = manager.randomID;
  manager.randomID = () => {
    pin.next += 1;
    return mint('run', pin.next);
  };
}

/** In-page: give the crafting run manager back the id source `pinRunIds` replaced. */
export function releaseRunIds() {
  const manager = game.fabricate.getCraftingRunManager();
  const pin = manager.parityRunIds;
  if (!pin || pin.original === null) return;
  manager.randomID = pin.original;
  pin.original = null;
}

/** The `page.evaluate` expression that runs `pinRunIds` with `parityId` as its mint. */
export const PIN_RUN_IDS = `(${pinRunIds})(${parityId})`;
