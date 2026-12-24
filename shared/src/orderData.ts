import { calculateOrderTotals, groupShippingEtas } from './calculations.js';
import { getBuyerAction, PAYMENT_META, PROCESSING_STEPS, validateAxisCombination } from './statusModel.js';
import type {
  BaseOrder, DemoScenarioId, Order, OrderDocument, OrderEvent, OrderItem, OrderResponse,
  OrderScenarioDefinition, OrderScenarioMeta, PaymentStatus, ProcessingStatus,
} from './types.js';

export const DEFAULT_SCENARIO_ID: DemoScenarioId = 'partial_unpaid';
export const TRAINING_SUPPLIER_NAME = 'ООО Учебный поставщик';

// Точная копия учебной заявки. Поля демонстрации добавляются только в сценариях.
export const BASE_ORDER: BaseOrder = {
  "number": "853933",
  "paymentStatus": "unpaid",
  "processedCount": 9,
  "totalCount": 10,
  "currency": "RUB",
  "totalKopecks": 13178600,
  "payer": {
    "name": "ООО Учебный покупатель",
    "inn": "0000000000",
    "kpp": "000000000",
    "address": "Учебный адрес, дом 0",
    "email": "buyer@example.com",
    "isFictional": true,
    "note": "Вымышленные учебные реквизиты. Не для реальных платежей."
  },
  "invoice": {
    "number": "DEMO-853933",
    "filename": "invoice-demo.pdf",
    "url": "/materials/invoice-demo.pdf",
    "isTraining": true,
    "note": "Учебный счёт. Не для реальных платежей."
  },
  "items": [
    {
      "id": 1,
      "clientName": "Труба НПВХ для наружной канализации SN4 Ду110, 3 м",
      "supplierName": "Труба ПВХ Sinikon DN110×3,2 SN4, 3000 мм",
      "supplierSku": "DEMO-001",
      "quantity": 8,
      "unit": "шт.",
      "unitPriceKopecks": 203800,
      "lineTotalKopecks": 1630400,
      "shippingEta": "2-3 рабочих дня после оплаты",
      "status": "matched"
    },
    {
      "id": 2,
      "clientName": "Труба НПВХ SN4 Ду110, 2 м",
      "supplierName": "Труба ПВХ для наружной канализации DN110 SN4, 2000 мм",
      "supplierSku": "DEMO-002",
      "quantity": 32,
      "unit": "шт.",
      "unitPriceKopecks": 90500,
      "lineTotalKopecks": 2896000,
      "shippingEta": "2-3 рабочих дня после оплаты",
      "status": "matched"
    },
    {
      "id": 3,
      "clientName": "Отвод DN110 45°",
      "supplierName": "Отвод ПВХ для наружной канализации DN110, 45°",
      "supplierSku": "DEMO-003",
      "quantity": 12,
      "unit": "шт.",
      "unitPriceKopecks": 41000,
      "lineTotalKopecks": 492000,
      "shippingEta": "2-3 рабочих дня после оплаты",
      "status": "matched"
    },
    {
      "id": 4,
      "clientName": "Отвод DN110 87°",
      "supplierName": "Отвод ПВХ для наружной канализации DN110, 87°",
      "supplierSku": "DEMO-004",
      "quantity": 10,
      "unit": "шт.",
      "unitPriceKopecks": 45500,
      "lineTotalKopecks": 455000,
      "shippingEta": "2-3 рабочих дня после оплаты",
      "status": "matched"
    },
    {
      "id": 5,
      "clientName": "Тройник DN110 45°",
      "supplierName": "Тройник ПВХ для наружной канализации DN110, 45°",
      "supplierSku": "DEMO-005",
      "quantity": 6,
      "unit": "шт.",
      "unitPriceKopecks": 98000,
      "lineTotalKopecks": 588000,
      "shippingEta": "2-3 рабочих дня после оплаты",
      "status": "matched"
    },
    {
      "id": 6,
      "clientName": "Муфта DN110",
      "supplierName": "Муфта ПВХ соединительная для наружной канализации DN110",
      "supplierSku": "DEMO-006",
      "quantity": 14,
      "unit": "шт.",
      "unitPriceKopecks": 26500,
      "lineTotalKopecks": 371000,
      "shippingEta": "2-3 рабочих дня после оплаты",
      "status": "matched"
    },
    {
      "id": 7,
      "clientName": "Заглушка DN110",
      "supplierName": "Заглушка ПВХ для наружной канализации DN110",
      "supplierSku": "DEMO-007",
      "quantity": 8,
      "unit": "шт.",
      "unitPriceKopecks": 19000,
      "lineTotalKopecks": 152000,
      "shippingEta": "2-3 рабочих дня после оплаты",
      "status": "matched"
    },
    {
      "id": 8,
      "clientName": "Труба DN160, 3 м",
      "supplierName": "Труба ПВХ для наружной канализации DN160 SN4, 3000 мм",
      "supplierSku": "DEMO-008",
      "quantity": 10,
      "unit": "шт.",
      "unitPriceKopecks": 487000,
      "lineTotalKopecks": 4870000,
      "shippingEta": "5-7 рабочих дней после оплаты",
      "status": "matched"
    },
    {
      "id": 9,
      "clientName": "Клапан обратный DN110",
      "supplierName": "Клапан обратный канализационный DN110",
      "supplierSku": "DEMO-009",
      "quantity": 2,
      "unit": "шт.",
      "unitPriceKopecks": 862100,
      "lineTotalKopecks": 1724200,
      "shippingEta": "5-7 рабочих дней после оплаты",
      "status": "matched"
    },
    {
      "id": 10,
      "clientName": "Тройник DN160/110 45°",
      "supplierName": null,
      "supplierSku": null,
      "quantity": 4,
      "unit": "шт.",
      "unitPriceKopecks": null,
      "lineTotalKopecks": null,
      "shippingEta": null,
      "status": "pending"
    }
  ],
  "processingNote": "Девять позиций подобраны, одна ожидает подбора. Статусы и их представление покупателю продумайте самостоятельно."
};

