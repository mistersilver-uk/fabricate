<!-- Run actions use caller-owned eligibility and a deliberate two-step cancellation. `primary: null`
     draws no primary, `pause: null` draws neither pause nor resume whatever the run's pause state,
     keeping `begin` and `completion`, and `cancel: null` draws neither the cancel nor its armed
     decision; `tests/components/run-primitives-mounted.test.js`. -->
<script>
  import SegmentedControl from './SegmentedControl.svelte';
  import IconButton from './IconButton.svelte';
  import Button from './Button.svelte';
  import Kicker from './Kicker.svelte';

  let {
    run = {},
    runLabel = '',
    primary,
    begin = null,
    pause = {},
    resume = {},
    cancel = {},
    completion = false,
    onPrimary = () => {},
    onBegin = () => {},
    onPause = () => {},
    onResume = () => {},
    onCancel = () => {},
    armed = $bindable(false),
  } = $props();

  let armedRunId = $state('');

  $effect(() => {
    const nextRunId = run?.id ?? '';
    if (armedRunId && armedRunId !== nextRunId) armed = false;
    armedRunId = nextRunId;
  });

  const decided = $derived(armed && cancel !== null);
  $effect(() => {
    if (cancel === null) armed = false;
  });
  const paused = $derived(pause !== null && (run?.paused === true || Boolean(run?.pauseState)));
  const busy = $derived(primary?.busy === true || run?.busy === true);
  const primaryEnabled = $derived(primary?.enabled === true);
  const primaryLabel = $derived(busy ? primary?.busyLabel || primary?.label : primary?.label);
  const pauseEnabled = $derived(pause?.enabled !== false && !busy);
  const beginEnabled = $derived(begin?.enabled === true);

  function confirmCancel() {
    onCancel();
    armed = false;
  }

  // Arming replaces the control row, so without a focus move a keyboard user would be dropped
  // onto `<body>` and a screen reader told nothing. Focus lands on the non-destructive default
  // and the pair announces itself as a group; `Escape` disarms, as it does for any confirmation.
  // The handler is on the two buttons rather than on the group: focus is always on one of them while
  // the confirmation is up, and a keydown listener on a non-interactive div is an a11y defect.
  let keepControl = $state(null);
  $effect(() => {
    if (decided) keepControl?.focus?.();
  });
  function disarmOnEscape(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    armed = false;
  }
</script>

