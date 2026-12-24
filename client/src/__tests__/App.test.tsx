import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { BASE_ORDER, SCENARIOS, buildOrderResponse, getOrderForStatuses, type DemoScenarioId } from '@buyer-portal/shared';
import App from '../App';
import { OrderDetails, OrderSummaryAside } from '../components/OrderSummaryAside';
import { Positions } from '../components/Positions';

vi.hoisted(() => {
  vi.stubEnv('VITE_API_URL', '');
});
afterAll(() => { vi.unstubAllEnvs(); });
afterEach(cleanup);

function header() {
  return screen.getByRole('heading', { level: 1 }).closest('header');
}

function positions() {
  const table = screen.getByRole('table', { name: 'Состав заявки' });
  return within(table.querySelector('tbody')!).getAllByRole('row');
}

function selectScenario(id: DemoScenarioId) {
  const button = screen.getByRole('button', { name: SCENARIOS[id].shortLabel });
  fireEvent.click(button);
  expect(button).toHaveAttribute('aria-pressed', 'true');
}

describe('Заявка покупателя', () => {
  it('показывает исходные статусы, реквизиты и предложения для девяти из десяти позиций', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Заявка\s*№\s*853933/);
    expect(header()).toHaveTextContent('Частично подобрана');
    expect(header()).toHaveTextContent('Не оплачено');
    expect(document.body).toHaveTextContent('ООО Учебный покупатель');
    expect(document.body).toHaveTextContent('0000000000');
    expect(document.body).toHaveTextContent('131 786 ₽');
    expect(document.body).toHaveTextContent('131 786,00 ₽');
    const rows = positions();
    expect(rows).toHaveLength(10);
    BASE_ORDER.items.forEach((item, index) => {
      expect(rows[index]).toHaveTextContent(item.clientName);
      if (item.status === 'matched') {
        expect(rows[index]).toHaveTextContent(item.supplierName);
        expect(rows[index]).toHaveTextContent(item.supplierSku);
      }
    });
  });

  it('объясняет отсутствие цены у позиции №10 и не показывает нулевую стоимость', () => {
    render(<App />);
    const tee = positions()[9];
    expect(tee).toHaveTextContent('Тройник DN160/110 45°');
    expect(tee).toHaveTextContent('4 шт.');
    expect(tee).toHaveTextContent('Ожидает подбора');
    expect(tee).toHaveTextContent('После подбора');
    expect(tee).toHaveTextContent('Не в итоге');
    expect(tee).not.toHaveTextContent(/0(?:,00)?\s*₽/);
  });

  it('предлагает один и тот же PDF в шапке и в итогах', () => {
    render(<App />);
    const links = screen.getAllByRole('link', { name: 'Скачать счёт PDF' });
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link).toHaveAttribute('href', `${import.meta.env.BASE_URL}materials/invoice-demo.pdf`);
      expect(link).toHaveAttribute('download', 'invoice-demo.pdf');
    }
  });

  it('учитывает частичную оплату независимо от незавершённого подбора', () => {
    render(<App />);
    selectScenario('partial_partially_paid');
    expect(header()).toHaveTextContent('Частично оплачено');
    expect(header()).toHaveTextContent('Частично подобрана');
    expect(positions()[9]).toHaveTextContent('Ожидает подбора');
  });

  it('после подбора десятой позиции обновляет сумму и просит оплатить счёт', () => {
    render(<App />);
    selectScenario('ready_unpaid');
    expect(header()).toHaveTextContent('Полностью подобрана');
    expect(document.body).toHaveTextContent('137 586 ₽');
    expect(positions()[9]).toHaveTextContent('DEMO-010');
    expect(screen.getByText('Оплатите счёт')).toBeVisible();
  });

  it.each(['ready', 'fulfillment'] as const)('учитывает уже оплаченные позиции в остатке (%s)', stage => {
    const order = buildOrderResponse(getOrderForStatuses(stage, 'partially_paid'));
    render(<OrderSummaryAside order={order} pdfUrl={order.invoice.url} onPreview={vi.fn()} />);
    const summary = screen.getByRole('region', { name: 'Осталось к оплате' });
    expect(within(summary).getByText('5 800 ₽')).toBeVisible();
    expect(summary).toHaveTextContent('Всего по заявке 137 586,00 ₽');
  });

  it('не предлагает оплату до выставления итогового счёта', () => {
    const order = buildOrderResponse(getOrderForStatuses('ready', 'not_invoiced'));
    render(<OrderSummaryAside order={order} pdfUrl={order.invoice.url} onPreview={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Итого по заявке' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Посмотреть счёт' })).toBeDisabled();
  });

  it('при отсрочке не привязывает сроки партий и отдельных товаров к оплате', () => {
    const order = buildOrderResponse(getOrderForStatuses('fulfillment', 'unpaid'));
    render(<>
      <OrderDetails order={order} activeGroup={null} onGroup={vi.fn()} />
      <Positions items={order.items} totals={order.totals} />
    </>);
    expect(document.body).toHaveTextContent('с отсрочкой платежа');
    expect(document.body).toHaveTextContent('2–3 рабочих дня');
    expect(document.body).not.toHaveTextContent('после оплаты');
  });

  it('до выставления счёта отключает действия с PDF, сброс возвращает исходную заявку', () => {
    render(<App />);
    selectScenario('received_not_invoiced');
    expect(screen.queryByRole('link', { name: 'Скачать счёт PDF' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Посмотреть счёт' })).toBeDisabled();
    expect(document.body).toHaveTextContent('Ожидает расчёта');
    fireEvent.click(screen.getByRole('button', { name: 'Сброс' }));
    expect(header()).toHaveTextContent('Частично подобрана');
    expect(header()).toHaveTextContent('Не оплачено');
    expect(document.body).toHaveTextContent('131 786 ₽');
  });

  it('фильтрует ожидающие позиции и ищет по предложению поставщика', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^Ожидают подбора/ }));
    expect(positions()).toHaveLength(1);
    expect(positions()[0]).toHaveTextContent('Тройник DN160/110 45°');
    fireEvent.click(screen.getByRole('button', { name: /^Все/ }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Sinikon' } });
    expect(positions()).toHaveLength(1);
    expect(positions()[0]).toHaveTextContent('DEMO-001');
  });

  it('повторным нажатием на срок снимает фильтр по партии', () => {
    render(<App />);
    const group = screen.getByRole('button', { name: /5–7/ });
    fireEvent.click(group);
    expect(positions()).toHaveLength(2);
    expect(positions()[0]).toHaveTextContent('DEMO-008');
    expect(positions()[1]).toHaveTextContent('DEMO-009');
    fireEvent.click(group);
    expect(positions()).toHaveLength(10);
  });

  it('сбрасывает фильтры из пустого результата поиска', () => {
    render(<App />);
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'DEMO-999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сбросить фильтры' }));
    expect(search).toHaveValue('');
    expect(positions()).toHaveLength(10);
  });

  it('после очистки возвращает фокус в поиск', () => {
    render(<App />);
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'DEMO-009' } });
    const clear = screen.getByRole('button', { name: 'Очистить поиск' });
    clear.focus();
    fireEvent.click(clear);
    expect(search).toHaveFocus();
    expect(search).toHaveValue('');
  });

  it('показывает PDF и таблицу счёта, при закрытии восстанавливает прокрутку', () => {
    render(<App />);
    const overflow = document.body.style.overflow;
    fireEvent.click(screen.getByRole('button', { name: 'Посмотреть счёт' }));
    const modal = screen.getByRole('dialog', { name: 'Счёт DEMO-853933' });
    expect(modal).toHaveAttribute('aria-modal', 'true');
    expect(document.body.style.overflow).toBe('hidden');
    expect(within(modal).getByTitle('Учебный счёт DEMO-853933')).toHaveAttribute(
      'src', `${import.meta.env.BASE_URL}materials/invoice-demo.pdf`,
    );
    fireEvent.click(within(modal).getByRole('button', { name: 'Таблица счёта' }));
    expect(modal).toHaveTextContent('131 786,00 ₽');
    expect(modal).toHaveTextContent('Sinikon');
    fireEvent.click(within(modal).getByRole('button', { name: 'Закрыть' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe(overflow);
  });

  it('открывает модель статусов и закрывает её клавишей Escape', () => {
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Модель статусов' })[0]!);
    const modal = screen.getByRole('dialog', { name: 'Модель статусов и переходы' });
    expect(modal).toHaveTextContent('Обработка заявки');
    expect(modal).toHaveTextContent('Оплата');
    fireEvent.keyDown(modal, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
