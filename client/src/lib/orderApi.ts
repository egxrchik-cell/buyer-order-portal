import {
  BASE_ORDER, DEFAULT_SCENARIO_ID, buildOrderResponse, getScenarioOrder,
  type DemoScenarioId, type OrderResponse,
} from '@buyer-portal/shared';

const API_BASE = import.meta.env.VITE_API_URL?.trim();
const endpoint = `${API_BASE?.replace(/\/+$/, '')}/api/orders/${BASE_ORDER.number}`;
export const apiConfigured = Boolean(API_BASE);
export type Operation = 'load' | 'reset' | DemoScenarioId;

export interface OrderData {
  order: OrderResponse;
  source: 'static' | 'api';
  pdfUrl: string;
  fallback: boolean;
}

export function staticOrder(operation: Operation = 'load', fallback = false): OrderData {
  const id = operation === 'load' || operation === 'reset' ? DEFAULT_SCENARIO_ID : operation;
  return {
    order: buildOrderResponse(getScenarioOrder(id)),
    source: 'static',
    pdfUrl: `${import.meta.env.BASE_URL}materials/invoice-demo.pdf`,
    fallback,
  };
}

function fetchOrder(operation: Operation, signal: AbortSignal) {
  if (operation === 'load') return fetch(endpoint, { method: 'GET', signal });
  if (operation === 'reset') return fetch(`${endpoint}/reset`, { method: 'POST', signal });
  return fetch(`${endpoint}/state`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenarioId: operation }),
    signal,
  });
}

export async function requestOrder(operation: Operation, signal?: AbortSignal): Promise<OrderData> {
  if (!API_BASE) return staticOrder(operation);

  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, 2500);
  signal?.addEventListener('abort', abort);
  try {
    if (signal?.aborted) abort();
    const response = await fetchOrder(operation, controller.signal);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const order: OrderResponse = await response.json();
    if (order.number !== BASE_ORDER.number || !Array.isArray(order.items) || !order.totals ||
        !order.processingMeta || !order.paymentMeta || !order.buyerAction || !order.invoice ||
        !order.payer || !Array.isArray(order.shippingGroups) || !Array.isArray(order.events)) {
      throw new Error('Неполные данные заявки');
    }
    return { order, source: 'api', pdfUrl: `${endpoint}/invoice.pdf`, fallback: false };
  } catch {
    return staticOrder(operation, true);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
