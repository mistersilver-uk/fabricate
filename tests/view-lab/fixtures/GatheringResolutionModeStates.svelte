<!--
  A View Lab specimen, not a Fabricate surface: the shipped `GatheringResolutionModeSection`,
  which no screen hosts yet, in the state the `modeState` query names. `tests/view-lab/mount.js`
  mounts it for `?specimen=gathering-resolution-mode` only; a press stages, Keep clears, and Save
  is refused.
-->
<script>
  import GatheringResolutionModeSection from '../../../src/ui/svelte/apps/manager/gathering-settings/GatheringResolutionModeSection.svelte';

  const LONG = 'Pan for River Gold in the Shallows below the Old Mill Weir at Dawn';
  const NAMED = ['Hunt a Balehound', 'Fell a Tree', 'Snare Game', LONG, 'Tap Resin', 'Net Eels'];
  const MANY = [...NAMED, 'Dig for Truffles', 'Harvest Saltgrass', 'Pick Sage', 'Cut Reeds'];
  // 12 tasks: 10 need results, 1 is ready, and the switched-off one is the twelfth.
  const TO_ROUTED = {
    taskCount: 12,
    unusedCount: 12,
    needsResults: MANY,
    ready: ['Forage Herbs'],
    runCount: 2,
    switchedOff: ['Read the Stars'],
  };
  const TO_SIMPLE = { taskCount: 4, unusedCount: 4, needsResults: NAMED.slice(0, 3), runCount: 1 };
  const CHECK_OFF = { taskCount: 6, needsResults: NAMED, checkEnabled: false };

  /** Each state as the saved mode, the staged mode and the change data. */
  const STATES = {
    'd100-current': ['d100', null, {}],
    'simple-current': ['simple', null, {}],
    'to-routed': ['d100', 'routed', TO_ROUTED],
    'to-simple': ['d100', 'simple', { ...TO_SIMPLE, ready: ['Forage Herbs'] }],
    'check-off': ['routed', 'progressive', CHECK_OFF],
  };

  const key = new URLSearchParams(globalThis.location.search).get('modeState');
  const [savedMode, stagedMode, change] = STATES[key] ?? STATES['d100-current'];
  let staged = $state(stagedMode);
</script>

<div class="lab-gathering-mode" data-lab-gathering-mode={key}>
  <GatheringResolutionModeSection
    systemName="Mythwright Wilds"
    {savedMode}
    stagedMode={staged}
    {change}
    onStage={(mode) => (staged = mode)}
    onKeep={() => (staged = null)}
    onSave={async () => false}
  />
</div>

<style>
  .lab-gathering-mode {
    padding: var(--fab-space-5);
  }
</style>
