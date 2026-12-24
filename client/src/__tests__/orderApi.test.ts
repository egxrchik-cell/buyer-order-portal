// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildOrderResponse, getScenarioOrder } from '@buyer-portal/shared';

const api = 'https://example.test';
const endpoint = `${api}/api/orders/853933`;
const localPdf = `${import.meta.env.BASE_URL}materials/invoice-demo.pdf`;

async function setup(base = api) {
  vi.resetModules();
  vi.stubEnv('VITE_API_URL', base);
  const fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal('fetch', fetchMock);
  const { requestOrder } = await import('../lib/orderApi');
  return { requestOrder, fetchMock };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Источник данных заявки', () => {
  it('без адреса API сразу использует учебную заявку и локальный PDF', async () => {
    const { requestOrder, fetchMock } = await setup('  ');
    expect(await requestOrder('load')).toMatchObject({
      source: 'static', fallback: false, pdfUrl: localPdf, order: { scenarioId: 'partial_unpaid' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('читает сохранённое состояние, переключает сценарий и сбрасывает его через API', async () => {
    const { requestOrder, fetchMock } = await setup(`  ${api}  `);
    const current = buildOrderResponse(getScenarioOrder('matching_in_progress'));
    const updated = buildOrderResponse(getScenarioOrder('ready_unpaid'));
    const initial = buildOrderResponse(getScenarioOrder());
    fetchMock.mockResolvedValueOnce(Response.json(current))
      .mockResolvedValueOnce(Response.json(updated))
      .mockResolvedValueOnce(Response.json(initial));

    expect(await requestOrder('load')).toMatchObject({ source: 'api', fallback: false, order: current });
    expect(await requestOrder('ready_unpaid')).toMatchObject({
      source: 'api', pdfUrl: `${endpoint}/invoice.pdf`, order: updated,
    });
    expect(await requestOrder('reset')).toMatchObject({ source: 'api', order: initial });

    const requests = fetchMock.mock.calls.map(([url, init]) => new Request(url, init));
    expect(requests.map(({ method, url }) => [method, url])).toEqual([
      ['GET', endpoint], ['PATCH', `${endpoint}/state`], ['POST', `${endpoint}/reset`],
    ]);
    expect(requests[1]!.headers.get('content-type')).toContain('application/json');
    expect(await requests[1]!.json()).toEqual({ scenarioId: 'ready_unpaid' });
  });

  it('при обрыве связи сохраняет выбранный сценарий локально и меняет ссылку на PDF', async () => {
    const { requestOrder, fetchMock } = await setup();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await requestOrder('partial_partially_paid')).toMatchObject({
      source: 'static', fallback: true, pdfUrl: localPdf,
      order: { processingStatus: 'partial_offer', paymentStatus: 'partially_paid' },
    });
  });

  it('прерывает зависший GET через 2,5 секунды и открывает исходную заявку', async () => {
    const { requestOrder, fetchMock } = await setup();
    vi.useFakeTimers();
    const aborted = vi.fn();
    fetchMock.mockImplementationOnce((_, init) => new Promise((_, reject) => {
      init?.signal?.addEventListener('abort', () => {
        aborted();
        reject(new DOMException('Aborted', 'AbortError'));
      });
    }));

    const result = requestOrder('load');
    await vi.advanceTimersByTimeAsync(2499);
    expect(aborted).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(aborted).toHaveBeenCalledOnce();
    expect(await result).toMatchObject({
      source: 'static', fallback: true, pdfUrl: localPdf, order: { scenarioId: 'partial_unpaid' },
    });
  });
});
