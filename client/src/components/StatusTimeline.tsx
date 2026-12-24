import { Check, CircleCheck, Clock3, Info, ListChecks, Wallet } from 'lucide-react';
import { PROCESSING_STEPS, formatRubles, type OrderResponse } from '@buyer-portal/shared';
import { PaymentBadge } from './OrderHeader';

function Steps({ current }: { current: number }) {
  return (
    <ol className="my-3 grid grid-cols-3 gap-y-3 md:my-5 md:grid-cols-6" aria-label="Этапы обработки заявки">
      {PROCESSING_STEPS.map(step => {
        const done = step.order < current;
        const now = step.order === current;
        const label = step.id === 'matching' || step.id === 'fulfillment' ? step.shortLabel : step.label;
        return (
          <li key={step.id} aria-current={now ? 'step' : undefined}
            className="relative flex min-w-0 flex-col items-center gap-2 text-center">
            {step.order > 1 && (
              <span className={`absolute top-[13px] right-1/2 hidden h-0.5 w-full md:block ${done || now ? 'bg-emerald-200' : 'bg-slate-200'}`} />
            )}
            <span className={`relative z-1 grid size-7 place-items-center rounded-full text-xs font-semibold ${
              done ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
              : now ? 'bg-blue-700 text-white ring-4 ring-blue-100'
              : 'border border-slate-300 bg-white text-slate-500'
            }`}>
              {done ? <Check size={17} className="!stroke-[2.4]" /> : step.order}
            </span>
            <span className={`max-w-28 px-0.5 text-[11px] leading-4 min-[375px]:text-xs md:text-[13px] md:leading-[18px] ${
              done ? 'font-medium text-emerald-700' : now ? 'font-semibold text-blue-700' : 'text-slate-500'
            }`}>
              {now && <span className="sr-only">Сейчас: </span>}
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function paymentNote(order: OrderResponse) {
  const { paymentStatus, processingStatus, totals } = order;
  if (paymentStatus === 'not_invoiced') {
    return processingStatus === 'ready'
      ? 'Все цены подтверждены. Готовим итоговый счёт.'
      : 'Подбор идёт независимо от оплаты. ' + order.paymentMeta.description;
  }
  if (processingStatus === 'partial_offer') {
    return paymentStatus === 'partially_paid'
      ? 'Оплата за подобранные товары получена. Подбор продолжается, на оставшуюся позицию придёт отдельный счёт.'
      : `Подбор ещё идёт. Предварительный счёт за ${totals.matchedCount} позиций уже можно оплатить.`;
  }
  if (processingStatus === 'fulfillment' && paymentStatus !== 'paid') {
    return 'Склад отгружает товары с отсрочкой платежа. Оплата учитывается отдельно.';
  }
  if (paymentStatus === 'paid') return 'Все позиции оплачены. Этапы отгрузки отслеживаются отдельно.';
  return `Подбор завершён. ${order.paymentMeta.description}`;
}

const actionStyles = {
  info: { icon: Info, block: 'bg-blue-50 border-blue-200/80', heading: 'text-blue-800' },
  waiting: { icon: Clock3, block: 'bg-amber-50 border-amber-200', heading: 'text-amber-800' },
  action: { icon: Wallet, block: 'bg-blue-50 border-blue-200 border-l-[3px] border-l-blue-700', heading: 'text-blue-700' },
  success: { icon: CircleCheck, block: 'bg-emerald-50 border-emerald-200', heading: 'text-emerald-700' },
};

export function StatusTimeline({ order }: { order: OrderResponse }) {
  const { buyerAction, paidAmountKopecks, totals, processingMeta } = order;
  const { icon: Icon, block, heading } = actionStyles[buyerAction.tone];
  return (
    <section className="card p-4 md:p-5 lg:px-6" aria-labelledby="status-title">
      <div className="flex items-center justify-between gap-1">
        <h2 className="section-title" id="status-title"><ListChecks size={20} />Обработка заявки</h2>
        <span className="text-xs text-slate-500"><span className="max-sm:hidden">Сейчас этап</span><span className="sm:hidden">Этап</span> {processingMeta.order} из {PROCESSING_STEPS.length}</span>
      </div>
      <Steps current={processingMeta.order} />
      <div className="flex flex-col gap-2 border-t border-slate-200 py-3 md:flex-row md:gap-5 md:py-4">
        <div className="flex shrink-0 items-center gap-2 self-start font-semibold">
          Оплата <PaymentBadge order={order} />
        </div>
        <div className="text-[13px] leading-5 text-slate-600">
          <p>{paymentNote(order)}</p>
          {paidAmountKopecks > 0 && (
            <p className="mt-1 flex flex-wrap gap-x-4 font-medium text-slate-900">
              <span>Оплачено: {formatRubles(paidAmountKopecks, { showKopecks: true })}</span>
              <span>Осталось по оценённым: {formatRubles(totals.matchedTotalKopecks - paidAmountKopecks, { showKopecks: true })}</span>
            </p>
          )}
        </div>
      </div>
      <div className={`rounded-lg border p-3 text-[13px] leading-5 text-slate-700 md:px-4 md:py-3.5 ${block}`}>
        <h3 className={`flex items-start gap-2.5 text-sm font-semibold text-pretty ${heading}`}>
          <Icon size={18} className="mt-0.5" />{buyerAction.title}
        </h3>
        <div className="mt-1 space-y-1 md:pl-7">
          <p>{buyerAction.description}</p>
          <p><strong className="font-semibold">Дальше:</strong> {buyerAction.nextStep}</p>
        </div>
      </div>
    </section>
  );
}
