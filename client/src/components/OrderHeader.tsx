import { Building2, CircleCheck, Clock3, CreditCard, Download, Layers } from 'lucide-react';
import { TRAINING_SUPPLIER_NAME, type OrderResponse } from '@buyer-portal/shared';
import { CopyButton } from './CopyButton';

export function PaymentBadge({ order }: { order: OrderResponse }) {
  const paid = order.paymentStatus === 'paid';
  const tone = paid ? 'badge-success' : order.paymentStatus === 'partially_paid' ? 'badge-warning' : 'badge-neutral';
  return (
    <span className={`badge ${tone}`}>
      {paid ? <CircleCheck size={14} /> : <CreditCard size={14} />}
      {order.paymentMeta.label}
    </span>
  );
}

export function InvoiceDownload({ order, pdfUrl }: { order: OrderResponse; pdfUrl: string }) {
  return order.invoice.available ? (
    <a className="button button-primary" href={pdfUrl} download={order.invoice.filename}>
      <Download size={17} />Скачать счёт PDF
    </a>
  ) : (
    <button disabled className="button" title="Счёт будет сформирован после подбора позиций">
      <Clock3 size={17} />Счёт готовится
    </button>
  );
}

export function OrderHeader({ order, pdfUrl }: { order: OrderResponse; pdfUrl: string }) {
  const complete = !order.totals.isPreliminary;
  const statusTone = complete ? 'badge-success' : order.processingStatus === 'partial_offer' ? 'badge-warning' : 'badge-info';
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="shell py-4 md:py-5">
        <div className="flex flex-col gap-1 text-[11px] text-slate-500 min-[390px]:text-xs md:flex-row md:items-center md:justify-between md:text-[13px]">
          <div className="flex items-center gap-2 font-medium text-slate-600">
            <Layers className="text-blue-700" size={17} />
            Кабинет покупателя · Заявки и счета
          </div>
          <div className="flex items-center gap-1.5">
            <Building2 size={15} className="hidden md:block" />
            <span>Поставщик: {TRAINING_SUPPLIER_NAME} (учебные данные)</span>
          </div>
        </div>
        <div className="mt-3 grid items-center gap-3 md:grid-cols-[1fr_auto] md:gap-x-5 lg:grid-cols-[auto_1fr_auto] lg:gap-x-6">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl leading-tight font-semibold tracking-tight lg:text-[28px]">
              Заявка <span className="font-mono tracking-[-0.05em]">№{order.number}</span>
            </h1>
            <CopyButton value={order.number} label="Скопировать номер заявки" className="icon-button" />
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-2 text-xs text-slate-600 max-sm:[&_.badge]:px-1.5 max-sm:[&_.badge]:text-[11px] sm:gap-x-5 md:col-span-2 md:row-start-2 lg:col-span-1 lg:row-start-auto lg:border-l lg:border-slate-200 lg:pl-6">
            <div className="flex items-center gap-2 max-sm:flex-col max-sm:items-start max-sm:gap-1">
              Обработка:
              <span className={`badge ${statusTone}`}>
                {complete ? <CircleCheck size={14} /> : <Clock3 size={14} />}
                {order.processingMeta.label}
              </span>
            </div>
            <div className="flex items-center gap-2 max-sm:flex-col max-sm:items-start max-sm:gap-1">Оплата: <PaymentBadge order={order} /></div>
          </div>
          <InvoiceDownload order={order} pdfUrl={pdfUrl} />
        </div>
      </div>
    </header>
  );
}
