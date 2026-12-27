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
   * What a start adds: `{}` for a task with no order to send, `{ resultOrder }` with the ids as the
   * list draws them once the pending write is flushed, or null when that write was refused, which
   * the list has already reverted and announced.
   *
   * @returns {Promise<?{resultOrder?: string[]}>}
   */
  async function startOrder() {
    if (!reorderable()) return {};
    const flushed = await order.flush();
    if (flushed.ok === false) return null;
    return { resultOrder: order.orderedStages.map((step) => step.id) };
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
    seed: order.seed,
    reorder: order.reorder,
    flush: order.flush,
    startOrder,
  };
}
