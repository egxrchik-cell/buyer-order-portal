import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SCENARIO_ORDER, type OrderResponse, type OrderScenarioMeta } from '@buyer-portal/shared';
import { buildApp } from '../src/app.js';
import { orderResponseSchema } from '../src/openapi.js';
import { OrderStore } from '../src/store.js';

const path = '/api/orders/853933';
let app: ReturnType<typeof buildApp>;

beforeEach(() => {
  vi.stubEnv('INVOICE_PDF_PATH', undefined);
  app = buildApp({ store: new OrderStore({ persistence: false }) });
});

afterEach(async () => {
  await app.close();
  vi.unstubAllEnvs();
});

async function getOrder(suffix = ''): Promise<OrderResponse> {
  const response = await app.inject({ method: 'GET', url: path + suffix });
  expect(response.statusCode).toBe(200);
  const order = response.json<OrderResponse>();
  orderResponseSchema.parse(order);
  return order;
}

function patch(payload: Record<string, string>) {
  return app.inject({ method: 'PATCH', url: path + '/state', payload });
}

describe('Чтение заявки', () => {
  it('показывает состояние и версию API', async () => {
    const response = await app.inject('/api/health');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      status: 'ok', service: 'buyer-order-portal-api', version: '1.0.0',
    });
    expect(Number.isFinite(Date.parse(response.json().timestamp))).toBe(true);
  });

  it('возвращает исходную заявку', async () => {
    expect(await getOrder()).toMatchObject({
      number: '853933', scenarioId: 'partial_unpaid', processingStatus: 'partial_offer', paymentStatus: 'unpaid',
      totals: { matchedTotalKopecks: 13178600, matchedCount: 9, totalCount: 10 },
    });
  });

  it('не находит чужой номер ни в одном методе заявки', async () => {
    for (const [method, suffix] of [
      ['GET', ''], ['GET', '/scenarios'], ['GET', '/invoice.pdf'], ['POST', '/reset'], ['PATCH', '/state'],
    ] as const) {
      const result = await app.inject({ method, url: '/api/orders/999999' + suffix });
      expect(result.statusCode).toBe(404);
      expect(result.json().code).toBe('ORDER_NOT_FOUND');
    }
  });

  it('показывает готовое предложение без изменения текущей заявки', async () => {
    const before = await getOrder();
    const preview = await getOrder('?scenario=ready_unpaid');
    expect(preview.totals).toMatchObject({ matchedCount: 10, totalCount: 10, matchedTotalKopecks: 13758600 });
    expect(await getOrder()).toEqual(before);
  });

  it('отклоняет неизвестный сценарий', async () => {
    const response = await app.inject(path + '?scenario=bad');
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe('INVALID_SCENARIO');
  });

  it('показывает семь кратких превью, согласованных с полными ответами', async () => {
    const response = await app.inject(path + '/scenarios');
    expect(response.statusCode).toBe(200);
    const list = response.json<OrderScenarioMeta[]>();
    expect(list).toHaveLength(7);
    expect(list.map(meta => meta.id)).toEqual(SCENARIO_ORDER);
    expect(list.filter(meta => meta.isDefault).map(meta => meta.id)).toEqual(['partial_unpaid']);
    for (const meta of list) {
      const order = await getOrder('?scenario=' + meta.id);
      expect(meta).not.toHaveProperty('order');
      expect(meta).toEqual(order.scenario);
      expect(meta.matchedTotalKopecks).toBe(order.totals.matchedTotalKopecks);
      expect(meta.matchedCount).toBe(order.totals.matchedCount);
    }
  });
});