const simulatedTee: OrderItem = {
  id: 10,
  clientName: 'Тройник DN160/110 45°',
  supplierName: 'Тройник ПВХ редукционный для наружной канализации DN160/110, 45°',
  supplierSku: 'DEMO-010',
  quantity: 4,
  unit: 'шт.',
  unitPriceKopecks: 145000,
  lineTotalKopecks: 580000,
  shippingEta: '2-3 рабочих дня после оплаты',
  status: 'matched',
  isDemoSimulated: true,
};

function itemsForStage(stage: ProcessingStatus, payment: PaymentStatus): OrderItem[] {
  return BASE_ORDER.items.map(item => {
    if (stage === 'received' || (stage === 'matching' && item.id > 5)) {
      return {
        id: item.id, clientName: item.clientName, quantity: item.quantity, unit: item.unit,
        status: 'pending', supplierName: null, supplierSku: null,
        unitPriceKopecks: null, lineTotalKopecks: null, shippingEta: null,
        pendingReason: stage === 'received' ? 'Заявка на проверке' : 'Ищем товар у поставщика',
      };
    }
    const offer = item.id === 10 && stage !== 'partial_offer' ? simulatedTee : item;
    if (stage === 'fulfillment' && payment !== 'paid' && offer.shippingEta) {
      return { ...offer, shippingEta: offer.shippingEta.replace(' после оплаты', '') };
    }
    return { ...offer };
  });
}

function event(
  id: string, time: string, kind: OrderEvent['kind'], title: string, description: string,
): OrderEvent {
  return { id, at: `2026-12-${time}:00+03:00`, kind, title, description };
}