<div class="fab-run-action-bar" data-run-action-bar aria-busy={busy || undefined}>
  {#if decided}
    <div
      class="fab-run-cancel-decision"
      data-run-cancel-decision
      role="group"
      aria-label={cancel?.confirmLabel}
    >
      <Button
        icon={cancel?.icon || 'fas fa-ban'}
        role="danger"
        class="fab-run-action-control"
        data-run-action="cancel-confirm"
        onkeydown={disarmOnEscape}
        onclick={confirmCancel}
      >
        {cancel?.confirmLabel}
      </Button>
      <Button
        class="fab-run-action-control"
        data-run-action="cancel-keep"
        bind:element={keepControl}
        onkeydown={disarmOnEscape}
        onclick={() => (armed = false)}>{cancel?.keepLabel}</Button
      >
    </div>
    <!-- Same shape as the begin side: the prompt is a sibling of the decision, rendered after
         it, because inside the decision the sentence would wrap above the two buttons and
         leave them left-aligned under it. -->
    {#if cancel?.prompt}
      <p class="fab-run-cancel-prompt" data-run-cancel-prompt>{cancel.prompt}</p>
    {/if}
  {:else}
    {#if cancel !== null}
      <IconButton
        class="fab-run-action-control fab-run-action-cancel"
        ariaLabel={cancel?.ariaLabel || runLabel}
        icon={cancel?.icon || 'fas fa-ban'}
        disabled={busy || cancel?.disabled === true}
        data-run-action="cancel-arm"
        tooltip={cancel?.title || undefined}
        onclick={() => (armed = true)}
      />
    {/if}

    {#if paused}
      <Button
        icon={resume.icon || 'fas fa-play'}
        class="fab-run-action-control is-resume"
        data-run-action="resume"
        ariaLabel={resume.ariaLabel || undefined}
        title={resume.title || undefined}
        disabled={busy || resume.disabled === true}
        onclick={onResume}
      >
        {resume.label}
      </Button>
    {:else}
      {#if pause !== null}
        <Button
          icon={pause.icon || 'fas fa-pause'}
          class="fab-run-action-control"
          data-run-action="pause"
          ariaLabel={pause.ariaLabel || undefined}
          title={pause.reason || pause.title || undefined}
          disabled={!pauseEnabled}
          onclick={onPause}
        >
          {pause.label}
        </Button>
      {/if}

      {#if completion}
        <div class="fab-run-action-completion" data-run-completion>
          {#if completion.label}<Kicker as="span">{completion.label}</Kicker>{/if}
          <SegmentedControl
            options={completion.options ?? []}
            value={completion.value}
            onChange={completion.onChange}
            groupName={completion.groupName || `run-completion-${run?.id || 'run'}`}
            ariaLabel={completion.ariaLabel || runLabel}
            data-run-completion-switch
          />
        </div>
      {/if}

      {#if begin}
        <div class="fab-run-begin-decision" data-run-begin>
          <Button
            icon={begin.icon || 'fas fa-play'}
            role={beginEnabled ? 'primary' : 'neutral'}
            class="fab-run-action-control fab-run-action-primary"
            data-run-action="begin"
            {busy}
            title={beginEnabled ? begin.prompt : begin.reason || undefined}
            disabled={!beginEnabled}
            onclick={onBegin}
          >
            {busy ? begin.busyLabel || begin.label : begin.label}
          </Button>
        </div>
        <!-- The prompt is a sibling of the decision, not a child of it. Inside the decision it
             would wrap above the button and leave the controls bunched at the left; as its own
             full-width row it reads as a callout under a single line of controls, which is
             where an irreversible act should explain itself. -->
        {#if begin.prompt}
          <p class="fab-run-begin-prompt" data-run-begin-prompt>{begin.prompt}</p>
        {/if}
      {:else if primary !== null}
        <Button
          icon={primary?.icon || ''}
          role={primaryEnabled ? 'primary' : 'neutral'}
          class="fab-run-action-control fab-run-action-primary"
          data-run-action="primary"
          {busy}
          title={primaryEnabled ? primary?.title : primary?.reason || primary?.title || undefined}
          disabled={!primaryEnabled}
          onclick={onPrimary}
        >
          {primaryLabel}
        </Button>
      {/if}
    {/if}
  {/if}
</div>

<style>
  .fab-run-action-bar,
  .fab-run-begin-decision,
  .fab-run-cancel-decision {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
  }

  /* The controls cluster at the END of the line, so Cancel sits beside Pause, the completion switch
     and the begin or primary control rather than drifting off alone at the start of the row. */
  .fab-run-action-bar {
    min-width: 0;
    justify-content: flex-end;
  }

  :global(.fab-run-action-control) {
    height: 34px;
    min-height: 34px;
    border-radius: 9px;
    flex: 0 0 auto;
  }

  :global(.fab-run-action-cancel) {
    width: 34px;
  }

  :global(.fab-run-action-control.is-resume) {
    border-color: var(--fab-warning-border);
    background: var(--fab-warning-soft);
    color: var(--fab-warning-text);
  }

  :global(.fab-run-action-primary:not(:disabled)) {
    border-color: var(--fab-success-border);
    background: var(--fab-success);
    color: var(--fab-on-accent);
  }

  .fab-run-action-completion {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .fab-run-action-completion :global(.manager-segmented) {
    box-sizing: border-box;
    padding: var(--fab-space-1);
  }

  .fab-run-action-completion :global(.manager-segment) {
    box-sizing: border-box;
    min-height: 26px;
    padding-block: 0;
  }

  /* An irreversible control ends the single control line: the run's other controls read left to
     right and it is the end of that sentence. The bar's `justify-content: flex-end` places the whole
     line, so no control carries an auto margin: one on the begin decision alone pushed it away from
     Cancel, which stayed at the start of the row. */

  /* A callout UNDER the controls. It carries a long, localizable sentence, so it must never
     participate in sizing the control row — `flex-basis: 100%` puts it on its own line at every
     width, and a translation 1.4x longer cannot push the buttons around. */
  .fab-run-begin-prompt,
  .fab-run-cancel-prompt {
    box-sizing: border-box;
    flex: 1 1 100%;
    margin: 0;
    padding: var(--fab-space-2);
    border: 1px solid var(--fab-border);
    border-radius: 9px;
    background: var(--fab-bg-1);
    color: var(--fab-text-subtle);
    font-size: 10.5px;
  }
</style>
