import { useRef } from 'react';
import { ChevronDown, Download, History, List, Search, SearchX, X } from 'lucide-react';
import { buildPositionsCsv, type ItemStatus, type OrderResponse } from '@buyer-portal/shared';
import { Positions } from './Positions';

interface Filters {
  status: ItemStatus | 'all';
  query: string;
  group: string | null;
}

export const initialFilters: Filters = { status: 'all', query: '', group: null };

interface Props {
  order: OrderResponse;
  filters: Filters;
  onFilters: (next: Filters) => void;
}

function downloadPositions(order: OrderResponse) {
  const csv = new Blob([buildPositionsCsv(order)], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(csv);
  link.download = `order-${order.number}-positions.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const date = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

function OrderHistory({ events }: Pick<OrderResponse, 'events'>) {
  return (
    <details className="card group">
      <summary className="section-title list-none p-4 sm:px-6 sm:py-5">
        <History size={20} />История обработки заявки
        <ChevronDown size={18} className="ml-auto !text-slate-500 group-open:rotate-180" />
      </summary>
      <ol className="mx-4 divide-y divide-slate-100 border-t border-slate-200 sm:mx-6">
        {events.map(event => (
          <li key={event.id} className="grid gap-1 py-3 last:pb-5 sm:grid-cols-[124px_1fr]">
            <time className="text-xs leading-5 text-slate-500" dateTime={event.at}>{date.format(new Date(event.at))}</time>
            <div>
              <p className="font-medium">{event.title}</p>
              <p className="mt-1 text-[13px] text-slate-600">{event.description}</p>
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}

export function ItemsSection({ order, filters, onFilters }: Props) {
  const { totals, items, shippingGroups } = order;
  const search = useRef<HTMLInputElement>(null);
  const tabs = [
    { id: 'all', label: 'Все', count: totals.totalCount },
    { id: 'matched', label: 'Подобраны', count: totals.matchedCount },
    { id: 'pending', label: 'Ожидают подбора', count: totals.pendingCount },
  ] as const;
  const group = shippingGroups.find(g => g.key === filters.group);
  const query = filters.query.trim().toLowerCase();
  const shown = items.filter(item =>
    (filters.status === 'all' || filters.status === item.status) &&
    (!group || group.itemIds.includes(item.id)) &&
    (!query || [item.clientName, item.supplierName, item.supplierSku].some(name => name?.toLowerCase().includes(query))),
  );

  return (
    <div className="grid min-w-0 gap-4 md:gap-5">
      <section id="items" tabIndex={-1} aria-labelledby="items-title"
        className="card scroll-mt-6 overflow-clip focus:outline-none">
        <div className="p-4 sm:px-6 sm:pt-5">
          <div className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-2">
            <h2 className="section-title" id="items-title"><List size={20} />Состав заявки</h2>
            <button onClick={() => downloadPositions(order)}
              className="button min-h-9 px-2 py-1.5 text-xs sm:row-span-2 sm:px-3 sm:text-[13px]" aria-label="Скачать CSV">
              <Download size={15} /><span><span className="max-[370px]:hidden">Скачать </span>CSV</span>
            </button>
            <p className="col-span-2 text-xs text-slate-600 sm:col-span-1 sm:text-[13px]">
              Подобрано <strong className="font-semibold text-slate-900">{totals.matchedCount} из {totals.totalCount}</strong> позиций · {totals.matchedQuantity} из {totals.totalQuantity} шт.
            </p>
          </div>
          <div role="progressbar" aria-label="Подобрано позиций" aria-valuenow={totals.progressPercent}
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full rounded-full bg-blue-700" style={{ width: `${totals.progressPercent}%` }} />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Статус позиции"
              className="flex w-full items-stretch gap-0.5 rounded-lg bg-slate-100 p-1 sm:w-auto">
              {tabs.map(({ id, label, count }) => (
                <button key={id} onClick={() => onFilters({ ...filters, status: id })} aria-pressed={filters.status === id}
                  className="grow rounded-md px-1 py-2 text-[11px] leading-4 font-medium text-slate-600 hover:text-blue-700 aria-pressed:bg-white aria-pressed:text-blue-700 aria-pressed:shadow-sm min-[390px]:text-xs sm:px-3 sm:text-[13px]">
                  {label} ({count})
                </button>
              ))}
            </div>
            <div className="relative min-w-0 grow sm:min-w-56 sm:max-w-72">
              <Search size={16} className="pointer-events-none absolute top-3 left-3 text-slate-500" />
              <input ref={search} type="search" value={filters.query} onChange={event => onFilters({ ...filters, query: event.target.value })}
                aria-label="Поиск по названию или артикулу" placeholder="Название или артикул"
                className="h-10 w-full rounded-lg border border-slate-200 pr-10 pl-9 text-base placeholder:text-slate-500 sm:text-[13px]" />
              {filters.query && (
                <button className="icon-button absolute top-1 right-1" aria-label="Очистить поиск"
                  onClick={() => {
                    onFilters({ ...filters, query: '' });
                    search.current?.focus();
                  }}><X size={15} /></button>
              )}
            </div>
          </div>
          {group && (
            <button className="badge badge-info mt-3 hover:border-blue-700" title="Снять фильтр по сроку"
              onClick={() => onFilters({ ...filters, group: null })}>
              Срок: {group.shortLabel.replace('рабочих', 'раб.')} <X size={14} />
            </button>
          )}
          <span className="sr-only" role="status">Найдено позиций: {shown.length}</span>
        </div>
        {shown.length ? <Positions items={shown} totals={totals} /> : (
          <div className="flex flex-col items-center gap-3 border-t border-slate-200 px-4 py-10">
            <SearchX size={24} className="text-slate-500" />
            <p className="font-medium">Позиции не найдены</p>
            <button className="button" onClick={() => onFilters(initialFilters)}>Сбросить фильтры</button>
          </div>
        )}
      </section>
      <OrderHistory events={order.events} />
    </div>
  );
}