describe('Изменение состояния', () => {
  it('сохраняет частичную оплату по идентификатору сценария', async () => {
    const result = await patch({ scenarioId: 'partial_partially_paid' });
    expect(result.statusCode).toBe(200);
    expect(result.json()).toMatchObject({
      processingStatus: 'partial_offer', paymentStatus: 'partially_paid', paidAmountKopecks: 13178600,
    });
    expect(await getOrder()).toEqual(result.json());
  });

  it('отдельно меняет обработку, затем оплату и завершает заявку', async () => {
    const ready = await patch({ processingStatus: 'ready' });
    expect(ready.statusCode).toBe(200);
    expect(ready.json()).toMatchObject({ totalKopecks: 13758600, paymentStatus: 'unpaid' });
    const deferred = await patch({ processingStatus: 'fulfillment' });
    expect(deferred.statusCode).toBe(200);
    expect(await getOrder()).toMatchObject({
      scenarioId: null, paymentStatus: 'unpaid', paidAmountKopecks: 0, processingStatus: 'fulfillment',
    });
    const paid = await patch({ paymentStatus: 'paid' });
    expect(paid.statusCode).toBe(200);
    expect(paid.json()).toMatchObject({ processingStatus: 'fulfillment', paidAmountKopecks: 13758600 });
    expect((await patch({ processingStatus: 'completed' })).json().scenarioId).toBe('completed_paid');
  });

  it('пересчитывает остаток после добавления десятой позиции', async () => {
    await patch({ paymentStatus: 'partially_paid' });
    const ready = await patch({ processingStatus: 'ready' });
    expect(ready.json()).toMatchObject({
      processedCount: 10, totalKopecks: 13758600, paidAmountKopecks: 13178600,
      paymentStatus: 'partially_paid', buyerAction: { required: true },
    });
  });

  it('разрешает совместный переход двух осей', async () => {
    const result = await patch({ processingStatus: 'ready', paymentStatus: 'paid' });
    expect(result.statusCode).toBe(200);
    expect(result.json()).toMatchObject({ processingStatus: 'ready', paymentStatus: 'paid', paidAmountKopecks: 13758600 });
  });

  it('возвращает 422 для несовместимых статусов и запрещённых переходов без изменения заявки', async () => {
    const before = await getOrder();
    for (const [payload, code] of [
      [{ processingStatus: 'completed', paymentStatus: 'not_invoiced' }, 'INCOMPATIBLE_STATUSES'],
      [{ processingStatus: 'fulfillment' }, 'INVALID_PROCESSING_TRANSITION'],
      [{ paymentStatus: 'not_invoiced' }, 'INVALID_PAYMENT_TRANSITION'],
    ] as const) {
      const result = await patch(payload);
      expect(result.statusCode).toBe(422);
      expect(result.json()).toMatchObject({ code, message: expect.stringMatching(/[А-Яа-я]/) });
      expect(await getOrder()).toEqual(before);
    }
  });

  it('проверяет тело PATCH с помощью строгой схемы', async () => {
    for (const payload of [
      {}, { scenarioId: 'bad' }, { paymentStatus: 'wrong' }, { processingStatus: 'missing' },
      { scenarioId: 'completed_paid', paymentStatus: 'paid' }, { ignored: '1' },
    ] as const) {
      const result = await patch(payload);
      expect(result.statusCode).toBe(400);
      expect(result.json().code).toBe('INVALID_STATE');
    }
    expect((await getOrder()).scenarioId).toBe('partial_unpaid');
  });

  it('сбрасывает состояние к исходному сценарию', async () => {
    const original = await getOrder();
    await patch({ scenarioId: 'completed_paid' });
    const reset = await app.inject({ method: 'POST', url: path + '/reset' });
    expect(reset.statusCode).toBe(200);
    expect(reset.json()).toEqual(original);
    expect((await getOrder()).totalKopecks).toBe(13178600);
  });
});

describe('PDF и спецификация', () => {
  it('отдаёт оригинал PDF без перекодирования', async () => {
    const result = await app.inject(path + '/invoice.pdf');
    expect(result.statusCode).toBe(200);
    expect(result.headers).toMatchObject({
      'content-type': 'application/pdf',
      'content-disposition': 'attachment; filename="invoice-demo.pdf"',
      'x-content-type-options': 'nosniff',
    });
    expect(result.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expect(result.rawPayload.length).toBe(79481);
    const original = readFileSync(new URL('../../client/public/materials/invoice-demo.pdf', import.meta.url));
    expect(result.rawPayload.equals(original)).toBe(true);
  });

  it('открывает счёт inline и ищет оригинал при отсутствующем файле из env', async () => {
    vi.stubEnv('INVOICE_PDF_PATH', 'missing-invoice.pdf');
    const result = await app.inject(path + '/invoice.pdf?inline=1');
    expect(result.statusCode).toBe(200);
    expect(result.headers['content-disposition']).toBe('inline; filename="invoice-demo.pdf"');
    expect(result.rawPayload.length).toBe(79481);
  });

  it('разрешает клиенту PATCH с локального адреса', async () => {
    const result = await app.inject({
      method: 'OPTIONS', url: path + '/state',
      headers: { origin: 'http://localhost:5173', 'access-control-request-method': 'PATCH' },
    });
    expect(result.statusCode).toBe(204);
    expect(result.headers['access-control-allow-methods']).toContain('PATCH');
    expect(result.headers['access-control-allow-origin']).toBeDefined();
  });

  it('отдаёт OpenAPI 3.1 с описанием всех маршрутов и схемами ответов', async () => {
    const response = await app.inject('/api/openapi.json');
    expect(response.statusCode).toBe(200);
    const spec = response.json();
    expect(spec.openapi).toBe('3.1.0');
    expect(Object.keys(spec.paths).sort()).toEqual([
      '/api/health', '/api/openapi.json', '/api/orders/{number}', '/api/orders/{number}/invoice.pdf',
      '/api/orders/{number}/reset', '/api/orders/{number}/scenarios', '/api/orders/{number}/state',
    ]);
    expect(spec.paths['/api/orders/{number}/state'].patch.responses[422]).toBeDefined();
    expect(spec.components.schemas.OrderResponse.required).toContain('shippingGroups');
    for (const [, name] of response.body.matchAll(/"\$ref":"#\/components\/schemas\/(\w+)"/g)) {
      expect(spec.components.schemas[name!]).toBeDefined();
    }
  });
});
