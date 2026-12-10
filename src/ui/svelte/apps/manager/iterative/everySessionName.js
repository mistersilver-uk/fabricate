/**
 * What the GM calls an every-session effect: its description when it has one, else its change in
 * words ("Decrement Heat by 1"), never the stored id. `counters` is `{ id, label }[]`.
 */
import { effectLine } from './iterativeEffectCopy.js';

export function everySessionName(entry, counters, text) {
  const description = String(entry?.description ?? '').trim();
  if (description) return description;
  const id = entry?.target?.counterId ?? '';
  const counterLabel = counters.find((counter) => counter.id === id)?.label || id;
  return effectLine(entry ?? {}, { counterLabel }, text);
}
