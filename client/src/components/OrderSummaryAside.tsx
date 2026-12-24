import { Building2, ChevronRight, Clock3, Eye, FileText, Info, Truck } from 'lucide-react';
import { formatRubles, type OrderResponse } from '@buyer-portal/shared';
import { CopyButton } from './CopyButton';
import { InvoiceDownload } from './OrderHeader';

interface SummaryProps {
  order: OrderResponse;
  pdfUrl: string;
  onPreview: () => void;
}

function PendingNote({ order }: { order: OrderResponse }) {
  const count = order.totals.pendingCount;
  if (!count) return null;
  const item = order.items.find(item => item.status === 'pending');
  return (
    <div className="mt-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[13px] leading-5 text-amber-800">
      <Info size={16} className="mt-0.5" />
      {count === 1 && item
        ? <p>Позиция <strong className="font-semibold">№{item.id}</strong> («{item.clientName}», {item.quantity} {item.unit}) ещё не подобрана и не включена в сумму. Итог изменится после её подбора.</p>
        : <p>{count} поз. ещё не подобраны и не включены в сумму. Итоговая стоимость вырастет после завершения подбора.</p>}
    </div>
  );
}

export function OrderSummaryAside({ order, pdfUrl, onPreview }: SummaryProps) {
  const { totals, paymentStatus, invoice } = order;
  const showBalance = !totals.isPreliminary && paymentStatus === 'partially_paid';
  const amount = totals.matchedTotalKopecks - (showBalance ? order.paidAmountKopecks : 0);
  const title = totals.matchedCount === 0 ? 'Итог рассчитывается'
    : totals.isPreliminary ? 'Предварительный итог'
    : !invoice.available ? 'Итого по заявке'
    : showBalance ? 'Осталось к оплате'
    : paymentStatus === 'paid' ? 'Оплачено по заявке' : 'Итого к оплате';
  const invoiceStatus = !invoice.available ? 'Готовится' : invoice.isPreliminary ? 'Предварительный' : 'Финальный';
  return (
    <section className="card p-4 sm:p-5" aria-labelledby="summary-title">
      <h2 id="summary-title" className="text-sm font-medium text-slate-600">{title}</h2>
      {totals.matchedCount > 0 ? (
        <>
          <p className="mt-1 text-3xl font-semibold tracking-tight">{formatRubles(amount)}</p>
          <p className="mt-1 text-xs leading-[18px] text-slate-500">
            {showBalance && 'Всего по заявке '}
            {formatRubles(totals.matchedTotalKopecks, { showKopecks: true })} · {totals.matchedCount} из {totals.totalCount} позиций · без отдельного НДС
          </p>
        </>
      ) : <p className="mt-1 text-2xl font-semibold tracking-tight">Ожидает расчёта</p>}
      <PendingNote order={order} />
      <div className="mt-4 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-mono text-sm font-medium">
            <FileText size={18} className="text-blue-700" />{invoice.number}
          </div>
          <span className={`badge ${!invoice.available ? 'badge-neutral' : invoice.isPreliminary ? 'badge-warning' : 'badge-info'}`}>{invoiceStatus}</span>
        </div>
        <p className="mt-1.5 text-xs leading-[18px] text-slate-500">
          {invoice.available ? invoice.note : 'Счёт готовится. Дождитесь его выставления.'}
        </p>
        <div className="mt-4 grid gap-2">
          <InvoiceDownload order={order} pdfUrl={pdfUrl} />
          <button className="button" disabled={!invoice.available} onClick={onPreview}>
            <Eye size={17} />Посмотреть счёт
          </button>
        </div>
      </div>
    </section>
  );
}

interface DetailsProps {
  order: OrderResponse;
  activeGroup: string | null;
  onGroup: (key: string) => void;
}

export function OrderDetails({ order, activeGroup, onGroup }: DetailsProps) {
  const { payer, shippingGroups } = order;
  const details = [payer.name, `ИНН ${payer.inn}`, `КПП ${payer.kpp}`, payer.address, payer.email].join('\n');
  return (
    <>
      <section className="card p-4 sm:p-5" aria-labelledby="shipping-title">
        <h2 id="shipping-title" className="section-title"><Truck size={20} />Сроки отгрузки</h2>
        <div className="mt-2 -mx-2 divide-y divide-slate-100">
          {shippingGroups.map(group => (
            <button key={group.key} onClick={() => onGroup(group.key)} aria-pressed={activeGroup === group.key}
              aria-controls="items" title="Фильтр по сроку отгрузки"
              className="group flex w-full items-center gap-1 rounded-lg px-2 py-3 text-left hover:bg-slate-50 aria-pressed:bg-blue-50 aria-pressed:text-blue-700">
              <span className="min-w-0 grow">
                <span className="flex items-center gap-1.5 text-[13px] leading-5 font-medium">
                  {group.isPending && <Clock3 size={15} className="text-amber-700" />}
                  {group.label.replace(/(\d)-(\d)/, '$1–$2')}
                </span>
                <span className="mt-0.5 block text-[13px] text-slate-600">{group.positionCount} поз. · {group.totalQuantity} шт.</span>
                {group.positionCount <= group.previewNames.length && (
                  <span className="mt-0.5 block text-xs leading-[18px] text-slate-500">{group.previewNames.join('; ')}</span>
                )}
              </span>
              <ChevronRight className="text-slate-400 group-hover:text-blue-700 group-aria-pressed:text-blue-700" size={17} />
            </button>
          ))}
        </div>
        <p className="border-t border-slate-200 pt-3 text-xs leading-[18px] text-slate-500">
          {order.processingStatus === 'fulfillment' && order.paymentStatus !== 'paid'
            ? 'Отгружаем партии с отсрочкой платежа.'
            : 'Позиции отгружаются по мере готовности партий после оплаты.'}
        </p>
      </section>
      <section className="card p-4 sm:p-5" aria-labelledby="payer-title">
        <h2 className="section-title" id="payer-title"><Building2 size={20} />Реквизиты плательщика</h2>
        <div className="my-4 space-y-1.5 text-[13px] text-slate-600">
          <p className="text-sm font-medium text-slate-900">{payer.name}</p>
          <p className="flex flex-wrap gap-x-4 font-mono text-xs"><span>ИНН {payer.inn}</span><span>КПП {payer.kpp}</span></p>
          <p>{payer.address}</p>
          <p>{payer.email}</p>
        </div>
        <CopyButton label="Скопировать реквизиты" value={details} className="button w-full flex-row-reverse">
          Скопировать реквизиты
        </CopyButton>
        <p className="mt-3 text-xs leading-[18px] text-slate-500">{payer.note}</p>
      </section>
    </>
  );
}
