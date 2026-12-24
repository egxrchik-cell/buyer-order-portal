import { useState } from 'react';
import { Download, FileText, Table2 } from 'lucide-react';
import { TRAINING_SUPPLIER_NAME, formatRubles, type OrderResponse } from '@buyer-portal/shared';
import { Modal } from './Modal';

interface InvoicePreviewProps {
  order: OrderResponse;
  pdfUrl: string;
  onClose: () => void;
}

const viewButton = 'flex items-center justify-center gap-1.5 rounded-md px-1 py-2 hover:text-blue-700 ' +
  'aria-pressed:bg-white aria-pressed:text-blue-700 aria-pressed:shadow-sm sm:px-3';

function InvoiceTable({ order }: { order: OrderResponse }) {
  const { payer, items, totals, invoice } = order;
  const pending = items.filter(item => item.status === 'pending');
  return (
    <div tabIndex={0} role="region" aria-label="Состав счёта"
      className="min-h-0 overflow-y-auto overscroll-contain px-4 py-5 text-sm focus-visible:-outline-offset-2 sm:px-6">
      <dl className="mb-5 grid gap-3 sm:grid-cols-2 sm:gap-6">
        <div>
          <dt className="mb-1 text-xs text-slate-500">Поставщик</dt>
          <dd className="font-medium">{TRAINING_SUPPLIER_NAME}</dd>
        </div>
        <div>
          <dt className="mb-1 text-xs text-slate-500">Плательщик</dt>
          <dd className="font-medium">{payer.name}</dd>
          <dd className="mt-1 flex flex-wrap gap-x-3 font-mono text-xs text-slate-600">
            <span>ИНН {payer.inn}</span><span>КПП {payer.kpp}</span>
          </dd>
        </div>
      </dl>
      <table className="w-full text-right tabular-nums max-md:block">
        <caption className="sr-only">Позиции счёта {invoice.number}</caption>
        <thead className="bg-slate-50 text-xs text-slate-600 max-md:sr-only">
          <tr className="*:p-3 *:font-medium">
            <th scope="col" className="text-left">Товар</th>
            <th scope="col">Кол-во</th>
            <th scope="col">Цена</th>
            <th scope="col">Сумма</th>
          </tr>
        </thead>
        <tbody className="max-md:block">
          {items.filter(item => item.status === 'matched').map(item => (
            <tr
              key={item.id}
              className="border-b border-slate-200 max-md:grid max-md:grid-cols-[auto_1fr_auto] max-md:gap-x-3 max-md:gap-y-2 max-md:py-3 md:*:p-3"
            >
              <th scope="row" className="col-span-3 text-left font-medium leading-snug wrap-break-word">
                {item.supplierName}
                <span className="mt-1 flex flex-wrap items-center gap-2 text-xs font-normal text-slate-500">
                  <span className="font-mono">{item.supplierSku}</span>
                  {item.isDemoSimulated && <span className="badge badge-info">Демо-подбор</span>}
                </span>
              </th>
              <td className="whitespace-nowrap max-md:text-left">
                <span className="block text-xs text-slate-500 md:hidden">Кол-во</span>
                {item.quantity} {item.unit}
              </td>
              <td className="whitespace-nowrap">
                <span className="block text-xs text-slate-500 md:hidden">Цена</span>
                {formatRubles(item.unitPriceKopecks, { showKopecks: true })}
              </td>
              <td className="font-medium whitespace-nowrap">
                <span className="block text-xs font-normal text-slate-500 md:hidden">Сумма</span>
                {formatRubles(item.lineTotalKopecks, { showKopecks: true })}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="max-md:block">
          <tr className="text-base font-semibold max-md:flex max-md:items-baseline max-md:justify-between">
            <th colSpan={3} scope="row" className="py-4 text-left md:px-3">Итого</th>
            <td className="whitespace-nowrap md:px-3">{formatRubles(totals.matchedTotalKopecks, { showKopecks: true })}</td>
          </tr>
        </tfoot>
      </table>
      {pending.map(item => (
        <p key={item.id} className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Позиция №{item.id} «{item.clientName}» ({item.quantity} {item.unit}) ещё подбирается и не входит в счёт.
        </p>
      ))}
    </div>
  );
}

export function InvoicePreviewModal({ order, pdfUrl, onClose }: InvoicePreviewProps) {
  const { invoice } = order;
  const [showTable, setShowTable] = useState(() => window.matchMedia?.('(max-width: 767px)').matches ?? false);
  const previewUrl = pdfUrl.endsWith('/invoice.pdf') ? pdfUrl + '?inline=1' : pdfUrl;

  return (
    <Modal
      title={<>Счёт <span className="font-mono">{invoice.number}</span></>}
      onClose={onClose}
      action={
        <a href={pdfUrl} download={invoice.filename} className="button button-primary">
          <Download size={17} />Скачать {invoice.filename}
        </a>
      }
    >
      <div className="flex shrink-0 flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:gap-5 sm:px-6">
        <div role="group" aria-label="Вид счёта" className="grid shrink-0 grid-cols-2 rounded-lg bg-slate-100 p-1 text-xs font-medium text-slate-600 sm:text-sm">
          <button
            type="button"
            aria-pressed={!showTable}
            className={viewButton}
            onClick={() => setShowTable(false)}
          >
            <FileText size={16} className="max-[360px]:hidden" />PDF-документ
          </button>
          <button
            type="button"
            aria-pressed={showTable}
            className={viewButton}
            onClick={() => setShowTable(true)}
          >
            <Table2 size={16} className="max-[360px]:hidden" />Таблица счёта
          </button>
        </div>
        <p className="text-xs leading-relaxed text-slate-600">{invoice.note}</p>
      </div>
      {showTable ? <InvoiceTable order={order} /> : (
        <iframe
          src={previewUrl}
          title={`Учебный счёт ${invoice.number}`}
          className="h-[72dvh] min-h-0 w-full bg-slate-100"
        />
      )}
    </Modal>
  );
}
