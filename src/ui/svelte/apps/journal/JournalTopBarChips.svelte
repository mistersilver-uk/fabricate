<!-- Svelte 5 runes mode -->
<!--
  The Journal tab's top-bar readouts: one sessions chip per enabled iterative-mode crafting system
  that counts the character's sessions, then the world clock, each a `WorldClockChip`. Both read
  the journal's world time, so a tick recomputes them with no actor write.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `services` | the player app's services | `null` | `journal.worldTime`, `journal.listing.sessionSupplies` and `getWorldTimeComponents` |

  Invariants:
  - Each sessions chip is a polite status, so a changed count or wait is announced; the clock is not.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import WorldClockChip from '../../components/WorldClockChip.svelte';
  import { worldClockLabel } from '../../../presenters/worldTimeLabel.js';
  import { sessionChips } from '../../../presenters/iterative/iterativeSupply.js';

  let { services = null } = $props();

  const now = $derived(Number(services?.journal?.worldTime ?? 0));
  const clock = $derived(
    worldClockLabel(services?.getWorldTimeComponents?.(now) ?? null, { localize })
  );
  const sessions = $derived(
    sessionChips(services?.journal?.listing?.sessionSupplies, now, localize)
  );
</script>

{#if clock || sessions.length > 0}
  <div class="fabricate-app-journal-clock">
    {#each sessions as chip (chip.systemId)}
      <span
        class="fabricate-app-journal-sessions"
        data-iterative-supply={chip.systemId}
        data-iterative-supply-tone={chip.tone}
        data-iterative-supply-bank={chip.bank ?? undefined}
        data-iterative-supply-next={chip.value ? '' : undefined}
        data-iterative-supply-named={chip.named ? '' : undefined}
      >
        <WorldClockChip
          icon="fas fa-hourglass-half"
          tone={chip.tone}
          label={chip.label}
          value={chip.value}
        />
        <!-- The count is announced as it changes; the "Next in" reading is not, as world time passes. -->
        <span class="visually-hidden" role="status">{chip.label}</span>
      </span>
    {/each}
    {#if clock}
      <WorldClockChip label={localize('FABRICATE.App.Journal.WorldClock.Label')} value={clock} />
    {/if}
  </div>
{/if}

<style>
  .fabricate-app-journal-clock {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--fab-space-2);
    min-width: 0;
    margin-right: var(--fab-space-4);
  }

  .fabricate-app-journal-sessions {
    display: flex;
    min-width: 0;
  }
</style>
