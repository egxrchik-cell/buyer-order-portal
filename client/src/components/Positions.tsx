import { Clock3, CornerDownRight } from 'lucide-react';
import { formatRubles, type OrderItem, type OrderTotals } from '@buyer-portal/shared';
import { CopyButton } from './CopyButton';

function Sku({ item }: { item: OrderItem }) {
  if (!item.supplierSku) return null;
  return (
    <CopyButton label={`Скопировать артикул ${item.supplierSku}`} value={item.supplierSku}
      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] leading-4 font-medium whitespace-nowrap text-slate-600 hover:bg-blue-50 hover:text-blue-700 max-lg:py-1.5 [&>svg]:size-3">
      {item.supplierSku}
    </CopyButton>
  );
}

function ItemBadge({ item }: { item: OrderItem }) {
  return item.status === 'matched'
    ? <span className="badge badge-success">Подобрана</span>
    : <span className="badge badge-warning">Ожидает подбора</span>;
}

function DemoLabel() {
  return <span className="badge badge-info py-0.5 text-[11px]">Демо-подбор</span>;
}

function pendingNote(item: OrderItem) {
  return item.pendingReason ?? 'Менеджер подбирает поставщика и цену';
}

function Prices({ item, total = false }: { item: OrderItem; total?: boolean }) {
  if (item.status === 'pending') {
    return <span className="text-xs leading-4 font-medium text-amber-800">{total ? 'Не в итоге' : 'После подбора'}</span>;
  }
  return (
    <span className={`whitespace-nowrap ${total ? 'font-semibold' : ''}`}>
      {formatRubles(total ? item.lineTotalKopecks : item.unitPriceKopecks, { showKopecks: true })}
    </span>
  );
}

