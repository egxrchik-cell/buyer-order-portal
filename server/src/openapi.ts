import { z } from 'zod';
import { BASE_ORDER, SCENARIO_ORDER } from '@buyer-portal/shared';
import { invoiceQuery, paymentStatus, processingStatus, scenarioId, statePatch } from './schemas.js';

export const version = '1.0.0';
const text = z.string();
const count = z.int().nonnegative();
const flag = z.boolean();
const date = z.iso.datetime({ offset: true });
const tone = z.enum(['info', 'action', 'success', 'waiting']);
const health = z.strictObject({
  status: z.literal('ok'), service: z.literal('buyer-order-portal-api'), version: z.literal(version), timestamp: date,
});
const scenario = z.strictObject({
  id: scenarioId, label: text, shortLabel: text, processingStatus, paymentStatus,
  matchedCount: count, totalCount: count, matchedTotalKopecks: count, isDefault: flag,
});
const payer = z.strictObject({
  name: text, inn: text, kpp: text, address: text, email: z.email(), isFictional: flag, note: text,
});
const invoice = z.strictObject({
  number: text, filename: text, url: text, isTraining: flag, note: text, available: flag, isPreliminary: flag,
});
const itemFields = {
  id: count, clientName: text, quantity: count, unit: text,
  isDemoSimulated: flag.optional(), pendingReason: text.optional(),
};
const item = z.discriminatedUnion('status', [
  z.strictObject({
    ...itemFields, status: z.literal('matched'), supplierName: text, supplierSku: text,
    unitPriceKopecks: count, lineTotalKopecks: count, shippingEta: text.nullable(),
  }),
  z.strictObject({
    ...itemFields, status: z.literal('pending'), supplierName: z.null(), supplierSku: z.null(),
    unitPriceKopecks: z.null(), lineTotalKopecks: z.null(), shippingEta: z.null(),
  }),
]);
const event = z.strictObject({
  id: text, at: date, title: text, description: text, kind: z.enum(['processing', 'payment', 'document']),
});
const document = z.strictObject({
  id: text, kind: z.enum(['invoice', 'closing']), title: text, archived: flag,
  filename: text.optional(), url: text.optional(),
});
const totals = z.strictObject({
  matchedCount: count, pendingCount: count, totalCount: count, matchedQuantity: count,
  pendingQuantity: count, totalQuantity: count, matchedTotalKopecks: count, isPreliminary: flag,
  progressPercent: count.max(100),
});
const group = z.strictObject({
  key: text, label: text, shortLabel: text, isPending: flag, positionCount: count,
  totalQuantity: count, itemIds: count.array(), previewNames: text.array(),
});
const action = z.strictObject({
  required: flag, tone, title: text, description: text, nextStep: text, ctaLabel: text.optional(),
});
const processingMeta = z.strictObject({
  id: processingStatus, order: count, label: text, shortLabel: text, summary: text,
  whatHappensNow: text, whatsNext: text, buyerHint: text,
});
const paymentMeta = z.strictObject({ label: text, shortLabel: text, description: text, tone });
export const orderResponseSchema = z.strictObject({
  number: text, scenarioId: scenarioId.nullable(), processingStatus, paymentStatus,
  processedCount: count, totalCount: count, currency: z.literal('RUB'),
  totalKopecks: count, paidAmountKopecks: count, payer, invoice,
  items: item.array(), processingNote: text, events: event.array(), documents: document.array(),
  totals, shippingGroups: group.array(), buyerAction: action, processingMeta, paymentMeta,
  scenario: scenario.nullable(),
});

const models = {
  Health: health,
  ErrorResponse: z.strictObject({ code: text, message: text }),
  DemoScenarioId: scenarioId, ProcessingStatus: processingStatus, PaymentStatus: paymentStatus,
  StatePatch: statePatch, OrderScenarioMeta: scenario, Scenarios: scenario.array().length(SCENARIO_ORDER.length),
  Payer: payer, Invoice: invoice, OrderItem: item, OrderEvent: event, OrderDocument: document,
  OrderTotals: totals, ShippingGroupSummary: group, ActionRequirement: action,
  ProcessingStepMeta: processingMeta, PaymentStatusMeta: paymentMeta, OrderResponse: orderResponseSchema,
};
type SchemaName = keyof typeof models;
const registry = z.registry<{ id: string }>();
for (const [id, model] of Object.entries(models)) registry.add(model, { id });

