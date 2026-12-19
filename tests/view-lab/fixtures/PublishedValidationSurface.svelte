<!--
  A View Lab specimen, not a Fabricate surface. It mounts one `EditorValidationSurface` through the
  page-session seam `game.fabricate.api.ui` binds, as a companion does, with its own heading, verdict,
  counts and verbs, and the pills' words left to Fabricate's English.
  `tests/view-lab/mount.js` mounts it for `?specimen=published-validation-surface` only.

  The ground is a 560px column on `--fab-bg-1` holding one 540px target: the companion's Reagent
  checks heading and intro over a blocked verdict and its three tiles, then an Inputs group whose
  blocking row is drawn above its passing row, and an Outputs group whose warning row carries the
  companion's own verb. A case addresses the ground by `data-lab-validation-ground` and the target by
  `data-lab-validation-surface`.
-->
<script>
  import { publishedComponentSeam } from '../../../src/ui/publishedComponentSeam.js';

  const PROPS = Object.freeze({
    title: 'Reagent checks',
    intro: 'What this reagent sheet needs before a crafter can brew from it.',
    summary: {
      status: 'block',
      title: 'Not ready to brew',
      sub: 'One input has no source, and one output has no use.',
    },
    counts: { passing: 1, warnings: 1, blocking: 1 },
    countLabels: { passing: 'Ready', warnings: 'Notes', blocking: 'Blockers' },
    verbLabels: { view: 'Open' },
    groups: [
      {
        id: 'inputs',
        icon: 'fas fa-flask',
        label: 'Inputs',
        rows: [
          { status: 'pass', subject: 'Every input names a reagent' },
          {
            status: 'block',
            subject: 'Iron filings have no source',
            text: 'No region gathers them and no recipe makes them.',
            target: 'inputs',
            address: 'iron',
          },
        ],
      },
      {
        id: 'outputs',
        icon: 'fas fa-box-open',
        label: 'Outputs',
        rows: [
          {
            status: 'warn',
            subject: 'Slag has no use',
            text: 'Nothing consumes it, so it only fills a pack.',
            target: 'outputs',
            viewLabel: 'Fix',
          },
        ],
      },
    ],
  });

  let target = $state(null);

  $effect(() => {
    if (!target) return undefined;
    const { mount } = publishedComponentSeam.publicApi;
    const handle = mount('EditorValidationSurface', {
      target,
      props: { ...PROPS, onSelectIssue: () => {} },
    });
    return () => handle.destroy();
  });
</script>

<div class="published-validation-ground" data-lab-validation-ground>
  <div class="published-validation-target" data-lab-validation-surface bind:this={target}></div>
</div>

<style>
  .published-validation-ground {
    box-sizing: border-box;
    width: 560px;
    padding: var(--fab-space-2);
    background: var(--fab-bg-1);
  }

  .published-validation-target {
    width: 540px;
  }
</style>
