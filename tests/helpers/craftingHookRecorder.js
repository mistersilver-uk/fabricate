/** A recording stand-in for Foundry's `Hooks`, and the crafting run payloads it received. */
import { CRAFTING_HOOKS } from '../../src/config/hooks.js';

/** `{ calls, callAll }`, where each `callAll` appends `{ name, payload }` to `calls`. */
export function recordingHooks() {
  const calls = [];
  const callAll = (name, payload) => {
    calls.push({ name, payload });
  };
  return { calls, callAll };
}

/** The `fabricate.crafting.runCompleted` payloads `hooks` received, in order. */
export const payloadsOf = (hooks) =>
  hooks.calls
    .filter((call) => call.name === CRAFTING_HOOKS.RUN_COMPLETED)
    .map((call) => call.payload);
