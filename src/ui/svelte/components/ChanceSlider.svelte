<script>
  let {
    value = 0,
    min = 0,
    max = 100,
    step = 1,
    numberLabel = 'Percentage',
    rangeLabel = 'Percentage',
    unit = '%',
    resolveColor = () => 'var(--fab-accent)',
    trackGradient = '',
    controlClass = '',
    stopPropagation = false,
    numberInputProps = {},
    rangeInputProps = {},
    onChange = () => {},
    // A shift either side of zero: the fill runs from the track's zero to the value, a tick marks
    // that zero, and a value above it reads with a leading +.
    signed = false,
    // `(value) => string`, localized: what the range announces, and the number's description.
    valueText = null,
  } = $props();

  const uid = $props.id();
  const valueTextId = `${uid}-value-text`;

  function normalize(candidate) {
    const numeric = Number(candidate);
    const lower = Number.isFinite(Number(min)) ? Number(min) : 0;
    const upper = Number.isFinite(Number(max)) ? Number(max) : 100;
    const increment = Number.isFinite(Number(step)) && Number(step) > 0 ? Number(step) : 1;
    if (!Number.isFinite(numeric)) return lower;
    const stepped = lower + Math.round((numeric - lower) / increment) * increment;
    return Math.min(upper, Math.max(lower, stepped));
  }

  let localValue = $state(0);
  let lastExternalValue = $state();
  const currentColor = $derived(resolveColor(localValue));
  const continuousTrackGradient = $derived(String(trackGradient || '').trim());
  const continuousTrackStyle = $derived(
    continuousTrackGradient
      ? ` --fab-chance-slider-track-gradient: ${continuousTrackGradient};`
      : ''
  );
  const positionOf = (candidate) =>
    Number(max) === Number(min)
      ? 0
      : ((candidate - Number(min)) / (Number(max) - Number(min))) * 100;
  const percentage = $derived(positionOf(localValue));
  const zero = $derived(positionOf(Math.min(Number(max), Math.max(Number(min), 0))));
  const fillStyle = $derived(
    signed
      ? `--fab-drop-rate-value: ${Math.abs(percentage - zero)}%; --fab-drop-rate-start: ${Math.min(percentage, zero)}%; --fab-drop-rate-zero: ${zero}%;`
      : `--fab-drop-rate-value: ${percentage}%;`
  );
  const spoken = $derived(typeof valueText === 'function' ? String(valueText(localValue)) : '');

  $effect(() => {
    if (value === lastExternalValue) return;
    localValue = normalize(value);
    lastExternalValue = value;
  });

  function stop(event) {
    if (stopPropagation) event.stopPropagation();
  }

  function commit(candidate) {
    const next = normalize(candidate);
    localValue = next;
    onChange(next);
    return next;
  }

  function handleNumberInput(event) {
    stop(event);
    if (event.currentTarget.value === '') return;
    event.currentTarget.value = String(commit(event.currentTarget.valueAsNumber));
  }

  function handleNumberBlur(event) {
    if (event.currentTarget.value === '') {
      event.currentTarget.value = String(localValue);
      return;
    }
    event.currentTarget.value = String(commit(event.currentTarget.valueAsNumber));
  }

  function handleNumberKeydown(event) {
    stop(event);
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const direction = event.key === 'ArrowUp' ? 1 : -1;
    const inputValue = event.currentTarget.valueAsNumber;
    const current = Number.isFinite(inputValue) ? inputValue : localValue;
    event.currentTarget.value = String(commit(current + direction * Number(step)));
  }

  function handleRangeInput(event) {
    stop(event);
    commit(event.currentTarget.valueAsNumber);
  }
</script>

<!-- THE FAMILY ROOT, WRITTEN INLINE: this component composes no class array, so its namespace
     root is the FIRST token of this element's own attribute, as `Pagination.svelte` writes its.
     Every rule the family owns is rooted at that class — this element as a COMPOUND, everything
     else as a descendant chain beneath it — so a hand-built fixture copying this tree has to copy
     the root as well, or it measures an unstyled default while reporting on this primitive by
     name. The root also carries the family's font FLOOR for the two `<input>`s below, declared
     beside the other families' floors near the top of the sheet rather than in this family's own
     block. -->
<span class="fabricate-slider manager-chance-slider manager-drop-rate-value" data-chance-slider>
  <span class="manager-chance-slider-number manager-drop-rate-percent">
    {#if signed && localValue > 0}<span
        class="manager-chance-slider-sign"
        data-chance-slider-sign
        aria-hidden="true">+</span
      >{/if}
    <input
      {...numberInputProps}
      type="number"
      {min}
      {max}
      {step}
      value={localValue}
      aria-label={numberLabel}
      aria-describedby={spoken ? valueTextId : undefined}
      oninput={handleNumberInput}
      onblur={handleNumberBlur}
      onclick={stop}
      onkeydown={handleNumberKeydown}
    />
    {#if unit}<span aria-hidden="true">{unit}</span>{/if}
    {#if spoken}<span class="visually-hidden" id={valueTextId}>{spoken}</span>{/if}
  </span>
  <span
    class={`manager-chance-slider-control manager-drop-rate-control ${controlClass}${continuousTrackGradient ? ' has-continuous-gradient' : ''}`}
    style={`${fillStyle} --fab-drop-rate-color: ${currentColor};${continuousTrackStyle}`}
    data-chance-slider-signed={signed ? '' : undefined}
  >
    <span class="manager-drop-rate-track" aria-hidden="true">
      <span class="manager-drop-rate-fill"></span>
      {#if signed}<span class="manager-chance-slider-zero" data-chance-slider-zero></span>{/if}
    </span>
    <input
      {...rangeInputProps}
      type="range"
      {min}
      {max}
      {step}
      value={localValue}
      aria-label={rangeLabel}
      aria-valuetext={spoken || undefined}
      oninput={handleRangeInput}
      onclick={stop}
      onkeydown={stop}
    />
  </span>
</span>
