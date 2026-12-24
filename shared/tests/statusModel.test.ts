import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SCENARIO_ID, PROCESSING_STEPS, SCENARIO_ORDER, STATUS_GUIDE_EXAMPLES,
  canTransitionPayment, canTransitionProcessing, getBuyerAction, getOrderForStatuses,
  getScenarioOrder, validateAxisCombination,
} from '../src/index.js';

describe('Сценарии', () => {
  it('сохраняет порядок шести этапов и исходный сценарий', () => {
    expect(DEFAULT_SCENARIO_ID).toBe('partial_unpaid');
    expect(PROCESSING_STEPS.map(step => step.id)).toEqual([
      'received', 'matching', 'partial_offer', 'ready', 'fulfillment', 'completed',
    ]);
    expect(new Set(SCENARIO_ORDER).size).toBe(7);
  });

  it.each(SCENARIO_ORDER)('%s — совместимые оси и последовательная история', id => {
    const order = getScenarioOrder(id);
    expect(validateAxisCombination(order.processingStatus, order.paymentStatus)).toBe(true);
    const times = order.events.map(event => Date.parse(event.at));
    expect(times.length).toBeGreaterThanOrEqual(3);
    expect(times.length).toBeLessThanOrEqual(5);
    expect(times.every((t, i) => Number.isFinite(t) && (!i || t > times[i - 1]!))).toBe(true);
    expect(order.invoice.available).toBe(order.paymentStatus !== 'not_invoiced');
  });

  it('изолирует изменения вложенных полей от исходной заявки и других вызовов', () => {
    const first = getScenarioOrder();
    first.payer.name = 'Другой плательщик';
    first.items[0]!.quantity = 99;
    first.events.length = 0;
    const second = getScenarioOrder();
    expect(second.payer.name).toBe('ООО Учебный покупатель');
    expect(second.items[0]!.quantity).toBe(8);
    expect(second.events.length).toBeGreaterThan(0);
  });

  it('требует оплаты готового предложения и объясняет, когда можно подождать', () => {
    expect(getBuyerAction(getScenarioOrder('ready_unpaid')).required).toBe(true);
    for (const id of ['received_not_invoiced', 'matching_in_progress', 'completed_paid'] as const) {
      expect(getBuyerAction(getScenarioOrder(id)).required).toBe(false);
    }
    const completed = getScenarioOrder('completed_paid');
    expect(completed.paidAmountKopecks).toBe(13758600);
    expect(completed.documents.map(doc => doc.kind)).toEqual(['invoice', 'closing']);
    expect(completed.documents.every(doc => doc.archived)).toBe(true);
  });
});

describe('Независимые статусы', () => {
  it('разрешает частичную оплату во время подбора', () => {
    expect(validateAxisCombination('partial_offer', 'partially_paid')).toBe(true);
    const order = getScenarioOrder('partial_partially_paid');
    expect(order.paidAmountKopecks).toBe(13178600);
    expect(order.items[9]!.status).toBe('pending');
    expect(getBuyerAction(order).nextStep).toContain('доплату');
  });

  it('разрешает отгрузку с отсрочкой и все примеры для справки', () => {
    expect(validateAxisCombination('fulfillment', 'unpaid')).toBe(true);
    expect(getBuyerAction(getOrderForStatuses('fulfillment', 'unpaid')).description).toContain('отсрочкой');
    for (const example of STATUS_GUIDE_EXAMPLES) {
      expect(validateAxisCombination(example.processingStatus, example.paymentStatus)).toBe(true);
    }
  });

  it('отклоняет несовместимые статусы и запрещённые переходы', () => {
    expect(validateAxisCombination('completed', 'not_invoiced')).toBe(false);
    expect(validateAxisCombination('received', 'paid')).toBe(false);
    expect(canTransitionProcessing('received', 'completed')).toBe(false);
    expect(canTransitionProcessing('ready', 'matching')).toBe(false);
    expect(canTransitionPayment('paid', 'unpaid')).toBe(false);
    expect(canTransitionPayment('not_invoiced', 'paid')).toBe(false);
    expect(canTransitionProcessing('partial_offer', 'ready')).toBe(true);
    expect(canTransitionPayment('unpaid', 'partially_paid')).toBe(true);
  });
});
