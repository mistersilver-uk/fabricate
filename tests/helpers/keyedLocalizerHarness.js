import { installKeyedI18n } from './localizedCopy.js';

/**
 * Keyed copy and the app root's localizer over a mounted-component harness.
 *
 * `createKeyedHarness(harness)` returns `{ setup, teardown, mount }`:
 * - `setup()` runs `harness.setup()`, then installs keyed copy (`installKeyedI18n({ fillSlots: true })`)
 *   so it survives the harness replacing `game.i18n`.
 * - `teardown()` restores `game.i18n`, then runs `harness.teardown()`.
 * - `mount(props)` mounts with the `APP_LOCALIZER` context, built by `mountWithLocalizer` from the
 *   harness tree's own module instance (the one the compiled primitives read). The localizer is
 *   `game.i18n.localize`, resolved at call time.
 */
export function createKeyedHarness(harness) {
  let restore;
  return {
    async setup() {
      await harness.setup();
      restore = installKeyedI18n({ fillSlots: true });
    },
    teardown() {
      restore?.();
      restore = undefined;
      harness.teardown();
    },
    async mount(props) {
      const { mountWithLocalizer } = await harness.loadRawModule(
        'src/ui/svelte/util/appLocalizer.js'
      );
      // `mountWithLocalizer` wraps a (component, options) mount; the harness mounts (props, options).
      const mount = mountWithLocalizer(
        (mountProps, options) => harness.mount(mountProps, options),
        (key) => game.i18n.localize(key)
      );
      return mount(props, {});
    },
  };
}