function PositionName({ item }: { item: OrderItem }) {
  return (
    <div className="leading-snug wrap-break-word text-pretty">
      <p className="text-slate-600"><span className="mr-1.5 text-xs text-slate-500">Запросили</span>{item.clientName}</p>
      <div className="mt-1.5 flex items-start gap-1.5">
        <CornerDownRight className="mt-0.5 text-slate-400" size={15} />
        {item.status === 'pending' ? (
          <div>
            <ItemBadge item={item} />
            <p className="mt-1 text-xs leading-[18px] text-slate-600">{pendingNote(item)}</p>
          </div>
        ) : (
          <div>
            <p className="font-medium">{item.supplierName}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <Sku item={item} />{item.isDemoSimulated && <DemoLabel />}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function PositionTotal({ totals }: { totals: OrderTotals }) {
  const { matchedCount, totalCount, matchedTotalKopecks, pendingCount } = totals;
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 bg-slate-50 px-4 py-4 text-sm sm:px-6">
      <div>
        <p className="font-medium">
          {!matchedCount ? 'Итого' : (
            <>{pendingCount ? 'Итого по оценённым позициям' : 'Итого по заявке'} ({matchedCount} из {totalCount})</>
          )}
        </p>
        {pendingCount > 0 && matchedCount > 0 && (
          <p className="mt-1 text-xs leading-[18px] text-slate-500">
            Ещё {pendingCount} поз. {pendingCount === 1 ? 'ожидает подбора и не включена' : 'ожидают подбора и не включены'} в сумму
          </p>
        )}
      </div>
      <p className="text-base font-semibold">
        {matchedCount ? formatRubles(matchedTotalKopecks, { showKopecks: true }) : 'Расчёт после подбора'}
      </p>
    </div>
  );
}

function MobilePosition({ item }: { item: OrderItem }) {
  const pending = item.status === 'pending';
  return (
    <li className={`p-4 sm:px-6 ${pending ? 'border-l-[3px] border-l-amber-400 bg-amber-50/70' : ''}`}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-slate-500">#{String(item.id).padStart(2, '0')}</span>
        <ItemBadge item={item} />
        <span className="ml-auto"><Sku item={item} /></span>
      </div>
      <p className="leading-snug wrap-break-word text-slate-600">
        <span className="mr-1 text-xs text-slate-500">Запросили:</span>{item.clientName}
      </p>
      <p className="mt-2 leading-snug font-medium wrap-break-word">
        {pending ? pendingNote(item) : <><span className="mr-1 text-xs font-normal text-slate-500">Подобрано:</span>{item.supplierName}</>}
      </p>
      {item.isDemoSimulated && <div className="mt-1.5"><DemoLabel /></div>}
      <dl className="my-3 grid grid-cols-[auto_1fr_1fr] gap-2 border-y border-slate-200/80 py-2.5 text-right text-xs min-[370px]:text-[13px] [&_dt]:mb-1 [&_dt]:text-xs [&_dt]:text-slate-500">
        <div className="text-left"><dt>Кол-во</dt><dd className="whitespace-nowrap">{item.quantity} {item.unit}</dd></div>
        <div><dt>Цена</dt><dd><Prices item={item} /></dd></div>
        <div><dt>Сумма</dt><dd><Prices item={item} total /></dd></div>
      </dl>
      <p className="flex items-start gap-1.5 text-xs leading-[18px] text-slate-600">
        <Clock3 size={15} className="mt-px text-slate-500" />
        <span>Срок отгрузки: {item.shippingEta?.replace(/(\d)-(\d)/, '$1–$2') ?? 'Уточняется'}</span>
      </p>
    </li>
  );
}

export function Positions({ items, totals }: { items: OrderItem[]; totals: OrderTotals }) {
  return (
    <>
      <div className="hidden lg:block">
        <table aria-label="Состав заявки" className="w-full table-fixed text-left text-[13px]">
          <colgroup>
            <col className="w-12" /><col /><col className="w-[66px]" />
            <col className="w-[104px]" /><col className="w-[108px]" /><col className="w-[128px]" />
          </colgroup>
          <thead className="border-y border-slate-200 bg-slate-50 text-xs text-slate-600">
            <tr className="*:py-3 *:font-medium">
              <th scope="col" className="pl-5">№</th>
              <th scope="col" className="pr-1">Заявка клиента → Предложение поставщика</th>
              <th scope="col" className="text-right">Кол-во</th>
              <th scope="col" className="text-right">Цена</th>
              <th scope="col" className="text-right">Сумма</th>
              <th scope="col" className="pl-5">Срок отгрузки</th>
            </tr>
          </thead>
          <tbody>
            {items.map(item => (
              <tr key={item.id} className={`border-b border-slate-200 align-top *:py-4 ${
                item.status === 'pending' ? 'border-l-[3px] border-l-amber-400 bg-amber-50/70' : 'hover:bg-slate-50/60'
              }`}>
                <td className="pl-5 text-slate-500">{item.id}</td>
                <td><PositionName item={item} /></td>
                <td className="text-right whitespace-nowrap">{item.quantity} {item.unit}</td>
                <td className="text-right"><Prices item={item} /></td>
                <td className="text-right"><Prices item={item} total /></td>
                <td className="pr-3 pl-5 text-slate-600">
                  {item.shippingEta ? (
                    <>
                      <span className="block">{item.shippingEta.replace(' после оплаты', '').replace(/(\d)-(\d)/, '$1–$2').replace('рабочих', 'раб.')}</span>
                      {item.shippingEta.endsWith(' после оплаты') && <span className="text-xs text-slate-500">после оплаты</span>}
                    </>
                  ) : <span className="text-amber-800">Уточняется</span>}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={6}><PositionTotal totals={totals} /></td></tr></tfoot>
        </table>
      </div>
      <div className="border-t border-slate-200 lg:hidden">
        <ul className="divide-y divide-slate-200">
          {items.map(item => <MobilePosition key={item.id} item={item} />)}
        </ul>
        <PositionTotal totals={totals} />
      </div>
    </>
  );
}