function history(stage: ProcessingStatus, payment: PaymentStatus): OrderEvent[] {
  const events = [
    event('received', '07T09:00', 'processing', 'Заявка принята', 'Зарегистрировали заявку №853933 на 10 позиций.'),
    event('checked', '07T09:05', 'processing', 'Список проверен', 'Прочитали все строки и сверили единицы измерения.'),
    event('assigned', '07T09:10', 'processing', 'Назначен менеджер', 'Передали заявку специалисту по подбору.'),
  ];
  if (stage === 'received') return events;

  if (stage === 'matching') {
    events.push(event('matching', '07T10:00', 'processing', 'Подобраны первые пять позиций',
      'Уточняем цены и сроки по остальным товарам.'));
    return events;
  }

  const partial = stage === 'partial_offer';
  events.push(partial
    ? event('partial', '07T11:30', 'processing', 'Подобрано девять позиций', 'Ждём ответ поставщика по тройнику DN160/110.')
    : event('ready', '08T10:30', 'processing', 'Подбор завершён', 'Подтверждены цены и сроки по всем десяти позициям.'));
  if (payment !== 'not_invoiced') {
    events.push(partial
      ? event('preliminary', '07T11:45', 'document', 'Выставлен предварительный счёт', 'В счёт вошли девять подобранных позиций.')
      : event('invoice', '08T10:45', 'document', 'Выставлен итоговый счёт', 'В счёт включены все товары заявки.'));
  }
  if (payment === 'partially_paid') {
    events.push(event('advance', partial ? '07T14:00' : '08T11:00', 'payment', 'Получена частичная оплата',
      'Зачислили платёж за первые девять позиций.'));
  } else if (payment === 'paid') {
    events.push(event('paid', '08T11:30', 'payment', 'Оплата получена', 'Все десять позиций оплачены.'));
  }
  if (stage === 'fulfillment' || stage === 'completed') {
    events.push(event('shipping', '08T12:00', 'processing', 'Заказ передан на склад',
      'Отгружаем двумя партиями со сроками 2–3 и 5–7 рабочих дней.'));
  }
  if (stage === 'completed') {
    events.push(event('closed', '17T16:00', 'document', 'Заявка закрыта',
      'Обе партии отгружены. Счёт и закрывающие документы в архиве.'));
  }
  return events.slice(-5);
}

function createOrder(
  processingStatus: ProcessingStatus, paymentStatus: PaymentStatus, scenarioId: DemoScenarioId | null,
): Order {
  const items = itemsForStage(processingStatus, paymentStatus);
  const totals = calculateOrderTotals(items);
  const invoice = {
    ...BASE_ORDER.invoice,
    available: paymentStatus !== 'not_invoiced',
    isPreliminary: totals.isPreliminary,
  };
  if (totals.isPreliminary && paymentStatus === 'partially_paid') {
    invoice.note = 'Учебный PDF составлен до поступления оплаты. Повторно платить не нужно.';
  } else if (!totals.isPreliminary) {
    invoice.note = 'Итоговый счёт смоделирован. Учебный PDF содержит только девять исходных позиций. Не для оплаты.';
  }
  const archived = processingStatus === 'completed';
  const documents: OrderDocument[] = [];
  if (invoice.available) {
    documents.push({
      id: invoice.number, kind: 'invoice', archived, filename: invoice.filename, url: invoice.url,
      title: (invoice.isPreliminary ? 'Предварительный счёт ' : 'Итоговый счёт ') + invoice.number,
    });
  }
  if (archived) {
    documents.push({ id: 'closing', kind: 'closing', title: 'Закрывающие документы', archived });
  }

  return {
    ...BASE_ORDER,
    payer: { ...BASE_ORDER.payer },
    items, invoice, documents, processingStatus, paymentStatus, scenarioId,
    processingNote: scenarioId === DEFAULT_SCENARIO_ID
      ? BASE_ORDER.processingNote
      : PROCESSING_STEPS.find(step => step.id === processingStatus)!.summary,
    processedCount: totals.matchedCount,
    totalCount: totals.totalCount,
    totalKopecks: totals.matchedTotalKopecks,
    paidAmountKopecks: paymentStatus === 'paid' ? totals.matchedTotalKopecks
      : paymentStatus === 'partially_paid' ? BASE_ORDER.totalKopecks : 0,
    events: history(processingStatus, paymentStatus),
  };
}

