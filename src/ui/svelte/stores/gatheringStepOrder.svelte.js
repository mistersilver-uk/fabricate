/**
 * A player's order of a Progressive gathering task's award steps: crafting's `createPlayerResultOrder`
 * under the `gathering` scope, fed the task row's `progressive` block, plus the order a start sends.
 */
import { createPlayerResultOrder } from './playerResultOrder.svelte.js';

/**
 * @param {object} deps
 * @param {() => ?object} deps.task thunk answering the selected task row.
 * @param {() => ?object} deps.services thunk answering the player services, whose order seams it uses.
 */
export function createGatheringStepOrder({ task, services }) {
  const order = createPlayerResultOrder({
    scope: 'gathering',
    subject: () => {
      const progressive = task?.()?.progressive ?? null;
      return {
        orderId: progressive?.orderId ?? null,
        stages: progressive?.steps,
        awardMode: progressive?.awardMode,
        allowReorder: progressive?.allowReorder === true,
      };
    },
    read: () => services?.()?.getProgressiveResultOrder?.(),
    write: (key, ids) => services?.()?.setProgressiveResultOrder?.(key, ids),
    revertMessage: () => services?.()?.progressiveOrderRevertMessage?.(),
  });

  const reorderable = () => task?.()?.progressive?.allowReorder === true && Boolean(order.key);

  /**
   * The order a start sends, read when Attempt is pressed: null for a task with no order to send,
   * else a thunk that lands the pending write and answers `{ resultOrder }`, the ids as the list
   * drew them at the press (never an empty list), or null when that write was refused, which the
   * list has already reverted and announced. As salvage does, ANY refused order write cancels the
   * start, even one that would not change what this task sends: the player retries deliberately
   * against an order they can see. The ids are read before any wait, so a selection that changes while
   * the write lands cannot change what the pressed task sends.
   *
   * @returns {?(() => Promise<?{resultOrder: string[]}>)}
   */
  function startOrder() {
    if (!reorderable()) return null;
    const resultOrder = order.orderedStages.map((step) => step.id);
    const sent = resultOrder.length > 0 ? { resultOrder } : {};
    return async () => ((await order.flush()).ok === false ? null : sent);
  }

  return {
    get steps() {
      return order.orderedStages;
    },
    get announcement() {
      return order.announcement;
    },
    get reorderable() {
      return reorderable();
    },
    /** Whether the drawn order differs from the GM's, so "Use GM's order" has work to do. */
    get isCustom() {
      return order.isCustom;
    },
    seed: order.seed,
    reorder: order.reorder,
    reset: order.reset,
    flush: order.flush,
    startOrder,
  };
}
