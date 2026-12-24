import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance, FastifyReply } from 'fastify';
import {
  BASE_ORDER, SCENARIO_ORDER, buildOrderResponse, canTransitionPayment, canTransitionProcessing,
  getOrderForStatuses, getScenarioMeta, getScenarioOrder, validateAxisCombination,
} from '@buyer-portal/shared';
import { openapi, version } from '../openapi.js';
import { invoiceQuery, previewQuery, statePatch } from '../schemas.js';
import type { OrderStore } from '../store.js';

const projectRoot = fileURLToPath(new URL('../../../', import.meta.url));
const defaultPdf = resolve(projectRoot, 'client/public/materials', BASE_ORDER.invoice.filename);

async function readInvoice(): Promise<Buffer> {
  const path = process.env.INVOICE_PDF_PATH;
  if (path) {
    try {
      return await readFile(resolve(projectRoot, path));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  return readFile(defaultPdf);
}

function fail(reply: FastifyReply, status: number, code: string, message: string) {
  return reply.code(status).send({ code, message });
}

export async function orderRoutes(app: FastifyInstance, { store }: { store: OrderStore }) {
  const orderPath = '/api/orders/:number';

  app.addHook('onRequest', async (request, reply) => {
    const { number } = request.params as { number?: string };
    if (number !== undefined && number !== BASE_ORDER.number) {
      return fail(reply, 404, 'ORDER_NOT_FOUND', 'Заявка с таким номером не найдена.');
    }
  });

  app.get('/api/health', async () => ({
    status: 'ok', service: 'buyer-order-portal-api', version, timestamp: new Date().toISOString(),
  }));

  app.get('/api/openapi.json', async () => openapi);

  app.get(orderPath, async (request, reply) => {
    const query = previewQuery.safeParse(request.query);
    if (!query.success) return fail(reply, 400, 'INVALID_SCENARIO', 'Неизвестный сценарий заявки.');
    const { scenario } = query.data;
    return buildOrderResponse(scenario ? getScenarioOrder(scenario) : store.get());
  });

  app.get(orderPath + '/scenarios', async () => SCENARIO_ORDER.map(getScenarioMeta));

  app.patch(orderPath + '/state', async (request, reply) => {
    const patch = statePatch.safeParse(request.body);
    if (!patch.success) {
      return fail(reply, 400, 'INVALID_STATE', 'Укажите сценарий или хотя бы один допустимый статус.');
    }
    const change = patch.data;
    if ('scenarioId' in change) {
      return buildOrderResponse(store.set(getScenarioOrder(change.scenarioId)));
    }

    const current = store.get();
    const processing = 'processingStatus' in change ? change.processingStatus : current.processingStatus;
    const payment = change.paymentStatus ?? current.paymentStatus;
    if (!validateAxisCombination(processing, payment)) {
      return fail(reply, 422, 'INCOMPATIBLE_STATUSES', 'Статус оплаты несовместим с выбранным этапом обработки.');
    }
    if (!canTransitionProcessing(current.processingStatus, processing)) {
      return fail(reply, 422, 'INVALID_PROCESSING_TRANSITION', 'На этот этап нельзя перейти с текущего этапа обработки.');
    }
    if (!canTransitionPayment(current.paymentStatus, payment)) {
      return fail(reply, 422, 'INVALID_PAYMENT_TRANSITION', 'Такое изменение статуса оплаты недопустимо.');
    }
    return buildOrderResponse(store.set(getOrderForStatuses(processing, payment)));
  });

  app.post(orderPath + '/reset', async () => buildOrderResponse(store.reset()));

  app.get(orderPath + '/invoice.pdf', async (request, reply) => {
    const query = invoiceQuery.safeParse(request.query);
    if (!query.success) return fail(reply, 400, 'INVALID_INLINE', 'Параметр inline принимает значения 0 и 1.');
    const disposition = query.data.inline === '1' ? 'inline' : 'attachment';
    try {
      const pdf = await readInvoice();
      return reply.type('application/pdf')
        .header('Content-Disposition', `${disposition}; filename="${BASE_ORDER.invoice.filename}"`)
        .header('X-Content-Type-Options', 'nosniff')
        .send(pdf);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      return fail(reply, 404, 'INVOICE_NOT_FOUND', 'Файл учебного счёта не найден.');
    }
  });
}