function scenario(
  id: DemoScenarioId, shortLabel: string, processingStatus: ProcessingStatus, paymentStatus: PaymentStatus,
): OrderScenarioDefinition {
  const order = createOrder(processingStatus, paymentStatus, id);
  const processingLabel = PROCESSING_STEPS.find(step => step.id === processingStatus)!.label;
  const paymentLabel = id === 'ready_unpaid' ? 'Ожидает оплаты' : PAYMENT_META[paymentStatus].label;
  return {
    id, shortLabel, label: `${processingLabel} · ${paymentLabel}`,
    processingStatus, paymentStatus, matchedCount: order.processedCount, totalCount: order.totalCount,
    matchedTotalKopecks: order.totalKopecks, isDefault: id === DEFAULT_SCENARIO_ID, order,
  };
}

export const SCENARIO_ORDER: readonly DemoScenarioId[] = [
  'received_not_invoiced', 'matching_in_progress', 'partial_unpaid', 'partial_partially_paid',
  'ready_unpaid', 'fulfillment_paid', 'completed_paid',
];

export const SCENARIOS: Record<DemoScenarioId, OrderScenarioDefinition> = {
  received_not_invoiced: scenario('received_not_invoiced', 'Принята', 'received', 'not_invoiced'),
  matching_in_progress: scenario('matching_in_progress', 'Идёт подбор', 'matching', 'not_invoiced'),
  partial_unpaid: scenario('partial_unpaid', 'Предварительный счёт', 'partial_offer', 'unpaid'),
  partial_partially_paid: scenario('partial_partially_paid', 'Частичная оплата', 'partial_offer', 'partially_paid'),
  ready_unpaid: scenario('ready_unpaid', 'Ожидает оплаты', 'ready', 'unpaid'),
  fulfillment_paid: scenario('fulfillment_paid', 'В отгрузке', 'fulfillment', 'paid'),
  completed_paid: scenario('completed_paid', 'Завершена', 'completed', 'paid'),
};

export function getScenarioOrder(scenarioId: DemoScenarioId = DEFAULT_SCENARIO_ID): Order {
  return structuredClone(SCENARIOS[scenarioId].order);
}

export function getScenarioMeta(scenarioId: DemoScenarioId): OrderScenarioMeta {
  const { order: _, ...meta } = SCENARIOS[scenarioId];
  return meta;
}

// Ручной переход может дать допустимое сочетание, которого нет среди семи пресетов.
export function getOrderForStatuses(processing: ProcessingStatus, payment: PaymentStatus): Order {
  if (!validateAxisCombination(processing, payment)) throw new RangeError('Несовместимые статусы заявки');
  const id = SCENARIO_ORDER.find(key =>
    SCENARIOS[key].processingStatus === processing && SCENARIOS[key].paymentStatus === payment);
  return id ? getScenarioOrder(id) : createOrder(processing, payment, null);
}

export function buildOrderResponse(
  order: Order, meta: OrderScenarioMeta | null = order.scenarioId ? getScenarioMeta(order.scenarioId) : null,
): OrderResponse {
  const paymentMeta = { ...PAYMENT_META[order.paymentStatus] };
  if (order.processingStatus === 'ready' && order.paymentStatus === 'unpaid') {
    paymentMeta.label = 'Ожидает оплаты';
  } else if (order.processingStatus === 'ready' && order.paymentStatus === 'partially_paid') {
    paymentMeta.description = 'Платёж за девять позиций учтён. Осталось оплатить десятую.';
  }
  return {
    ...order,
    totals: calculateOrderTotals(order.items),
    shippingGroups: groupShippingEtas(order.items),
    buyerAction: getBuyerAction(order),
    processingMeta: { ...PROCESSING_STEPS.find(step => step.id === order.processingStatus)! },
    paymentMeta,
    scenario: meta,
  };
}