const uri = (name: string) => '#/components/schemas/' + name;
const { schemas } = z.toJSONSchema(registry, { uri });
// Ссылки разрешаются относительно всего документа OpenAPI.
for (const schema of Object.values(schemas)) {
  delete schema.$id;
  delete schema.$schema;
}

function json(name: SchemaName) {
  return { 'application/json': { schema: { $ref: uri(name) } } };
}

function response(description: string, model: SchemaName = 'ErrorResponse') {
  return { description, content: json(model) };
}

const numberParam = {
  name: 'number', in: 'path', required: true, description: 'Номер заявки',
  schema: { type: 'string' }, example: BASE_ORDER.number,
};
const order = response('Заявка с итогами и подсказками для покупателя', 'OrderResponse');
const missing = response('Заявка не найдена');
const orderPath = '/api/orders/{number}';

export const openapi = {
  openapi: '3.1.0',
  info: {
    title: 'Кабинет покупателя', version,
    description: 'Учебная заявка. Денежные значения указаны в целых копейках. Счёт не предназначен для оплаты.',
  },
  paths: {
    '/api/health': {
      get: {
        operationId: 'health', summary: 'Проверить работу сервиса',
        responses: { 200: response('Сервис доступен', 'Health') },
      },
    },
    [orderPath]: {
      get: {
        operationId: 'getOrder', summary: 'Получить заявку или посмотреть сценарий без сохранения',
        parameters: [numberParam, { name: 'scenario', in: 'query', schema: { $ref: uri('DemoScenarioId') } }],
        responses: { 200: order, 400: response('Неизвестный сценарий'), 404: missing },
      },
    },
    [orderPath + '/scenarios']: {
      get: {
        operationId: 'getScenarios', summary: 'Получить список сценариев', parameters: [numberParam],
        responses: { 200: response('Семь сценариев в порядке обработки', 'Scenarios'), 404: missing },
      },
    },
    [orderPath + '/state']: {
      patch: {
        operationId: 'patchState', summary: 'Сохранить сценарий или изменить статусы', parameters: [numberParam],
        description: 'Сценарий заменяет состояние целиком. Для отдельных статусов проверяются переходы и совместимость.',
        requestBody: {
          required: true, content: { 'application/json': {
            schema: { $ref: uri('StatePatch') },
            examples: {
              scenario: { value: { scenarioId: 'partial_partially_paid' } },
              payment: { value: { paymentStatus: 'partially_paid' } },
              processing: { value: { processingStatus: 'ready' } },
            },
          } },
        },
        responses: {
          200: order, 400: response('Недопустимый формат запроса'), 404: missing,
          422: response('Запрещённый переход или несовместимые статусы'),
        },
      },
    },
    [orderPath + '/reset']: {
      post: {
        operationId: 'resetOrder', summary: 'Восстановить исходную заявку', parameters: [numberParam],
        responses: { 200: order, 404: missing },
      },
    },
    [orderPath + '/invoice.pdf']: {
      get: {
        operationId: 'getInvoice', summary: 'Скачать или открыть учебный счёт на девять позиций',
        parameters: [numberParam, {
          name: 'inline', in: 'query', description: '1 — открыть PDF в браузере, 0 — скачать',
          schema: { type: 'string', enum: invoiceQuery.shape.inline.unwrap().options, default: '0' },
        }],
        responses: {
          200: {
            description: 'Учебный PDF',
            headers: {
              'Content-Disposition': { schema: { type: 'string' }, example: 'attachment; filename="invoice-demo.pdf"' },
              'X-Content-Type-Options': { schema: { type: 'string', const: 'nosniff' } },
            },
            content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } },
          },
          400: response('Недопустимый параметр inline'), 404: response('Заявка или файл не найдены'),
        },
      },
    },
    '/api/openapi.json': {
      get: {
        operationId: 'getOpenApi', summary: 'Получить спецификацию API',
        responses: { 200: {
          description: 'Документ OpenAPI 3.1',
          content: { 'application/json': { schema: {
            type: 'object', required: ['openapi', 'info', 'paths'],
            properties: { openapi: { const: '3.1.0' }, info: { type: 'object' }, paths: { type: 'object' } },
          } } },
        } },
      },
    },
  },
  components: { schemas },
};
