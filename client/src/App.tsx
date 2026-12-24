import { useEffect, useState, useSyncExternalStore } from 'react';
import { DemoScenarioBar } from './components/DemoScenarioBar';
import { InvoicePreviewModal } from './components/InvoicePreviewModal';
import { ItemsSection, initialFilters } from './components/ItemsSection';
import { OrderHeader } from './components/OrderHeader';
import { OrderDetails, OrderSummaryAside } from './components/OrderSummaryAside';
import { StatusGuideModal } from './components/StatusGuideModal';
import { StatusTimeline } from './components/StatusTimeline';
import { apiConfigured, requestOrder, staticOrder, type Operation } from './lib/orderApi';

const desktop = window.matchMedia?.('(min-width: 73.75rem)');
function subscribeLayout(onChange: () => void) {
  desktop?.addEventListener('change', onChange);
  return () => desktop?.removeEventListener('change', onChange);
}

export default function App() {
  const wide = useSyncExternalStore(subscribeLayout, () => desktop?.matches ?? false);
  const [data, setData] = useState(() => staticOrder());
  const [busy, setBusy] = useState(apiConfigured);
  const [modal, setModal] = useState<'invoice' | 'guide' | null>(null);
  const [filters, setFilters] = useState(initialFilters);
  const { order, pdfUrl } = data;

  useEffect(() => {
    if (!apiConfigured) return;
    const controller = new AbortController();
    requestOrder('load', controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setData(result);
      setBusy(false);
    });
    return () => controller.abort();
  }, []);

  async function switchScenario(operation: Exclude<Operation, 'load'>) {
    if (busy) return;
    if (data.source === 'api') {
      setBusy(true);
      setData(await requestOrder(operation));
      setBusy(false);
    } else {
      setData(staticOrder(operation, data.fallback));
    }
    setFilters(initialFilters);
  }

  function selectGroup(key: string) {
    const group = filters.group === key ? null : key;
    setFilters({ ...initialFilters, group });
    const target = document.getElementById('items');
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: 'start' });
  }

  const details = <OrderDetails order={order} activeGroup={filters.group} onGroup={selectGroup} />;
  const showGuide = () => setModal('guide');
  const closeModal = () => setModal(null);
  return (
    <>
      <DemoScenarioBar data={data} busy={busy} onSwitch={switchScenario} onGuide={showGuide} />
      <OrderHeader order={order} pdfUrl={pdfUrl} />
      <main className="shell grid grid-cols-1 items-start gap-4 py-6 md:gap-5 wide:grid-cols-[minmax(0,1fr)_368px] wide:grid-rows-[auto_1fr] wide:gap-x-6">
        <StatusTimeline order={order} />
        <aside className="grid gap-5 wide:sticky wide:top-6 wide:col-start-2 wide:row-span-2 wide:row-start-1" aria-label="Итог и счёт">
          <OrderSummaryAside order={order} pdfUrl={pdfUrl} onPreview={() => setModal('invoice')} />
          {wide && details}
        </aside>
        <ItemsSection order={order} filters={filters} onFilters={setFilters} />
        {!wide && details}
      </main>
      <footer className="shell flex flex-wrap items-center justify-between gap-2 pb-6 text-xs leading-5 text-slate-600">
        <p>Учебный прототип кабинета покупателя · Все реквизиты и счёт <span className="font-mono">{order.invoice.number}</span> вымышленные и не предназначены для реальных платежей</p>
        <button onClick={showGuide} className="py-1 font-medium text-blue-700 hover:underline">Модель статусов</button>
      </footer>
      {modal === 'invoice' && order.invoice.available && (
        <InvoicePreviewModal order={order} pdfUrl={pdfUrl} onClose={closeModal} />
      )}
      {modal === 'guide' && <StatusGuideModal onClose={closeModal} />}
    </>
  );
}
